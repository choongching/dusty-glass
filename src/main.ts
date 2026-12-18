import * as THREE from 'three/webgpu';
import { buildAtlas } from './atlas';
import { FoliageLayer, type SliceOptics } from './layers';
import { DustField, buildGrainTile } from './dust';
import { Composite, MAX_LAYERS, blank } from './composite';
import { Finish } from './finish';
import { DebugWipe } from './wipe';
import { setupReference } from './reference';
import { buildPanel, type ChangeKind } from './panel';
import { loadParams } from './params';
import { windAt } from './wind';
import { Specimen } from './specimen';

const p = loadParams();
const canvas = document.getElementById('glass') as HTMLCanvasElement;
const frame = document.getElementById('frame') as HTMLDivElement;
const forceWebGL = new URLSearchParams(location.search).has('webgl');

const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL });
await renderer.init();
const backendName = (renderer.backend as any).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
console.info(`[dusty-glass] backend: ${backendName}`);

const atlas = buildAtlas();
const grain = buildGrainTile(1024, 3);
const dust = new DustField(1024);
const composite = new Composite(dust.rt.texture, grain);
const layers = Array.from({ length: MAX_LAYERS }, () => new FoliageLayer(atlas, p.optics.bokehQuality));
const caster = new FoliageLayer(atlas, 8);
const wipe = new DebugWipe(frame);
const specimen = new Specimen(canvas);
composite.wipe.value = wipe.tex;
setupReference();

let finish: Finish;
let layerSize = 512;
let canvasPx = 512;
let sunRT: THREE.RenderTarget;

// ---------------------------------------------------------------------------
function halfForDepth(d: number) {
  // Perspective: a layer d cm behind the pane spans more world, so its plants look smaller.
  return (p.scene.frameCm / 2) * (p.scene.viewCm + d) / p.scene.viewCm;
}

function rebuildStructure() {
  p.layers.forEach((ly, i) => {
    if (i >= MAX_LAYERS) return;
    layers[i].build(ly.species, ly.enabled ? ly.count : 0, ly.scale, ly.seed + p.scene.seed * 101, halfForDepth(ly.depthCm), p.scene.viewPitchDeg, ly.depthCm, p.scene.viewCm, p.leaves.tipTouch);
  });
  caster.build(p.caster.species, p.caster.enabled ? p.caster.count : 0, p.caster.scale, p.caster.seed, p.scene.frameCm * 0.55, p.scene.viewPitchDeg);
}

function resize() {
  const css = Math.round(frame.clientWidth);
  const dpr = Math.min(window.devicePixelRatio || 1, p.render.dprCap);
  renderer.setPixelRatio(dpr);
  renderer.setSize(css, css, false);
  canvasPx = Math.round(css * dpr);
  layerSize = Math.max(64, Math.round(canvasPx * p.render.layerScale));
  composite.resize(canvasPx);
  layers.forEach((l) => l.resize(layerSize));
  caster.resize(Math.max(64, Math.round(layerSize / 2)));
  specimen.resize(canvasPx);
  sunRT?.dispose();
  sunRT = new THREE.RenderTarget(Math.max(32, layerSize >> 1), Math.max(32, layerSize >> 1), { type: THREE.HalfFloatType, depthBuffer: false });
  composite.sun.value = sunRT.texture;
  if (!finish) finish = new Finish(renderer, composite.rt.texture);
  finish.setInput(composite.rt.texture);
  applyLook();
}

