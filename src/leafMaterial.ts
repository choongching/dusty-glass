// @ts-nocheck: TSL shader graph; three.js node types are too strict to model it. Validated at shader compile.
// Shading for real 3D leaves seen through frosted, dusty glass, in daylight that is mostly behind them.
//
// What reads as real here is a soft, dark, faintly luminous silhouette, not a lit 3D object:
// the user's frosted-glass references show near leaves as olive shapes, darker than the sky behind,
// with almost no internal detail. So the leaf colour is built from measured leaf optics:
//   transmitted = T(λ) · (sun behind + sky behind)     T ≈ 4–20 % green, very little red and blue
//   reflected   = R(λ) · (sky above + viewer-side light) R ≈ 5–8 %, small next to the glow
// with only a little dependence on leaf orientation ("shape light"), because diffuse transmission
// through a thin blade hardly depends on angle. A strong n·L term is what made the folds look plastic.
//
// The blade's surface is procedural and deliberately faint: parallel veins (palms are monocots),
// soft mesophyll mottling, a thinner margin, rare blemishes, browning on old tips and margins,
// and a torn (not square) end on broken leaflets. Each is barely visible on its own; together
// they stop the fill from being perfectly flat.
//
// Depth behind the glass ("gap", cm) is known per fragment. It drives:
//   - a soft stop at the pane: leaves press against the glass instead of passing through it
//   - depth slicing: the layer renders in slices of gap, each blurred by its own radius,
//     with a dithered boundary so no seam shows (the blur hides the dither)
//   - aerial haze that grows with the gap, so leaves at the glass stay dark
//
// Leaf-on-leaf shading: each 3D layer renders its leaves once from the sun (makeSunDepthMaterial)
// into a map of "how far toward the sun is the first leaf". A fragment with another leaf between it
// and the sun gets only what that leaf lets through: direct sun drops to ~T (≈ 10–15 %, diffused),
// and the sky behind it is partly blocked. Where leaflets overlap, the stack reads darker, as it does
// for real (two blades pass T², not T).
//
// Output is premultiplied and opaque: the leaf outline is geometry (plus the torn edge).
import * as THREE from 'three/webgpu';
import {
  float, vec2, vec3, vec4, uv, uniform, attribute, normalViewGeometry, faceDirection,
  mix, pow, clamp, smoothstep, abs, max, dot, normalize, fract, sin,
  Fn, If, Discard, varying, positionLocal, sqrt, log, exp, interleavedGradientNoise, screenCoordinate,
  mx_noise_float, mx_fractal_noise_float, mx_worley_noise_float, texture, cos, step,
} from 'three/tsl';

/** How close (cm) a leaf can get to the pane: the soft stop's knee. */
const GLASS_KNEE = 0.6; // contact settles ~3 mm behind the glass

export interface LeafUniforms {
  // Shared look (also used by the 2D sprite path)
  sil: any; trans: any; transAmt: any; front: any; aerial: any; aerialAmt: any; variation: any;
  sunDir: any; sunCol: any; sky: any;
  /** Gap-driven terms: glass plane z (layer coords), haze at depth, slice bounds in log(gap), dither band. */
  glassZ: any; aerialMax: any; sliceLo: any; sliceHi: any; sliceBand: any;
  /** 3D leaf optics: linear transmittance and reflectance, their scale, viewer-side light. */
  transmit: any; reflect: any; transmitScale: any; frontLight: any;
  /** How much leaf orientation shapes the light (0 = flat silhouette). Surface detail amounts. */
  shapeLight: any; veins: any; mottle: any; wear: any;
  /** Leaf-on-leaf shading: sun-view projection, depth-from-sun map, its texel (uv), bias (cm),
   *  the map's reference point, and the strength (0 = off). */
  sunVP: any; sunMap: any; sunTexel: any; sunBias: any; sunRef: any; overlap: any;
}

const emptyMap = (() => {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
})();

