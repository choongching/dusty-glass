// Every tunable value of the Stage 1 study lives here. The panel binds to this object,
// and settings persist to localStorage. Units: cm for the physical scene, 0..1 for amounts.

// The cast is deliberately small: variety comes from seeds within a species, not from more species.
export type Species = 'monstera' | 'palm';
export const SPECIES: Species[] = ['monstera', 'palm'];

export interface LayerParams {
  enabled: boolean;
  species: Species;
  depthCm: number; // distance behind the pane
  count: number; // number of plants
  scale: number; // plant size multiplier
  darkness: number; // 0 = pale (hazy) silhouette, 1 = full silhouette
  seed: number;
}

export const defaults = {
  scene: {
    frameCm: 37.19, // physical width of the square of glass we see
    viewCm: 106, // camera distance in front of the pane
    viewPitchDeg: 15, // looking up at plants above eye level (0 = level)
    seed: 7,
  },
  light: {
    skyTop: '#e4e7e0',
    skyBottom: '#c3c7bd',
    skyIntensity: 0.3,
    sunX: 0.848, // position behind the pane, in frame units (0..1, can go outside)
    sunY: 0.187,
    sunSize: 0.337,
    sunIntensity: 0.35, // kept soft: never blown out
    sunGlow: 0.5, // width of the soft glow around the sun
    warmth: 0.05, // 0 = neutral daylight, 1 = golden hour
    frontIntensity: 0.302, // light falling on the viewer's side of the dust
    frontWarmth: 0.52,
    frontShadow: 0.609, // strength of leaf shadows cast onto the dust from the viewer's side
    frontPenumbraCm: 3.354, // softness of those shadows
    sunOnDust: 0.6, // direct sun the dust scatters toward you; leaf shadows fall on it
    sunDiscDeg: 1.5, // apparent radius of the (hazy) sun: shadow penumbra = gap × tan(this)
    shadowOpacity: 0.7, // how much sun one leaf blocks (leaves let some light through)
  },
  leaves: {
    silhouette: '#000000',
    translucent: '#787b75', // colour of light passing through thin leaves
    translucency: 0.54,
    frontFill: 0.3, // colour visible on leaves near the glass from the viewer-side light
    aerial: 0.5, // how much deep layers fade toward the sky colour
    variation: 0.4, // per-leaf brightness variety
    // 3D leaves: measured optics. Leaves against a bright sky read darker than it: only ~4–20 % of green passes.
    leafTransmit: '#3a5520', // colour of light passing through a leaf
    leafReflect: '#384a28', // colour a leaf reflects on the viewer's side
    transmittance: 0.6, // overall scale of the glow through leaves
    shapeLight: 0.15, // how much leaf angle shapes the light (0 = flat silhouette, 1 = lit 3D object)
    veins: 0.2, // faint parallel veins
    mottle: 0.3, // soft patches of thicker and thinner tissue
    wear: 0.25, // browning of old tips and margins, rare spots
    overlap: 0.85, // leaf-on-leaf shading: a leaf with another between it and the sun gets only what that one lets through
    tipTouch: 0.35, // layers within 30 cm of the glass: share of leaflets whose tips reach and press on it
  },
  layers: [
    // Near the glass: some leaflet tips press on it (see leaves.tipTouch). Further back: soft masses.
    { enabled: true, species: 'palm', depthCm: 10, count: 4, scale: 0.9, darkness: 1, seed: 6 },
    { enabled: true, species: 'palm', depthCm: 22, count: 3, scale: 1, darkness: 1, seed: 8 },
    { enabled: true, species: 'palm', depthCm: 55, count: 2, scale: 1.1, darkness: 0.9, seed: 3 },
    { enabled: true, species: 'palm', depthCm: 120, count: 2, scale: 1.1, darkness: 0.8, seed: 4 },
    { enabled: true, species: 'palm', depthCm: 300, count: 3, scale: 1, darkness: 0.6, seed: 5 },
  ] as LayerParams[],
  caster: { enabled: true, species: 'palm' as Species, count: 5, scale: 1.2, seed: 9 },
  wind: {
    strength: 0.7,
    gustiness: 1.147, // how strongly gusts rise above the base breeze
    gustRate: 0.212, // how often gusts arrive
    direction: 1, // -1 = blowing left, 1 = blowing right
    turbulence: 0.35, // small chaotic motion on top
    flutter: 1.109, // leaf-level trembling
    stiffness: 0.96, // higher = branches spring back faster
    damping: 1.315, // higher = less swing-back
    depthDelay: 0.717, // seconds a gust takes to travel through the layers
  },
  optics: {
    dustDensity: 0.9, // overall optical thickness multiplier
    ballistic: 1.5, // how fast dust stops unscattered (sharp) light
    scatterDeg: 7, // spread of light scattered by the frost: blur grows with the gap × tan(angle)
    absorption: 0.1, // light the dust swallows (darkening)
    veil: 0.25, // milky multiple-scattering lift
    frostThicknessMm: 2, // frosted layer on the plant side (permanent): softens even touching leaves; wiping dust reveals it, not clear glass
    apertureCm: 2.54, // camera lens aperture for bokeh through clean glass
    bokehQuality: 32, // disc samples
  },
  dust: {
    base: 0.9, // mean thickness
    patchiness: 0.3,
    patchScale: 2.6,
    bottomBias: 0.2, // thicker toward the bottom edge
    grain: 0.35, // speck amount
    grainSize: 1.0,
    speckOpacity: 1.0,
    film: 1.0, // fraction of dust that's a fine film vs discrete specks
    trails: 0.12, // old rain trails
    trailCount: 24,
    trailWobble: 0.5,
    smears: 0.1, // old palm/sleeve smear arcs
    smearCount: 4,
    glints: 0.1, // rare specks catching the sun
    frostGrain: 0.1, // soft Gaussian grain of the frosted back layer (static)
    frostGrainPx: 2.0, // its grain size, in screen pixels
    frostMottle: 0.09, // soft cloudy, paper-like unevenness of the frost
    frostMottleCm: 0.8, // size of those clouds, cm
    seed: 11,
  },
  finish: {
    toneMapping: 'Neutral' as 'AgX' | 'Neutral' | 'ACES',
    exposure: 1.296,
    bloom: 0.12,
    bloomRadius: 0,
    bloomThreshold: 1.609,
    halation: '#fce8da', // tint of the glow, like film halation
    chromatic: 0.033,
    vignette: 0.15,
    grain: 0.035,
    saturation: 0.85,
    contrast: 1.1,
    temperature: 0.0, // grade: -1 cool, +1 warm
  },
  render: {
    dprCap: 2,
    layerScale: 0.75, // resolution of each leaf layer relative to the canvas
    maxSlices: 4, // depth slices per 3D layer: more = smoother focus falloff, slower
    timeScale: 1.0,
    maxFps: 30, // frame cap: swaying leaves read smooth at 30, and the GPU idles between frames
    batterySaver: false, // ≤2 depth slices and 16 bokeh samples: much lighter, slightly coarser focus falloff
  },
  debug: {
    wipe: true, // crude eraser to judge the reveal (not the real interaction)
    brushCm: 1.2,
    view: 'final' as 'final' | 'dust' | 'sharp' | 'scattered' | 'frond',
  },
};

export type Params = typeof defaults;

const KEY = 'dusty-glass/params/v1';

export function loadParams(): Params {
  const p: Params = structuredClone(defaults);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) deepMerge(p, JSON.parse(raw));
    // Saved settings may name species that were removed.
    for (const l of [...p.layers, p.caster]) if (!SPECIES.includes(l.species)) l.species = 'palm';
  } catch {
    /* ignore corrupt storage */
  }
  return p;
}

export function saveParams(p: Params) {
  localStorage.setItem(KEY, JSON.stringify(p));
}

export function clearSaved() {
  localStorage.removeItem(KEY);
}

export function deepMerge(target: any, src: any) {
  for (const k of Object.keys(src ?? {})) {
    if (!(k in target)) continue;
    const v = src[k];
    if (Array.isArray(target[k]) && Array.isArray(v)) {
      for (let i = 0; i < Math.min(target[k].length, v.length); i++) {
        if (typeof target[k][i] === 'object') deepMerge(target[k][i], v[i]);
        else target[k][i] = v[i];
      }
    } else if (typeof target[k] === 'object' && target[k] !== null) deepMerge(target[k], v);
    else if (typeof v === typeof target[k]) target[k] = v;
  }
}
