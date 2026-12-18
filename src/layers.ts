// @ts-nocheck: TSL shader graph; three.js node types are too strict to model it. Validated at shader compile.
// One "depth layer" of foliage behind (or, for the caster, in front of) the pane.
// A 3D layer spans a range of gaps (distance behind the glass), so it renders in depth slices:
// each slice is drawn sharp, blurred by its own radii, and stacked far to near. Per slice:
//   lens  = what clean glass shows: camera bokeh (disc blur) that grows with the gap
//   scat  = what dust shows: light scattered by the dust layer, blur radius ∝ gap × tan(scatter angle)
//   sun   = the leaves' shadow cast by the sun onto the pane: shifted along the sun direction by
//           gap × tan(sun angle), penumbra ∝ gap × sun disc size. Stored as sunlight transmittance.
// A frond tip pressed on the glass comes out crisp and dark; its base, further back, melts into haze.
// Before its slices, a 3D layer renders its leaves once from the sun (the sun map) so a leaf shaded
// by another reads darker: see leafMaterial.ts.
import * as THREE from 'three/webgpu';
import {
  Fn, Loop, float, vec2, vec3, vec4, uv, uniform, texture, instancedDynamicBufferAttribute,
  vogelDiskSample, interleavedGradientNoise, screenCoordinate, exp, mix, pow, clamp,
} from 'three/tsl';
import { white } from './composite';
import { cellRect, type Cell } from './atlas';
import { makePlant, stepPlant, emitPlant, type Plant, type InstanceSink, type WindSample } from './plants';
import type { Species } from './params';
import { rng, range } from './util';
import { MeshBuilder, buildFrond, frondRoot, defaultFrondStyle, type GlassContact } from './frond';
import { makeLeafUniforms, makeLeafMaterial, makeSunDepthMaterial } from './leafMaterial';
import { FrondWind, MAX_FRONDS } from './frondWind';

const MAX_INSTANCES = 6000;

/** Optics for a slice at a given gap behind the glass (cm). Radii in sharp-layer px, shift in frame uv. */
export interface SliceOptics {
  cocPx: number; // camera bokeh radius through clean glass
  scatPx: number; // dust scatter σ
  penPx: number; // sun shadow penumbra σ
  shiftX: number; shiftY: number; // where the sun drops this slice's shadow on the pane, frame uv (y down)
}

/** Ratio between neighbouring slice gaps: blur jumps by at most this between slices (before dither). */
const SLICE_RATIO = 1.6;
/** Gaps under this (cm) count as touching the glass and get their own, nearly sharp slice. */
const CONTACT_SLICE_CM = 1.0;
/** The gap a touching leaf is blurred at (cm): what the soft stop leaves between leaf and glass. */
const CONTACT_GAP_CM = 0.3;
/** Layers closer than this (cm) to the glass get leaflet tips that touch it. */
const CONTACT_CM = 30;
/** Blur radius (px) above which a slice is blurred at half resolution. */
const LO_RES_PX = 4;
/** Sun map size. One map is shared by every layer: each renders its own just before its slices. */
const SUN_MAP_PX = 1024;
let sunMap: THREE.RenderTarget | null = null;
const sharedSunMap = () => (sunMap ??= new THREE.RenderTarget(SUN_MAP_PX, SUN_MAP_PX, {
  type: THREE.HalfFloatType, depthBuffer: true, generateMipmaps: false,
  minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
}));

export interface LeafLook {
  sil: THREE.Color; trans: THREE.Color; transAmt: number; front: THREE.Color;
  aerial: THREE.Color; aerialAmt: number; variation: number;
  // For 3D leaves: the raw backlit tint, the sun (direction in view space, colour × strength) and the sky level.
  transTint: THREE.Color; sunDir: THREE.Vector3; sunCol: THREE.Color; sky: THREE.Color;
}

/** Species that are real 3D geometry. The rest are still 2D sprites until rebuilt. */
const SOLID: Species[] = ['palm'];