export function makeLeafUniforms(): LeafUniforms {
  return {
    sil: uniform(new THREE.Color()), trans: uniform(new THREE.Color()), transAmt: uniform(0.2),
    front: uniform(new THREE.Color()), aerial: uniform(new THREE.Color()), aerialAmt: uniform(0),
    variation: uniform(0.25),
    // View space: x right, y up, z toward the viewer. The sun is behind the plants.
    sunDir: uniform(new THREE.Vector3(0.3, 0.3, -1).normalize()),
    sunCol: uniform(new THREE.Color(0.25, 0.25, 0.25)),
    sky: uniform(new THREE.Color(0.2, 0.2, 0.2)),
    glassZ: uniform(1e4), aerialMax: uniform(0),
    sliceLo: uniform(-1e9), sliceHi: uniform(1e9), sliceBand: uniform(0),
    transmit: uniform(new THREE.Color(0.07, 0.16, 0.01)), reflect: uniform(new THREE.Color(0.04, 0.07, 0.02)),
    transmitScale: uniform(1), frontLight: uniform(new THREE.Color(0.3, 0.3, 0.3)),
    shapeLight: uniform(0.25), veins: uniform(0.25), mottle: uniform(0.35), wear: uniform(0.4),
    sunVP: uniform(new THREE.Matrix4()), sunMap: texture(emptyMap), sunTexel: uniform(1 / 1024),
    sunBias: uniform(0.4), sunRef: uniform(new THREE.Vector3()), overlap: uniform(0),
  };
}

/** Where a leaf vertex ends up: wind-displaced, then held back by the soft stop at the glass.
 *  gap' = ½(gap + √(gap² + k²)), so gap' ≈ gap far away and → k/2 at contact. */
function placeLeaf(u: LeafUniforms, positionNode?: any) {
  const pos = positionNode ?? positionLocal;
  const gapRaw = u.glassZ.sub(pos.z);
  const gapSoft = gapRaw.add(sqrt(gapRaw.mul(gapRaw).add(GLASS_KNEE * GLASS_KNEE))).mul(0.5);
  return { placed: vec3(pos.x, pos.y, u.glassZ.sub(gapSoft)), gapSoft };
}

/** Distance (cm) toward the sun from the map's reference point: larger = nearer the sun. */
const towardSun = (u: LeafUniforms, p: any) => dot(p.sub(u.sunRef), normalize(vec3(u.sunDir)));

/** Leaves seen from the sun: writes (distance toward the sun, 1). Rendered with depth test from a
 *  camera on the sun side, so each texel keeps the leaf nearest the sun. */
export function makeSunDepthMaterial(u: LeafUniforms, positionNode?: any) {
  const { placed } = placeLeaf(u, positionNode);
  const d = varying(towardSun(u, placed), 'vSunD');
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.side = THREE.DoubleSide;
  mat.positionNode = placed;
  mat.fragmentNode = vec4(d, 1, 0, 1);
  mat.depthTest = true;
  mat.depthWrite = true;
  return mat;
}

/** 0 between lines, 1 on a line: periodic thin lines along x·n, softened over w (0..1 of the period). */
const lines = (x: any, n: number, w: number) => float(1).sub(smoothstep(0, w, abs(fract(x.mul(n).add(0.5)).sub(0.5)).mul(2)));

