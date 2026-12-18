// @ts-nocheck: TSL shader graph; three.js node types are too strict to model it. Validated at shader compile.
// Static dust for Stage 1.
// 1) A low-frequency "mass" field (optical thickness τ): patches, bottom build-up,
//    old wandering rain trails with dirty rims, old palm/sleeve smear arcs.
// 2) A tiling grain tile of discrete specks, each with a random rank. The composite
//    reveals a speck only where local dust is thick enough (rank < coverage), so thin
//    dust shows fewer specks rather than a fainter haze.
import * as THREE from 'three/webgpu';
import {
  Fn, Loop, float, vec2, vec3, vec4, uv, uniform, sin, fract, dot, abs, exp, smoothstep, clamp, max, mix,
  atan, length, cos, mx_fractal_noise_float, mx_noise_float,
} from 'three/tsl';
import type { Params } from './params';
import { fsMat } from './layers';
import { rng } from './util';

const h1 = (x: any) => fract(sin(float(x).mul(127.1)).mul(43758.5453));
const h2 = (x: any) => fract(sin(dot(vec2(x), vec2(12.9898, 78.233))).mul(43758.5453));

export class DustField {
  rt: THREE.RenderTarget;
  private quad: THREE.QuadMesh;
  u = {
    base: uniform(0.75), patchiness: uniform(0.65), patchScale: uniform(2.6), bottomBias: uniform(0.35),
    trails: uniform(0.5), trailCount: uniform(12), trailWobble: uniform(0.5),
    smears: uniform(0.35), smearCount: uniform(4), seed: uniform(11),
  };
  dirty = true;

  constructor(size = 1024) {
    this.rt = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false });
    const u = this.u;
    const node = Fn(() => {
      const p = vec2(uv().x, float(1).sub(uv().y)); // y up
      const sd = u.seed;
      // Patches: large-scale fbm, contrast set by patchiness.
      const n = mx_fractal_noise_float(vec3(p.mul(u.patchScale), sd), 5, 2.0, 0.5);
      const patch = smoothstep(-0.55, 0.75, n.mul(1.3)).mul(1.7).add(0.15);
      const mottle = mx_fractal_noise_float(vec3(p.mul(22), sd.add(3)), 3, 2.0, 0.55).mul(0.22);
      const bottom = float(1).add(u.bottomBias.mul(float(1).sub(p.y)).mul(float(1).sub(p.y)).mul(2));
      const tau = u.base.mul(mix(float(1), patch, u.patchiness)).mul(bottom).mul(float(1).add(mottle)).toVar();
      const thick = tau.toVar(); // remember pre-trail thickness for rims

      // Old rain trails: wandering vertical channels, cleaner core, dirty rims (coffee-ring).
      const clean = float(0).toVar();
      const rim = float(0).toVar();
      Loop(24, ({ i }) => {
        const fi = float(i).add(sd.mul(3.1));
        const on = smoothstep(float(i).sub(0.5), float(i).add(0.5), u.trailCount.sub(1)); // i < count
        const x0 = h1(fi).mul(1.1).sub(0.05);
        const top = h1(fi.add(7.3)).mul(0.5).add(0.6);
        const len = h1(fi.add(3.7)).mul(0.6).add(0.25);
        const wob = mx_noise_float(vec2(p.y.mul(3.5), fi)).mul(0.035).add(mx_noise_float(vec2(p.y.mul(19), fi.add(5))).mul(0.006)).mul(u.trailWobble.mul(2));
        const w = h1(fi.add(1.9)).mul(0.008).add(0.003).mul(mx_noise_float(vec2(p.y.mul(9), fi.add(2))).mul(0.4).add(1));
        const dx = abs(p.x.sub(x0).sub(wob));
        const along = smoothstep(top.sub(len), top.sub(len).add(0.08), p.y).mul(smoothstep(top, top.sub(0.03), p.y));
        const core = float(1).sub(smoothstep(w.mul(0.5), w, dx));
        const ring = exp(dx.sub(w).div(w.mul(0.55)).pow(2).negate());
        clean.assign(max(clean, core.mul(along).mul(on)));
        rim.addAssign(ring.mul(along).mul(on));
      });
      tau.assign(tau.mul(float(1).sub(clean.mul(u.trails).mul(0.85))).add(rim.mul(u.trails).mul(thick).mul(0.5)));

      // Old smear arcs: banded, striated, thinning the dust where a palm or sleeve once passed.
      const smear = float(0).toVar();
      const srim = float(0).toVar();
      Loop(8, ({ i }) => {
        const fi = float(i).add(sd.mul(5.7)).add(40);
        const on = smoothstep(float(i).sub(0.5), float(i).add(0.5), u.smearCount.sub(1));
        const c = vec2(h1(fi), h1(fi.add(1.3))).mul(1.2).sub(0.1);
        const R = h1(fi.add(2.1)).mul(0.25).add(0.15);
        const bw = h1(fi.add(4.2)).mul(0.06).add(0.04);
        const a0 = h1(fi.add(6.6)).mul(6.283);
        const span = h1(fi.add(8.1)).mul(1.6).add(0.9);
        const d = p.sub(c);
        const r = length(d);
        const ang = atan(d.y, d.x);
        const da = abs(fract(ang.sub(a0).div(6.283).add(0.5)).sub(0.5)).mul(6.283);
        const angMask = smoothstep(span.mul(0.5), span.mul(0.5).sub(0.35), da);
        const radial = r.sub(R).div(bw);
        const band = float(1).sub(smoothstep(0.6, 1.0, abs(radial)));
        const striae = sin(radial.mul(34).add(mx_noise_float(vec2(ang.mul(3), fi)).mul(3))).mul(0.5).add(0.5);
        const s = band.mul(angMask).mul(mix(float(0.55), float(1), striae)).mul(on);
        smear.assign(max(smear, s));
        srim.addAssign(exp(abs(radial).sub(1.05).div(0.18).pow(2).negate()).mul(angMask).mul(on));
      });
      tau.assign(tau.mul(float(1).sub(smear.mul(u.smears).mul(0.75))).add(srim.mul(u.smears).mul(thick).mul(0.25)));

      return vec4(clamp(tau, 0, 8), clean, smear, cos(sd));
    })();
    this.quad = new THREE.QuadMesh(fsMat(node));
  }

  set(d: Params['dust']) {
    const u = this.u;
    u.base.value = d.base; u.patchiness.value = d.patchiness; u.patchScale.value = d.patchScale;
    u.bottomBias.value = d.bottomBias; u.trails.value = d.trails; u.trailCount.value = d.trailCount;
    u.trailWobble.value = d.trailWobble; u.smears.value = d.smears; u.smearCount.value = d.smearCount;
    u.seed.value = d.seed;
    this.dirty = true;
  }

  render(renderer: THREE.WebGPURenderer) {
    if (!this.dirty) return;
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    renderer.setRenderTarget(null);
    this.dirty = false;
  }
}

