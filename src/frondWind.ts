// @ts-nocheck: TSL shader graph; three.js node types are too strict to model it. Validated at shader compile.
// Wind for 3D fronds, in three tiers (slow to fast):
//   1. frond bend: a damped spring per frond (CPU), so a gust bends it and the release swings it back past rest.
//      Each frond feels the gust at its own time (the gust front travels across the scene).
//   2. leaflet streaming: leaflets lift and stream downwind, more toward their tips.
//   3. leaflet flutter: fast ripple along each leaflet's normal, with its own phase, never in step.
// Shape is kept: the bend is a displacement renormalised to the original distance from the frond root.
import * as THREE from 'three/webgpu';
import {
  Fn, float, vec3, int, uniform, uniformArray, attribute, positionLocal,
  sin, pow, length, normalize, mix,
} from 'three/tsl';
import type { WindSample } from './plants';
import { noise1, range, type Rng } from './util';

export const MAX_FRONDS = 16;

interface FrondState {
  root: THREE.Vector3; len: number; k: number; zeta: number; phase: number; resp: number;
  sway: number; swayV: number; nod: number; nodV: number;
}

export class FrondWind {
  fronds: FrondState[] = [];
  roots = uniformArray(Array.from({ length: MAX_FRONDS }, () => new THREE.Vector4()), 'vec4');
  state = uniformArray(Array.from({ length: MAX_FRONDS }, () => new THREE.Vector4()), 'vec4');
  uTime = uniform(0);
  uFlutter = uniform(1);
  uDir = uniform(new THREE.Vector3(1, 0, 0));
  private air = 0; // smoothed gust level that drives the small-scale motion

  reset() { this.fronds = []; }

  add(r: Rng, root: THREE.Vector3, len: number) {
    if (this.fronds.length >= MAX_FRONDS) return;
    // Long fronds are slower; each has its own stiffness and response.
    const k = (14 + 900 / (len + 20)) * range(r, 0.75, 1.3);
    this.fronds.push({
      root: root.clone(), len, k, zeta: range(r, 0.1, 0.18), phase: range(r, 0, 100), resp: range(r, 0.7, 1.3),
      sway: 0, swayV: 0, nod: 0, nodV: 0,
    });
  }

  /**
   * windFn(t) gives the wind at a time; each frond samples it with a delay set by its x position,
   * so a gust arrives at one frond and then the next.
   */
  step(dt: number, time: number, windFn: (t: number) => WindSample, stiffness: number, damping: number, flutter: number, spanCm: number) {
    const w0 = windFn(time);
    this.air += (Math.min(1.5, Math.abs(w0.force) + w0.turb * 0.3) - this.air) * Math.min(1, dt * 1.5);
    this.uTime.value = time;
    this.uFlutter.value = flutter;
    (this.uDir.value as THREE.Vector3).set(Math.sign(w0.force) || 1, 0, 0);
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    this.fronds.forEach((f, i) => {
      // Gust front: about 2.5 frame-widths per second, left to right (or right to left).
      const delay = ((f.root.x / spanCm) * 0.5 + 0.5) * 0.6 * (w0.force >= 0 ? 1 : -1) + 0.3;
      const w = windFn(time - Math.max(0, delay));
      const k = f.k * stiffness;
      const c = 2 * f.zeta * damping * Math.sqrt(k);
      const target = w.force * f.resp * 0.45 + w.turb * noise1(time * 0.9 + f.phase, 3) * 0.25;
      const nodTarget = w.turb * noise1(time * 0.6 + f.phase * 1.7, 9) * 0.35 + Math.abs(w.force) * 0.08;
      for (let s = 0; s < sub; s++) {
        f.swayV += (k * (target - f.sway) - c * f.swayV) * h;
        f.sway += f.swayV * h;
        f.nodV += (k * 0.8 * (nodTarget - f.nod) - c * f.nodV) * h;
        f.nod += f.nodV * h;
      }
      (this.roots.array[i] as THREE.Vector4).set(f.root.x, f.root.y, f.root.z, f.len);
      (this.state.array[i] as THREE.Vector4).set(f.sway, f.nod, this.air, f.phase);
    });
  }

  /** Vertex displacement node for the leaf material. */
  positionNode() {
    return Fn(() => {
      const w = attribute('wind', 'vec4');
      const id = int(w.x);
      const sR = w.y; // along the rachis (leaflets use their attachment point)
      const uL = w.z; // along the leaflet, 0 on the rachis
      const ph = w.w;
      const rt = this.roots.element(id);
      const st = this.state.element(id);
      const root = rt.xyz;
      const L = rt.w;
      const rel = positionLocal.sub(root);
      const dist = length(rel);

      // 1. Frond bend: downwind (x) and toward/away from the viewer (z), growing toward the tip.
      const bendW = pow(sR, 1.7);
      const bend = vec3(st.x, st.y.mul(-0.3), st.y).mul(L).mul(0.35).mul(bendW);
      const bent = normalize(rel.add(bend)).mul(dist);

      // 2 + 3. Leaflets: stream downwind and lift a little; flutter along the normal.
      const air = st.z.add(0.12); // never perfectly still
      const tip = pow(uL, 1.5);
      const leafLen = L.mul(0.3);
      const stream = vec3(this.uDir).mul(air.mul(0.18)).add(vec3(0, 1, 0).mul(air.mul(0.05))).mul(leafLen).mul(tip);
      const t = this.uTime;
      const flut = sin(t.mul(mix(9, 15, float(0.5).add(sin(ph).mul(0.5)))).add(ph).add(uL.mul(4)))
        .mul(0.6).add(sin(t.mul(3.1).add(ph.mul(1.3))).mul(0.4));
      // One direction per leaflet (not the vertex normal, which differs on the two folded halves
      // and would tear the leaflet open along its midrib).
      const fdir = normalize(vec3(sin(ph.mul(2.3)).mul(0.3), 1, sin(ph.mul(1.7))));
      const flutter = fdir.mul(flut.mul(air).mul(this.uFlutter).mul(leafLen).mul(0.035).mul(tip));
      return root.add(bent).add(stream).add(flutter);
    })();
  }
}