export class FoliageLayer {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  solid: THREE.Mesh;
  leafU = makeLeafUniforms();
  private sunScene = new THREE.Scene();
  private sunMesh: THREE.Mesh;
  private sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private reach = new THREE.Box3(); // where this layer's leaves can be, wind included
  frondWind = new FrondWind();
  private isSolid = false;
  mesh: THREE.InstancedMesh;
  plants: Plant[] = [];
  half = 20; // half-width of this layer's world square, cm

  sharp!: THREE.RenderTarget;
  lens!: THREE.RenderTarget; // per-slice temporaries
  scatH!: THREE.RenderTarget;
  scat!: THREE.RenderTarget;
  sunH!: THREE.RenderTarget;
  sunS!: THREE.RenderTarget;
  // Half-resolution temporaries for slices blurred by ≥ LO_RES_PX: same result, a quarter of the work.
  lensLo!: THREE.RenderTarget;
  scatHLo!: THREE.RenderTarget;
  scatLo!: THREE.RenderTarget;
  lensAcc!: THREE.RenderTarget; // the stacked results the composite reads
  scatAcc!: THREE.RenderTarget;

  depthCm = 0; // nominal gap of the layer (plants' z = 0 sits this far behind the glass)
  viewScale = 1; // the layer image is this much smaller than the same cm on the pane (perspective)
  private gapMin = 1; private gapMax = 1; // gap range the geometry can reach (with wind)
  slices = 1;

  private rect: THREE.InstancedBufferAttribute;
  private info: THREE.InstancedBufferAttribute;
  private count = 0;
  private m = new THREE.Matrix4();

  // look uniforms
  uSil = uniform(new THREE.Color());
  uTrans = uniform(new THREE.Color());
  uTransAmt = uniform(0.2);
  uFront = uniform(new THREE.Color());
  uAerial = uniform(new THREE.Color());
  uAerialAmt = uniform(0);
  uVar = uniform(0.25);

  // blur passes
  private discQuad: THREE.QuadMesh;
  private gH: THREE.QuadMesh;
  private gV: THREE.QuadMesh;
  private uDiscLod = uniform(0);
  private uDiscRadius = uniform(new THREE.Vector2());
  /** Bokeh disc samples; a uniform so the battery saver can lower it without rebuilding shaders. */
  readonly uSamples = uniform(32, 'int');
  private uGLod = uniform(0);
  private uGStepH = uniform(new THREE.Vector2());
  private uGStepV = uniform(new THREE.Vector2());
  private uGSigma = uniform(3);
  private srcSharp = texture(new THREE.Texture());
  private srcH = texture(new THREE.Texture());
  private srcSunH = texture(new THREE.Texture());
  private uSunStepH = uniform(new THREE.Vector2());
  private uSunStepV = uniform(new THREE.Vector2());
  private uSunLod = uniform(0);
  private uSunScale = uniform(1);
  private uSunShift = uniform(new THREE.Vector2());
  private sunH_: THREE.QuadMesh;
  private sunV_: THREE.QuadMesh;
  private overQuad: THREE.QuadMesh;
  private mulQuad: THREE.QuadMesh;
  private srcOver = texture(new THREE.Texture());
  private srcMul = texture(new THREE.Texture());
  private uShadowOpacity = uniform(0.85);

  constructor(atlas: THREE.Texture, samples = 32) {
    this.uSamples.value = samples;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0); // pivot at the base of the leaf
    this.rect = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    this.rect.setUsage(THREE.DynamicDrawUsage);
    this.info.setUsage(THREE.DynamicDrawUsage);

    const aRect = instancedDynamicBufferAttribute(this.rect);
    const aInfo = instancedDynamicBufferAttribute(this.info);
    const s = texture(atlas, aRect.xy.add(vec2(uv().x, float(1).sub(uv().y)).mul(aRect.zw)));
    const a = s.a;
    const thin = pow(clamp(s.r, 0, 1), 3); // 1 on thin blades, low on veins/stems
    const shade = float(1).add(aInfo.x.mul(this.uVar));
    const glow = vec3(this.uTrans).mul(this.uTransAmt).mul(aInfo.y).mul(thin).mul(float(1).sub(aInfo.z));
    const base = vec3(this.uSil).mul(shade).add(glow).add(vec3(this.uFront));
    const col = mix(base, vec3(this.uAerial), this.uAerialAmt);