/**
 * Speck tile: R = rank (reveal order), G = speck coverage (soft disc / fibre),
 * B = per-speck random (glints), A = 1.
 */
export function buildGrainTile(size = 1024, seed = 3): THREE.DataTexture {
  const r = rng(seed);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { data[i * 4] = 255; data[i * 4 + 3] = 255; }
  const put = (x: number, y: number, a: number, rank: number, g: number) => {
    const xi = ((x % size) + size) % size, yi = ((y % size) + size) % size;
    const k = (yi * size + xi) * 4;
    const av = Math.round(a * 255);
    if (av > data[k + 1]) { data[k + 1] = av; data[k] = rank; data[k + 2] = g; }
  };
  const N = Math.round(size * size * 0.07);
  for (let n = 0; n < N; n++) {
    const cx = r() * size, cy = r() * size;
    const rank = Math.floor(r() * 254);
    const g = Math.floor(r() * 255);
    if (r() < 0.025) {
      // fibre: short bent line
      const len = 5 + r() * 16, a0 = r() * Math.PI * 2, bend = (r() - 0.5) * 0.15;
      for (let t = 0; t < len; t += 0.5) {
        const a = a0 + bend * t;
        put(Math.round(cx + Math.cos(a) * t), Math.round(cy + Math.sin(a) * t), 0.75, rank, g);
      }
      continue;
    }
    // Power-law radius: mostly tiny, a few larger clumps.
    const rad = Math.min(3.6, 0.55 * Math.pow(1 - r() * 0.985, -1 / 2.3));
    const R = Math.ceil(rad + 1);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx + (r() - 0.5) * 0.3, dy + (r() - 0.5) * 0.3);
      const a = Math.min(1, Math.max(0, rad + 0.5 - d));
      if (a > 0) put(Math.floor(cx) + dx, Math.floor(cy) + dy, a, rank, g);
    }
  }
  // Alpha: the frosted surface's grain (static, tileable): soft Gaussian grain. Gaussian white
  // noise, then a Gaussian blur (σ ≈ 1 texel, wrap-around), so grains are round, soft-edged and
  // dreamy rather than sandy or digital. Centred on 128.
  const raw = new Float32Array(size * size);
  for (let i = 0; i < raw.length; i++) {
    const u1 = Math.max(1e-6, r()), u2 = r(); // Box–Muller
    raw[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
  const W = [0.054, 0.244, 0.403, 0.244, 0.054]; // Gaussian, σ = 1
  const tmp = new Float32Array(size * size);
  const soft = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (let d = -2; d <= 2; d++) v += raw[y * size + ((x + d + size) % size)] * W[d + 2];
    tmp[y * size + x] = v;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (let d = -2; d <= 2; d++) v += tmp[((y + d + size) % size) * size + x] * W[d + 2];
    soft[y * size + x] = v;
  }
  let sd = 0;
  for (let i = 0; i < soft.length; i++) sd += soft[i] * soft[i];
  sd = Math.sqrt(sd / soft.length);
  for (let i = 0; i < soft.length; i++) data[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(128 + (soft[i] / sd) * 42)));

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