const tmp = new THREE.Color();
const sunDir = new THREE.Vector3(0, 0, -1); // toward the sun, behind the pane (z toward the viewer)
function applyLook() {
  const L = p.light;
  const u = composite.u;
  const warm = new THREE.Color('#ffc98f');
  const white = new THREE.Color(1, 1, 1);
  (u.skyTop.value as THREE.Color).set(L.skyTop).multiplyScalar(L.skyIntensity);
  (u.skyBottom.value as THREE.Color).set(L.skyBottom).multiplyScalar(L.skyIntensity);
  (u.sunCol.value as THREE.Color).copy(white).lerp(warm, L.warmth);
  (u.sunPos.value as THREE.Vector2).set(L.sunX, 1 - L.sunY);
  u.sunSize.value = L.sunSize;
  u.sunInt.value = L.sunIntensity;
  u.sunGlow.value = L.sunGlow;
  const front = new THREE.Color().copy(white).lerp(warm, L.frontWarmth).multiplyScalar(L.frontIntensity);
  (u.frontCol.value as THREE.Color).copy(front);
  u.frontShadow.value = L.frontShadow;
  u.sunOnDust.value = L.sunOnDust;

  const O = p.optics;
  u.density.value = O.dustDensity;
  u.ballistic.value = O.ballistic;
  u.absorption.value = O.absorption;
  u.frostTau.value = O.frostThicknessMm; // 3 mm ≈ τ 3: about 5 % passes unscattered
  u.veil.value = O.veil;

  const D = p.dust;
  u.grainAmt.value = D.grain;
  u.grainRep.value = canvasPx / 1024 / D.grainSize;
  u.speckOpacity.value = D.speckOpacity;
  u.film.value = D.film;
  u.glints.value = D.glints;
  u.frostGrain.value = D.frostGrain;
  u.frostRep.value = canvasPx / 1024 / D.frostGrainPx;
  u.frostMottle.value = D.frostMottle;
  u.frostMottleFreq.value = p.scene.frameCm / D.frostMottleCm;
  u.view.value = ({ final: 0, dust: 1, sharp: 2, scattered: 3, frond: 0 } as const)[p.debug.view];

  const LV = p.leaves;
  const skyMid = tmp.set(L.skyTop).lerp(new THREE.Color(L.skyBottom), 0.5).multiplyScalar(L.skyIntensity).clone();
  // The sun sits behind the plants; in each layer's view space it points away from the viewer.
  sunDir.set((L.sunX - 0.5) * 1.2, (0.5 - L.sunY) * 1.2, -1).normalize();
  const sunCol = new THREE.Color().copy(white).lerp(warm, L.warmth).multiplyScalar(L.sunIntensity);
  p.layers.forEach((ly, i) => {
    if (i >= MAX_LAYERS) return;
    const lu = layers[i].leafU;
    lu.aerialMax.value = LV.aerial; // haze grows per fragment with its gap
    lu.transmit.value.set(LV.leafTransmit);
    lu.reflect.value.set(LV.leafReflect);
    lu.transmitScale.value = LV.transmittance;
    lu.frontLight.value.copy(front);
    lu.shapeLight.value = LV.shapeLight;
    lu.veins.value = LV.veins;
    lu.mottle.value = LV.mottle;
    lu.wear.value = LV.wear;
    lu.overlap.value = LV.overlap;
    layers[i].setLook({
      sil: new THREE.Color(LV.silhouette),
      trans: new THREE.Color(LV.translucent).multiplyScalar(L.skyIntensity * (0.6 + 0.4 * L.sunIntensity)),
      transAmt: LV.translucency,
      front: front.clone().multiply(new THREE.Color(LV.translucent)).multiplyScalar(LV.frontFill * Math.exp(-ly.depthCm / 20)),
      aerial: skyMid,
      aerialAmt: Math.min(0.95, (1 - ly.darkness) * 0.8),
      variation: LV.variation,
      transTint: new THREE.Color(LV.translucent),
      sunDir, sunCol, sky: skyMid,
    });
  });

  const frondView = p.debug.view === 'frond';
  specimen.controls.enabled = frondView;
  if (frondView) specimen.build(p.scene.seed);
  const s0 = layers[0].leafU;
  for (const k of ['sil', 'trans', 'front', 'sunCol', 'sky', 'transmit', 'reflect', 'frontLight'] as const) (specimen.u[k].value as THREE.Color).copy(s0[k].value);
  for (const k of ['transAmt', 'variation', 'transmitScale', 'shapeLight', 'veins', 'mottle', 'wear'] as const) specimen.u[k].value = s0[k].value;
  specimen.u.aerialAmt.value = 0;
  specimen.setLight(sunDir, skyMid.clone().multiplyScalar(1.4));
  wipe.enabled = p.debug.wipe && !frondView;
  wipe.radius = p.debug.brushCm / p.scene.frameCm;
  finish?.set(p.finish);
}

function onChange(k: ChangeKind) {
  if (k === 'structure') { rebuildStructure(); applyLook(); }
  else if (k === 'dust') dust.set(p.dust);
  else if (k === 'resize') resize();
  else applyLook();
}

const { fps } = buildPanel(p, onChange, { clearWipe: () => wipe.clear() });
dust.set(p.dust);
rebuildStructure();
resize();
new ResizeObserver(() => resize()).observe(frame);

