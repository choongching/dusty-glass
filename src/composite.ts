// @ts-nocheck: TSL shader graph; three.js node types are too strict to model it. Validated at shader compile.
// The pane: what the eye receives through dusty glass.
// Two layers, one on each side of the glass:
//   back (plant side): a permanent, thick frosted layer. Leaves touch it. It sets the soft
//     scattered image, softens even contact, and carries a soft Gaussian grain. Wiping never removes it.
//   front (viewer side): the dust. Wiping clears it: veil, specks, trails, light caught on the dust.
// Physics (after Gu et al., "Dirty Glass", EGSR 2007, simplified):
//   b  = e^(−τ·k)                 fraction of light passing unscattered (ballistic)
//   I  = b · I_clear + (1 − b) · I_scattered
//   I_clear      = the world seen through clean glass (camera bokeh only)
//   I_scattered  = the world blurred by the dust's scatter lobe; blur ∝ distance behind the pane
// plus absorption, a faint multiple-scattering veil, and dust lit from the viewer's side
// (where leaf shadows from behind the viewer fall on it).
// Direct sun on the dust: sunlight reaches the whole pane from behind and the dust scatters part
// of it toward the eye (more when looking toward the sun). Leaves cast their shadows onto it, each
// shifted along the sun direction and softened by its gap (from the layers' sun textures).
// Clean glass catches no light, so a wiped stroke has no shadow on it.
import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uv, uniform, texture, exp, mix, smoothstep, clamp, length, max, select, dot,
  mx_fractal_noise_float,
} from 'three/tsl';
import { fsMat } from './layers';

export const MAX_LAYERS = 5;

export class Composite {
  rt!: THREE.RenderTarget;
  private quad: THREE.QuadMesh;
  lens = Array.from({ length: MAX_LAYERS }, () => texture(blank()));
  scat = Array.from({ length: MAX_LAYERS }, () => texture(blank()));
  sun = texture(white()); // sunlight transmittance on the pane, all layers multiplied
  caster = texture(blank());
  wipe = texture(blank());
  dust: ReturnType<typeof texture>;
  grain: ReturnType<typeof texture>;

  u = {
    skyTop: uniform(new THREE.Color()), skyBottom: uniform(new THREE.Color()), sunCol: uniform(new THREE.Color()),
    sunPos: uniform(new THREE.Vector2(0.7, 0.3)), sunSize: uniform(0.1), sunInt: uniform(1), sunGlow: uniform(0.45),
    frontCol: uniform(new THREE.Color()), frontShadow: uniform(0.7), sunOnDust: uniform(0.5),
    density: uniform(1), ballistic: uniform(1), absorption: uniform(0.18), veil: uniform(0.1),
    grainAmt: uniform(0.7), grainRep: uniform(1), speckOpacity: uniform(1.6), film: uniform(0.55), glints: uniform(0.25),
    view: uniform(0),
    // Frosted surface texture: fine sandy grain (from the grain tile's alpha) and soft paper-like mottle.
    frostTau: uniform(0), // extra optical depth of a thick frost layer
    frostGrain: uniform(0.06), frostRep: uniform(1), frostMottle: uniform(0.05), frostMottleFreq: uniform(60),
  };