    const mat = new THREE.MeshBasicNodeMaterial();
    mat.fragmentNode = vec4(col.mul(a), a);
    mat.transparent = true;
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = THREE.OneFactor;
    mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;

    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_INSTANCES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.scene.add(this.mesh);

    this.solid = new THREE.Mesh(new THREE.BufferGeometry(), makeLeafMaterial(this.leafU, this.frondWind.positionNode()));
    this.solid.frustumCulled = false;
    this.scene.add(this.solid);
    this.sunMesh = new THREE.Mesh(this.solid.geometry, makeSunDepthMaterial(this.leafU, this.frondWind.positionNode()));
    this.sunMesh.frustumCulled = false;
    this.sunScene.add(this.sunMesh);
    this.leafU.sunMap.value = sharedSunMap().texture;
    this.leafU.sunTexel.value = 1 / SUN_MAP_PX;

    // ---- blur materials -------------------------------------------------
    const disc = Fn(() => {
      const acc = vec4(0).toVar();
      const phi = interleavedGradientNoise(screenCoordinate.xy).mul(6.2831853);
      const n = float(this.uSamples);
      Loop({ start: 0, end: this.uSamples, type: 'int' }, ({ i }) => {
        const o = vogelDiskSample(i, n, phi).mul(this.uDiscRadius);
        acc.addAssign(this.srcSharp.sample(uv().add(o)).level(this.uDiscLod));
      });
      return acc.div(n);
    });
    this.discQuad = new THREE.QuadMesh(fsMat(disc()));

    // base(uv) maps output uv to source uv (identity, or the sun-shadow projection).
    const gauss = (src: ReturnType<typeof texture>, step: ReturnType<typeof uniform>, lod: any, base: any = uv()) => Fn(() => {
      const acc = vec4(0).toVar();
      const wsum = float(0).toVar();
      Loop({ start: -8, end: 9, type: 'int' }, ({ i }) => {
        const x = float(i);
        const w = exp(x.mul(x).mul(-0.5).div(16)); // σ = 4 taps; step scales it to the wanted radius
        acc.addAssign(src.sample(base.add(vec2(step).mul(x))).level(lod).mul(w));
        wsum.addAssign(w);
      });
      return acc.div(wsum);
    })();
    this.gH = new THREE.QuadMesh(fsMat(gauss(this.srcSharp, this.uGStepH, this.uGLod)));
    this.gV = new THREE.QuadMesh(fsMat(gauss(this.srcH, this.uGStepV, float(0))));

    // Sun shadow on the pane. A pane point p receives the sun ray that passed the slice at
    // p − shift; in the layer image (perspective-shrunk by viewScale) that is (p − 0.5 − shift)·scale + 0.5.
    // Sampling outside the layer image reads clamped edges; leaves there are rare and blurred.
    const sunBase = uv().sub(0.5).sub(this.uSunShift).mul(this.uSunScale).add(0.5);
    this.sunH_ = new THREE.QuadMesh(fsMat(gauss(this.srcSharp, this.uSunStepH, this.uSunLod, sunBase)));
    this.sunV_ = new THREE.QuadMesh(fsMat(gauss(this.srcSunH, this.uSunStepV, float(0))));