// ---------------------------------------------------------------------------
let t = 0;
let last = performance.now();
let due = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now();
  // Frame cap: skip display refreshes until a frame is due. The 6 ms slack (about half a vsync)
  // keeps 30 fps on every other 60 Hz refresh, every 4th at 120 Hz, and never drops a frame when
  // the GPU itself is the limit. 120 or more means uncapped.
  if (p.render.maxFps < 120) {
    const interval = 1000 / p.render.maxFps;
    if (now < due - 6) return;
    due = now - due > interval ? now + interval : due + interval; // steady cadence; resync after a stall
  }
  fps.begin?.();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt * p.render.timeScale;
  const sdt = dt * p.render.timeScale;

  const tanT = Math.tan((p.optics.scatterDeg * Math.PI) / 180);
  const pxPerCm = layerSize / p.scene.frameCm;
  const maxDepth = Math.max(1, ...p.layers.map((l) => l.depthCm));
  const tanSun = Math.tan((p.light.sunDiscDeg * Math.PI) / 180);
  // Everything grows with the gap g between a leaf and the glass (focus is at the pane):
  //   lens bokeh ∝ aperture · g / (eye + g), dust scatter ∝ g · tan(scatter angle),
  //   sun shadow: shifted g · (sun.xy / sun.z) along the sun direction, penumbra ∝ g · tan(sun disc).
  // Sunlight on the pane starts full; each layer multiplies its shadows in.
  renderer.setRenderTarget(sunRT);
  renderer.setClearColor(0xffffff, 1);
  renderer.clear();
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(null);
  // A thick frost layer spreads light through its own volume (multiple scattering ~ its thickness),
  // so even a leaf pressed on the pane is softened by at least that much.
  const thickCm = p.optics.frostThicknessMm / 10;
  const slicePhysics = (g: number): SliceOptics => ({
    cocPx: p.optics.apertureCm * 0.5 * (g / (p.scene.viewCm + g)) * pxPerCm,
    scatPx: Math.hypot(g * tanT * 0.6, thickCm * 0.8) * pxPerCm,
    penPx: Math.hypot(g * tanSun, thickCm * 0.8) * pxPerCm,
    shiftX: (g * sunDir.x / sunDir.z) / p.scene.frameCm,
    shiftY: -(g * sunDir.y / sunDir.z) / p.scene.frameCm, // texture uv is y-down
  });

  const saver = p.render.batterySaver;
  const slices = saver ? Math.min(2, p.render.maxSlices) : p.render.maxSlices;
  const samples = saver ? Math.min(16, p.optics.bokehQuality) : p.optics.bokehQuality;

  p.layers.forEach((ly, i) => {
    if (i >= MAX_LAYERS) return;
    const layer = layers[i];
    layer.uSamples.value = samples;
    if (!ly.enabled || ly.count === 0) {
      composite.lens[i].value = blank();
      composite.scat[i].value = blank();
      return;
    }
    const delay = p.wind.depthDelay * Math.sqrt(ly.depthCm / maxDepth);
    const w = windAt(t - delay, p.wind);
    layer.update(sdt, w, p.wind.stiffness, p.wind.damping, p.wind.flutter, t, (tt) => windAt(tt - delay, p.wind));
    layer.render(renderer, slicePhysics, slices, p.light.shadowOpacity, sunRT);
    composite.lens[i].value = layer.lensTexture;
    composite.scat[i].value = layer.scatTexture;
  });

  if (p.caster.enabled && p.caster.count > 0) {
    caster.update(sdt, windAt(t + 0.4, p.wind), p.wind.stiffness, p.wind.damping, p.wind.flutter, t, (tt) => windAt(tt + 0.4, p.wind));
    const penPx = p.light.frontPenumbraCm * (caster.sharp.width / p.scene.frameCm);
    caster.render(renderer, () => ({ cocPx: 0, scatPx: penPx, penPx: 0, shiftX: 0, shiftY: 0 }), 1, 1);
    composite.caster.value = caster.scatTexture;
  } else composite.caster.value = blank();

  if (p.debug.view === 'frond') {
    specimen.wind.step(sdt, t, (tt) => windAt(tt, p.wind), p.wind.stiffness, p.wind.damping, p.wind.flutter, 150);
    specimen.render(renderer);
    finish.setInput(specimen.rt.texture);
    finish.render();
    fps.end?.();
    return;
  }
  finish.setInput(composite.rt.texture);
  dust.render(renderer);
  composite.render(renderer);
  finish.render();
  fps.end?.();
});

// Debug handle for the console.
(window as any).__dg = { p, layers, caster, composite, renderer, dust, specimen, apply: (k: ChangeKind) => onChange(k) };