  constructor(dustTex: THREE.Texture, grainTex: THREE.Texture) {
    this.dust = texture(dustTex);
    this.grain = texture(grainTex);
    const u = this.u;

    const node = Fn(() => {
      const p = uv(); // texture lookups: full-screen uv, y down
      const f = vec2(p.x, float(1).sub(p.y)); // physical frame coords, y up
      // ---- dust thickness ------------------------------------------------
      const wiped = this.wipe.sample(p).r;
      const tauLow = this.dust.sample(p).r.mul(u.density).mul(float(1).sub(wiped));
      const coverage = clamp(tauLow.mul(u.grainAmt).mul(0.45), 0, 0.97);
      const g1 = this.grain.sample(p.mul(u.grainRep));
      const g2 = this.grain.sample(vec2(p.y.negate(), p.x).mul(u.grainRep.mul(0.43)).add(0.37));
      const sp1 = g1.g.mul(smoothstep(g1.r, g1.r.add(0.02), coverage));
      const sp2 = g2.g.mul(smoothstep(g2.r, g2.r.add(0.02), coverage.mul(0.6)));
      const speck = max(sp1, sp2);
      // A thick layer: its body scatters on top of the dust, so almost nothing passes unscattered.
      const tau = tauLow.mul(u.film).add(speck.mul(u.speckOpacity).mul(float(1).sub(wiped)));
      const b = exp(tau.mul(u.ballistic).negate());
      // The frosted back layer: only exp(−τ_frost) passes unscattered, wiped or not, so even touching
      // leaves lose their crisp edge. It changes only the sharp-vs-scattered balance; the milky
      // lift and the light caught on the front belong to the dust.
      const bFrost = exp(u.frostTau.negate());
      const bSharp = b.mul(bFrost);

      // ---- sky behind everything ----------------------------------------
      const sky = mix(vec3(u.skyBottom), vec3(u.skyTop), f.y);
      const sd = length(f.sub(u.sunPos));
      const sunSharp = exp(sd.div(u.sunSize).pow(2).mul(-2)).add(exp(sd.div(u.sunSize.mul(3)).negate()).mul(0.25));
      const sunScat = exp(sd.div(u.sunSize.add(u.sunGlow)).pow(2).negate()).mul(0.75);
      const skySharp = sky.add(vec3(u.sunCol).mul(u.sunInt).mul(sunSharp));
      const skyScat = sky.add(vec3(u.sunCol).mul(u.sunInt).mul(sunScat));

      // ---- layers, far to near -----------------------------------------
      const cs = skySharp.toVar();
      const cc = skyScat.toVar();
      for (let i = MAX_LAYERS - 1; i >= 0; i--) {
        const L = this.lens[i].sample(p);
        const S = this.scat[i].sample(p);
        cs.assign(L.rgb.add(cs.mul(float(1).sub(L.a))));
        cc.assign(S.rgb.add(cc.mul(float(1).sub(S.a))));
      }

      // ---- the dust layer -------------------------------------------------
      const col = mix(cc, cs, bSharp).toVar();
      col.mulAssign(b.add(float(1).sub(b).mul(float(1).sub(u.absorption))));
      const skyMean = mix(vec3(u.skyBottom), vec3(u.skyTop), 0.5).add(vec3(u.sunCol).mul(u.sunInt).mul(0.15));
      col.addAssign(skyMean.mul(u.veil).mul(float(1).sub(b)));
      // Viewer-side light on the dust, dappled by leaves behind the viewer.
      const shadow = this.caster.sample(p).a.mul(u.frontShadow);
      const dustCatch = float(1).sub(exp(tau.mul(-0.9)));
      col.addAssign(vec3(u.frontCol).mul(float(1).sub(shadow)).mul(dustCatch));
      // Direct sun scattered by the dust, with the leaves' shadows on it.
      const sunVis = this.sun.sample(p).r;
      const phase = float(0.35).add(exp(sd.mul(-2.5)).mul(0.9)); // forward-scatter lobe toward the sun
      col.addAssign(vec3(u.sunCol).mul(u.sunInt).mul(u.sunOnDust).mul(phase).mul(sunVis).mul(dustCatch));
      // Rare specks catching the sun.
      const glint = speck.mul(smoothstep(float(1).sub(u.glints.mul(0.12)), 1, g1.b))
        .mul(exp(sd.mul(-2.2))).mul(u.sunInt).mul(3);
      col.addAssign(vec3(u.sunCol).mul(glint));

      // ---- frosted surface texture ---------------------------------------
      // Static, in the pane: the etched back layer scatters a little unevenly, so the light it
      // scatters carries a soft Gaussian grain over a cloudy mottle. Weighted by how much light
      // is scattered (frost and dust together), so it stays when the dust is wiped.
      const fine = this.grain.sample(p.mul(u.frostRep)).a.sub(0.5).mul(2);
      const mottle = mx_fractal_noise_float(vec3(f.mul(u.frostMottleFreq), 0.37), 4, 2.1, 0.55);
      const frost = fine.mul(u.frostGrain).add(mottle.mul(u.frostMottle));
      col.mulAssign(float(1).add(frost.mul(float(1).sub(bSharp))));

      // ---- debug views ---------------------------------------------------
      const dustView = vec3(float(1).sub(b));
      const out = select(u.view.equal(1), dustView, select(u.view.equal(2), cs, select(u.view.equal(3), cc, col)));
      return vec4(out, 1);
    })();
    this.quad = new THREE.QuadMesh(fsMat(node));
    void dot;
  }

  resize(size: number) {
    this.rt?.dispose();
    this.rt = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false });
  }

  render(renderer: THREE.WebGPURenderer) {
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    renderer.setRenderTarget(null);
  }
}

let _white: THREE.DataTexture | null = null;
/** Full sunlight: what an empty layer passes. */
export function white() {
  if (!_white) {
    _white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    _white.needsUpdate = true;
  }
  return _white;
}

let _blank: THREE.DataTexture | null = null;
export function blank() {
  if (!_blank) {
    _blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    _blank.needsUpdate = true;
  }
  return _blank;
}