    // Stacking: premultiplied "over" for the images, multiply for sunlight transmittance.
    const over = fsMat(this.srcOver.sample(uv()));
    over.transparent = true;
    over.blending = THREE.CustomBlending;
    over.blendSrc = over.blendSrcAlpha = THREE.OneFactor;
    over.blendDst = over.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    this.overQuad = new THREE.QuadMesh(over);
    // dst *= 1 − a·opacity (leaves let some light through, so a shadow is never fully black).
    const mul = fsMat(vec4(0, 0, 0, this.srcMul.sample(uv()).a.mul(this.uShadowOpacity)));
    mul.transparent = true;
    mul.blending = THREE.CustomBlending;
    mul.blendSrc = mul.blendSrcAlpha = THREE.ZeroFactor;
    mul.blendDst = mul.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    this.mulQuad = new THREE.QuadMesh(mul);
  }

  /**
   * depthCm: gap between the glass and the plants' z = 0. viewCm: eye distance in front of the glass
   * (the layer image is perspective-shrunk by viewCm / (viewCm + depthCm)).
   */
  build(species: Species, count: number, scale: number, seed: number, half: number, pitchDeg = 0, depthCm = 0, viewCm = 100, tipTouch = 0) {
    this.half = half;
    this.depthCm = depthCm;
    this.viewScale = viewCm / (viewCm + depthCm);
    this.leafU.glassZ.value = depthCm;
    this.gapMin = this.gapMax = Math.max(0.5, depthCm);
    this.slices = 1;
    this.camera.left = -half; this.camera.right = half; this.camera.top = half; this.camera.bottom = -half;
    this.camera.updateProjectionMatrix();
    const r = rng(seed * 7919 + 13);
    this.plants = [];
    // Plant sizes are physical (cm); scale with layer size a little so far layers stay lush.
    const s = scale * Math.max(1, Math.pow(half / 20, 0.35));
    this.solid.geometry.dispose();
    this.solid.geometry = new THREE.BufferGeometry();
    this.sunMesh.geometry = this.solid.geometry;
    this.reach.makeEmpty();
    this.frondWind.reset();
    this.isSolid = SOLID.includes(species);
    if (this.isSolid) {
      const mb = new MeshBuilder();
      // Looking up at plants above eye level: tilt the world so we see the undersides.
      const tilt = new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(-pitchDeg));
      let maxLen = 0;
      // Plants near the pane: some leaflet tips reach it. The glass is z = depthCm after the tilt,
      // i.e. the plane n·p = depthCm with n = the tilt's inverse applied to +z.
      const contact: GlassContact | undefined = depthCm < CONTACT_CM && tipTouch > 0
        ? { n: new THREE.Vector3(0, 0, 1).transformDirection(tilt.clone().invert()), d: depthCm, chance: tipTouch }
        : undefined;
      for (let i = 0; i < Math.min(count, MAX_FRONDS); i++) {
        const f = frondRoot(r, half);
        f.length = range(r, 95, 140) * s;
        // Near the pane, the frond body stays behind it (parallel, or angled away):
        // only leaflet tips reach the glass, never the rachis.
        if (contact) {
          f.heading.z = Math.min(f.heading.z, 0.05) * 0.5;
          f.heading.normalize();
          f.root.z = -Math.abs(f.root.z) * 0.5;
        }
        maxLen = Math.max(maxLen, f.length);
        buildFrond(mb, r, f, defaultFrondStyle, i, contact);
        this.frondWind.add(r, f.root.clone().applyMatrix4(tilt), f.length);
      }
      if (count > 0) {
        this.solid.geometry = mb.toGeometry(tilt);
        this.sunMesh.geometry = this.solid.geometry;
        this.solid.geometry.computeBoundingBox();
        const bb = this.solid.geometry.boundingBox!;
        const margin = maxLen * 0.12; // wind sway toward / away from the glass
        this.reach.copy(bb).expandByScalar(margin);
        this.reach.max.z = Math.min(this.reach.max.z, depthCm); // the soft stop: never past the glass
        // The soft stop keeps every leaf a few mm behind the glass.
        this.gapMin = Math.max(0.2, depthCm - bb.max.z - margin);
        this.gapMax = Math.max(this.gapMin * 1.01, depthCm - bb.min.z + margin);
      }
      return;
    }
    for (let i = 0; i < count; i++) this.plants.push(makePlant(species, r, half, s));
    // Settle springs so the first frame isn't a snap.
    for (const p of this.plants) for (let k = 0; k < 60; k++) stepPlant(p, 1 / 60, { force: 0.2, turb: 0, flutter: 0, time: 0 }, 1, 1);
  }

  setLook(l: LeafLook) {
    (this.uSil.value as THREE.Color).copy(l.sil);
    (this.uTrans.value as THREE.Color).copy(l.trans);
    this.uTransAmt.value = l.transAmt;
    (this.uFront.value as THREE.Color).copy(l.front);
    (this.uAerial.value as THREE.Color).copy(l.aerial);
    this.uAerialAmt.value = l.aerialAmt;
    this.uVar.value = l.variation;
    const u = this.leafU;
    u.sil.value.copy(l.sil);
    u.trans.value.copy(l.transTint);
    u.transAmt.value = l.transAmt;
    u.front.value.copy(l.front);
    u.aerial.value.copy(l.aerial);
    u.aerialAmt.value = l.aerialAmt;
    u.variation.value = l.variation;
    u.sunDir.value.copy(l.sunDir);
    u.sunCol.value.copy(l.sunCol);
    u.sky.value.copy(l.sky);
  }

  update(dt: number, wind: WindSample, stiffness: number, damping: number, flutter: number,
    time = 0, windFn?: (t: number) => WindSample) {
    if (this.isSolid) {
      this.frondWind.step(dt, time, windFn ?? (() => wind), stiffness, damping, flutter, this.half * 2);
      return;
    }
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (const p of this.plants) for (let k = 0; k < sub; k++) stepPlant(p, dt / sub, wind, stiffness, damping);
    this.count = 0;
    const sink: InstanceSink = { push: (x, y, a, sx, sy, cell, shade, trans, isStem) => this.push(x, y, a, sx, sy, cell, shade, trans, isStem) };
    for (const p of this.plants) emitPlant(p, wind, flutter, sink);
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.rect.needsUpdate = true;
    this.info.needsUpdate = true;
  }

  private push(x: number, y: number, a: number, sx: number, sy: number, cell: Cell, shade: number, trans: number, isStem: number) {
    if (this.count >= MAX_INSTANCES) return;
    const i = this.count++;
    const c = Math.cos(a), s = Math.sin(a);
    const e = this.m.elements;
    e[0] = c * sx; e[1] = s * sx; e[2] = 0; e[3] = 0;
    e[4] = -s * sy; e[5] = c * sy; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = 1; e[11] = 0;
    e[12] = x; e[13] = y; e[14] = 0; e[15] = 1;
    this.mesh.setMatrixAt(i, this.m);
    const r = cellRect(cell);
    this.rect.setXYZW(i, r.u, r.v, r.w, r.h);
    this.info.setXYZW(i, shade, trans, isStem, 0);
  }

  /** (Re)allocate targets. size = sharp layer resolution in px. */
  resize(size: number) {
    const mk = (s: number, mips = false, solid = false) => {
      const rt = new THREE.RenderTarget(Math.max(1, s), Math.max(1, s), {
        type: THREE.HalfFloatType, depthBuffer: solid, samples: solid ? 4 : 0, generateMipmaps: mips,
        minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter,
      });
      rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
      return rt;
    };
    for (const t of [this.sharp, this.lens, this.scatH, this.scat, this.sunH, this.sunS, this.lensAcc, this.scatAcc, this.lensLo, this.scatHLo, this.scatLo]) t?.dispose();
    this.sharp = mk(size, true, true);
    this.lens = mk(size);
    this.scatH = mk(size);
    this.scat = mk(size);
    this.lensAcc = mk(size);
    this.scatAcc = mk(size);
    // The sun shadow is soft: half resolution is plenty.
    const hs = Math.max(32, size >> 1);
    this.sunH = mk(hs);
    this.sunS = mk(hs);
    this.lensLo = mk(hs);
    this.scatHLo = mk(hs);
    this.scatLo = mk(hs);
    this.srcSharp.value = this.sharp.texture;
    this.srcH.value = this.scatH.texture;
    this.srcSunH.value = this.sunH.texture;
  }

  /** The shared sun map (for the debug console). */
  get sunMapRT() { return sharedSunMap(); }

  /** Leaves as seen from the sun, into the shared sun map, with a camera fitted to this layer. */
  private renderSunMap(renderer: THREE.WebGPURenderer) {
    const u = this.leafU;
    if (u.overlap.value <= 0 || this.reach.isEmpty()) return;
    const L = (u.sunDir.value as THREE.Vector3).clone().normalize();
    // Only what can shade a visible leaf matters: the view square, widened by how far the sun's
    // slant carries a shadow across the layer's depth.
    const box = this.reach.clone();
    const depth = box.max.z - box.min.z;
    const slant = Math.hypot(L.x, L.y) / Math.max(0.2, Math.abs(L.z));
    const lim = this.half * 1.05 + depth * slant;
    box.min.x = Math.max(box.min.x, -lim); box.max.x = Math.min(box.max.x, lim);
    box.min.y = Math.max(box.min.y, -lim); box.max.y = Math.min(box.max.y, lim);
    const c = box.getCenter(new THREE.Vector3());
    const cam = this.sunCam;
    cam.position.copy(c).addScaledVector(L, 1000);
    cam.up.set(0, 1, 0);
    cam.lookAt(c);
    cam.updateMatrixWorld();
    // Fit the frustum to the box as the sun sees it.
    const v = new THREE.Vector3();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
        .applyMatrix4(cam.matrixWorldInverse);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
    }
    cam.left = x0; cam.right = x1; cam.bottom = y0; cam.top = y1;
    cam.near = -z1 - 5; cam.far = -z0 + 5;
    cam.updateProjectionMatrix();
    (u.sunVP.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    (u.sunRef.value as THREE.Vector3).copy(c);
    // A texel spans this many cm; a blade nearly edge-on to the sun changes depth fast across it.
    const texelCm = Math.max(x1 - x0, y1 - y0) / SUN_MAP_PX;
    u.sunBias.value = 0.35 + texelCm * 2;

    const map = sharedSunMap();
    renderer.autoClear = true;
    renderer.setRenderTarget(map);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.sunScene, cam);
  }

  /**
   * Render the layer, slice by slice, far to near, and stack the results.
   * optics(gap) gives the blur radii and sun shift for a slice at that gap.
   * sunTarget: sunlight transmittance on the pane, shared by all layers (cleared to 1 by the caller);
   * this layer multiplies its shadows into it. Omit it to skip the sun shadow (the viewer-side caster).
   */
  render(renderer: THREE.WebGPURenderer, optics: (gapCm: number) => SliceOptics, maxSlices = 4, shadowOpacity = 0.85, sunTarget?: THREE.RenderTarget) {
    const withSun = !!sunTarget;
    const size = this.sharp.width;
    const sunSize = this.sunS.width;
    this.uShadowOpacity.value = shadowOpacity;
    const autoClear = renderer.autoClear;
    const clearTo = (rt: THREE.RenderTarget, v: number) => {
      renderer.setRenderTarget(rt);
      renderer.setClearColor(new THREE.Color(v, v, v), v);
      renderer.clear();
    };
    clearTo(this.lensAcc, 0);
    clearTo(this.scatAcc, 0);
    renderer.setClearColor(0x000000, 0);

    // Plan slices: geometric in gap, so each blurs about SLICE_RATIO× more than the one in front.
    // Leaves touching the pane get a slice of their own (gap < CONTACT_SLICE_CM), blurred as contact:
    // on frosted glass, what touches is nearly sharp.
    const u = this.leafU;
    const lo: number[] = [], hi: number[] = [], rep: number[] = [];
    if (this.isSolid) {
      const touching = this.gapMin < CONTACT_SLICE_CM && maxSlices > 1;
      const g0 = touching ? CONTACT_SLICE_CM : this.gapMin;
      const span = Math.log(Math.max(g0 * 1.01, this.gapMax) / g0);
      const rest = Math.max(1, Math.min(maxSlices - (touching ? 1 : 0), Math.ceil(span / Math.log(SLICE_RATIO))));
      const step = span / rest;
      if (touching) { lo.push(-1e9); hi.push(Math.log(g0)); rep.push(CONTACT_GAP_CM); }
      for (let k = 0; k < rest; k++) {
        lo.push(Math.log(g0) + step * k);
        hi.push(Math.log(g0) + step * (k + 1));
        rep.push(Math.exp(Math.log(g0) + step * (k + 0.5)));
      }
      lo[0] = -1e9; // the outermost slices take everything beyond them
      hi[hi.length - 1] = 1e9;
      // One dither band for all slices, so every fragment lands in exactly one.
      u.sliceBand.value = lo.length > 1 ? Math.min(step * 0.8, 0.7) : 0;
    } else {
      lo.push(-1e9); hi.push(1e9); rep.push(Math.max(0.5, this.depthCm));
      u.sliceBand.value = 0;
    }
    const n = lo.length;
    this.slices = n;
    if (this.isSolid) this.renderSunMap(renderer);

    for (let k = n - 1; k >= 0; k--) {
      u.sliceLo.value = lo[k];
      u.sliceHi.value = hi[k];
      const o = optics(rep[k]);

      renderer.autoClear = true;
      renderer.setRenderTarget(this.sharp);
      renderer.clear();
      renderer.render(this.scene, this.camera);

      // Lens: disc blur. Read from a mip level where the radius is ~6 texels.
      let lensSrc = this.sharp.texture;
      if (o.cocPx >= 0.75) {
        const lod = Math.max(0, Math.min(6, Math.floor(Math.log2(Math.max(1, o.cocPx / 6)))));
        this.uDiscLod.value = lod;
        (this.uDiscRadius.value as THREE.Vector2).set(o.cocPx / size, o.cocPx / size);
        const rt = o.cocPx >= LO_RES_PX ? this.lensLo : this.lens;
        renderer.setRenderTarget(rt);
        this.discQuad.render(renderer);
        lensSrc = rt.texture;
      }

      // Scatter: separable gaussian with σ_total = hypot(scatter, coc/2), read from a coarse mip.
      const sigma = Math.max(0.5, Math.hypot(o.scatPx, o.cocPx * 0.5));
      this.uGLod.value = Math.max(0, Math.min(7, Math.floor(Math.log2(Math.max(1, sigma / 3)))));
      const stepUV = sigma / 4 / size; // kernel σ is 4 taps
      (this.uGStepH.value as THREE.Vector2).set(stepUV, 0);
      (this.uGStepV.value as THREE.Vector2).set(0, stepUV);
      const half = sigma >= LO_RES_PX;
      this.srcH.value = (half ? this.scatHLo : this.scatH).texture;
      renderer.setRenderTarget(half ? this.scatHLo : this.scatH);
      this.gH.render(renderer);
      const scatOut = half ? this.scatLo : this.scat;
      renderer.setRenderTarget(scatOut);
      this.gV.render(renderer);

      // Sun shadow on the pane: projected along the sun, penumbra σ, at half resolution.
      if (withSun) {
        const sUV = Math.max(0.5, o.penPx) / size; // σ in pane uv
        const sTex = sUV * this.viewScale; // the same σ measured in the layer image
        this.uSunScale.value = this.viewScale;
        (this.uSunShift.value as THREE.Vector2).set(o.shiftX, o.shiftY);
        this.uSunLod.value = Math.max(0, Math.min(7, Math.floor(Math.log2(Math.max(1, (sTex * size) / 3)))));
        (this.uSunStepH.value as THREE.Vector2).set(sTex / 4, 0);
        (this.uSunStepV.value as THREE.Vector2).set(0, sUV / 4);
        renderer.setRenderTarget(this.sunH);
        this.sunH_.render(renderer);
        renderer.setRenderTarget(this.sunS);
        this.sunV_.render(renderer);
      }

      // Stack this slice over the slices behind it.
      renderer.autoClear = false;
      this.srcOver.value = lensSrc;
      renderer.setRenderTarget(this.lensAcc);
      this.overQuad.render(renderer);
      this.srcOver.value = scatOut.texture;
      renderer.setRenderTarget(this.scatAcc);
      this.overQuad.render(renderer);
      if (withSun) {
        this.srcMul.value = this.sunS.texture;
        renderer.setRenderTarget(sunTarget!);
        this.mulQuad.render(renderer);
      }
    }
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(null);
  }

  get lensTexture() { return this.lensAcc.texture; }
  get scatTexture() { return this.scatAcc.texture; }
}

export function fsMat(node: any) {
  const m = new THREE.NodeMaterial();
  m.fragmentNode = node;
  m.depthTest = false;
  m.depthWrite = false;
  return m;
}