export function makeLeafMaterial(u: LeafUniforms, positionNode?: any) {
  // ---- placement: soft stop at the glass -------------------------------------------------
  const { placed, gapSoft } = placeLeaf(u, positionNode);
  const gap = varying(gapSoft, 'vGap');
  const sunClip = varying(u.sunVP.mul(vec4(placed, 1)), 'vSunClip');
  const selfD = varying(towardSun(u, placed), 'vSunSelf');

  // ---- per-vertex data ---------------------------------------------------------------------
  const leaf = attribute('leaf', 'vec4');
  const tone = leaf.x; // −1..1 per leaflet
  const transScale = leaf.y; // per-leaflet transmittance (species and age vary it ~6×)
  const isRachis = leaf.z;
  const age = leaf.w;
  const dims = attribute('dims', 'vec3'); // length cm, width cm, torn end (u)
  const seed = attribute('wind', 'vec4').w; // per-leaflet phase, 0..100
  const along = uv().x;
  const across = uv().y; // −1 edge, 0 midrib, +1 edge
  const isBlade = float(1).sub(isRachis);

  // Blade coordinates in cm, offset per leaflet so no two share a pattern.
  const P = vec2(along.mul(dims.x), across.mul(dims.y).mul(0.5)).add(vec2(seed.mul(1.37), seed.mul(0.71)));

  // ---- surface: faint structure that modulates thickness (and so the glow) ------------------
  const wob = mx_noise_float(vec2(P.x.mul(0.12), seed)).mul(0.04); // veins are never ruler-straight
  const ax = abs(across);
  const midrib = float(1).sub(smoothstep(0.0, 0.12, ax));
  const veinNet = lines(across.add(wob), 9, 0.22).mul(0.35).add(lines(across.add(wob), 2.5, 0.1).mul(0.65));
  const veins = clamp(midrib.mul(0.6).add(veinNet.mul(u.veins)), 0, 1);
  // Mesophyll: soft patches of thicker and thinner tissue, plus a faint fine grain.
  const patches = mx_fractal_noise_float(vec3(P.mul(0.22), seed.mul(0.1)), 3, 2.0, 0.5);
  const grain = mx_noise_float(vec3(P.mul(2.5), seed));
  const thick = float(1).add(patches.mul(0.22).add(grain.mul(0.05)).mul(u.mottle));
  // The margin is thinner: a slightly brighter rim when backlit.
  const margin = smoothstep(0.65, 1.0, ax).mul(0.18);
  // Wear: browning from old tips and margins, and rare spots. All scaled by age and the wear amount.
  const edgeN = mx_noise_float(vec2(P.x.mul(0.6), seed.mul(3.1))).mul(0.5).add(0.5);
  const tipDry = smoothstep(0.6, 1.0, along).mul(smoothstep(0.45, 1.0, age));
  const marginDry = smoothstep(float(1).sub(age.mul(0.3).mul(edgeN)), 1.0, ax).mul(age);
  const spotCells = mx_worley_noise_float(P.mul(0.45));
  const spotGate = smoothstep(0.55, 0.8, mx_noise_float(vec2(P.mul(0.08)).add(seed.mul(0.37))));
  const spots = float(1).sub(smoothstep(0.06, 0.16, spotCells)).mul(spotGate).mul(age.mul(0.7).add(0.15));
  const brown = clamp(tipDry.add(marginDry.mul(0.6)).add(spots.mul(0.8)), 0, 1).mul(u.wear).mul(isBlade);

  // ---- optics ---------------------------------------------------------------------------------
  // Per-leaflet tint: some yellower, some bluer, as in any real canopy.
  const t = tone.mul(u.variation);
  const hue = vec3(float(1).add(t.mul(0.3)), float(1).add(t.mul(0.08)), float(1).sub(t.mul(0.35)));
  const thin = float(1).sub(veins.mul(0.45)).div(thick).add(margin).mul(mix(1, 0.6, age));
  const Tleaf = vec3(u.transmit).mul(hue).mul(transScale).mul(u.transmitScale).mul(thin);
  // Dead tissue: brown, and passes much less light.
  const Tdead = vec3(0.09, 0.05, 0.012).mul(u.transmitScale);
  const T = mix(Tleaf, Tdead, brown).mul(mix(1, 0.03, isRachis)); // the rachis is nearly opaque
  const Rleaf = vec3(u.reflect).mul(hue);
  const R = mix(mix(Rleaf, vec3(0.1, 0.075, 0.045), brown), vec3(u.reflect).mul(vec3(1.7, 1.5, 1.0)), isRachis);

  // ---- light ------------------------------------------------------------------------------------
  // Normal toward the viewer's side of whichever face we see.
  const n = normalize(normalViewGeometry).mul(faceDirection).toVar();
  const underside = float(1).sub(faceDirection).mul(0.5); // 1 when we see the back face
  const L = normalize(vec3(u.sunDir));
  const V = vec3(0, 0, 1);
  const S = u.shapeLight;
  // Through the blade: diffuse transmission is nearly isotropic; a heavily wrapped term keeps a hint of shape.
  const backWrap = mix(float(1), clamp(dot(n.negate(), L).mul(0.5).add(0.5), 0, 1), S);
  // Looking toward the sun through the leaf: a gentle forward-scatter glow (same for the whole leaf).
  const glow = pow(clamp(dot(V.negate(), L), 0, 1), 6).mul(0.6);
  // Another leaf between this one and the sun? Four jittered taps of the sun map: a soft edge
  // (the sun disc and the shading leaf's own diffusion), and the slice blur hides the dither.
  const suv = vec2(sunClip.x.mul(0.5).add(0.5), float(0.5).sub(sunClip.y.mul(0.5)));
  const rot = interleavedGradientNoise(screenCoordinate.xy).mul(6.2831853);
  // (A plain sum, not toVar/addAssign: statements outside an Fn are not recorded into the shader.)
  let occ: any = float(0);
  for (let k = 0; k < 4; k++) {
    const a = rot.add(k * 1.5707963);
    const o = vec2(cos(a), sin(a)).mul(u.sunTexel).mul(1.5);
    const m = u.sunMap.sample(suv.add(o)).level(0);
    occ = occ.add(step(selfD.add(u.sunBias), m.x).mul(m.y));
  }
  const shade = occ.mul(0.25).mul(u.overlap);
  // Shaded: the sun arrives only through the other blade (~12 %), the sky behind is partly blocked.
  const sunVis = mix(float(1), float(0.12), shade);
  const skyVis = mix(float(1), float(0.65), shade);
  const through = vec3(u.sunCol).mul(backWrap.mul(0.8).add(glow)).mul(sunVis).add(vec3(u.sky).mul(0.9).mul(skyVis));
  // On the viewer's side: sky from above and the viewer-side light, softly shaped.
  const skyAbove = vec3(u.sky).mul(mix(float(0.7), n.y.mul(0.5).add(0.5), S));
  const frontTerm = vec3(u.frontLight).mul(mix(float(0.6), clamp(n.z, 0, 1), S));
  const sunOnFace = vec3(u.sunCol).mul(clamp(dot(n, L), 0, 1)).mul(S); // a face turned toward the sun
  const reflected = R.mul(mix(1, 1.2, underside)).mul(skyAbove.add(frontTerm).add(sunOnFace));
  const lit = T.mul(through).add(reflected);

  // Haze grows with the gap; the per-layer bias (aerialAmt) pales a whole layer on purpose.
  const haze = clamp(u.aerialAmt.add(u.aerialMax.mul(float(1).sub(exp(gap.div(-90))))), 0, 0.95);
  const col = mix(lit, vec3(u.aerial), haze);

  // A broken leaflet ends in a ragged tear, not a square cut.
  const torn = dims.z.lessThan(0.99);
  const tearLine = dims.z.sub(float(0.04).mul(mx_noise_float(vec2(across.mul(3), seed)).mul(0.5).add(0.5)).add(0.01));

  const mat = new THREE.MeshBasicNodeMaterial();
  mat.side = THREE.DoubleSide;
  mat.positionNode = placed;
  mat.colorNode = col;
  mat.fragmentNode = Fn(() => {
    // Keep this fragment only in its own slice. Every slice sees the same noise for a pixel,
    // so each fragment lands in exactly one slice.
    const nz = interleavedGradientNoise(screenCoordinate.xy).sub(0.5);
    const lg = log(max(gap, 0.01)).add(nz.mul(u.sliceBand));
    If(lg.lessThan(u.sliceLo).or(lg.greaterThanEqual(u.sliceHi)), () => { Discard(); });
    If(torn.and(along.greaterThan(tearLine)).and(isRachis.lessThan(0.5)), () => { Discard(); });
    return vec4(col, 1);
  })();
  mat.depthTest = true;
  mat.depthWrite = true;
  mat.transparent = false;
  return mat;
}
