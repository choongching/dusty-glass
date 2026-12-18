// A palm frond as real 3D geometry, grown from botany rather than drawn.
//
// Rachis: a tapered tube that leaves its root, then bends toward gravity more and more
// toward the thin tip (length-preserving).
// Leaflets: about 40–65 per side, swept toward the tip. The length profile peaks a little
// before mid-rachis (VPalm). Each leaflet is a V-folded strip (≈140° V) that arches up
// off the rachis, then hangs under its own weight, with its own twist, so no two match.
//
// Units are cm. World axes: x right, y up (gravity −y), z toward the viewer.
// Each vertex carries `leaf` = (shade −1..1, transmittance scale, isRachis, age 0..1)
// and uv = (u along the leaflet or rachis, t across: −1 edge, 0 midrib, +1 edge).
import * as THREE from 'three/webgpu';
import { type Rng, range, lerp, clamp } from './util';

export interface FrondSpec {
  root: THREE.Vector3;
  heading: THREE.Vector3; // initial rachis direction (unit)
  length: number; // rachis length, cm
  age: number; // 0 young (erect, flat, fresh) .. 1 old (drooping, hanging, worn)
}

export interface FrondStyle {
  droop: number; // rachis bend under gravity, multiplier
  hang: number; // leaflet hang under gravity, multiplier
  fold: number; // leaflet V-fold half-angle, degrees
  leaflets: number; // leaflets per side (approx)
  leafletLength: number; // longest leaflet as a fraction of the rachis
  leafletWidth: number; // leaflet width as a fraction of its length
  keel: number; // how far leaflets rise out of the frond plane, degrees
  twist: number; // per-leaflet twist range, degrees
  damage: number; // 0..1 chance-ish of missing / broken leaflets
}

export const defaultFrondStyle: FrondStyle = {
  droop: 1, hang: 1, fold: 22, leaflets: 52, leafletLength: 0.3, leafletWidth: 0.055,
  keel: 24, twist: 35, damage: 0.35,
};

/** Growing buffers that several fronds append to, then become one BufferGeometry. */
export class MeshBuilder {
  pos: number[] = [];
  uv: number[] = [];
  leaf: number[] = [];
  wind: number[] = [];
  dims: number[] = [];
  idx: number[] = [];
  /** Physical size for the next vertices: (length cm, width cm, where a torn blade ends in u). */
  d: [number, number, number] = [20, 2, 1];
  /** Wind binding for the next vertices: (frond id, position along rachis, position along leaflet, phase). */
  w: [number, number, number, number] = [0, 0, 0, 0];
  get count() { return this.pos.length / 3; }
  v(p: THREE.Vector3, u: number, t: number, shade: number, trans: number, isRachis: number, age: number) {
    this.pos.push(p.x, p.y, p.z);
    this.uv.push(u, t);
    this.leaf.push(shade, trans, isRachis, age);
    this.wind.push(...this.w);
    this.dims.push(...this.d);
    return this.count - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, b, d, c); }
  toGeometry(transform?: THREE.Matrix4) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('leaf', new THREE.Float32BufferAttribute(this.leaf, 4));
    g.setAttribute('wind', new THREE.Float32BufferAttribute(this.wind, 4));
    g.setAttribute('dims', new THREE.Float32BufferAttribute(this.dims, 3));
    g.setIndex(this.idx);
    if (transform) g.applyMatrix4(transform);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _a = new THREE.Vector3();

/** Rotate `v` (and any companions) toward gravity by `angle` radians, about the axis v × down. */
function bendToward(target: THREE.Vector3, angle: number, v: THREE.Vector3, ...also: THREE.Vector3[]) {
  _a.crossVectors(v, target);
  let s = _a.length();
  if (s < 1e-3) {
    // Pointing straight along or against gravity: any horizontal axis will do.
    if (v.dot(target) > 0) return;
    _a.set(1, 0, 0.3).cross(v);
    s = _a.length();
  }
  // Never bend past the target direction.
  const maxA = Math.atan2(s, v.dot(target));
  _q.setFromAxisAngle(_a.divideScalar(s), Math.sign(angle) * Math.min(Math.abs(angle), maxA));
  v.applyQuaternion(_q);
  for (const o of also) o.applyQuaternion(_q);
}

/** Leaflet length along the rachis: short at the base, peak at ~45%, tapering to the tip. */
function lengthProfile(s: number) {
  if (s < 0.45) return lerp(0.3, 1, Math.pow(s / 0.45, 0.7));
  return lerp(1, 0.22, Math.pow((s - 0.45) / 0.55, 1.25));
}

/**
 * The pane, for plants close enough to touch it. Plane: n·p = d (n points from the plant toward
 * the glass, in the frond's own coordinates). chance: share of leaflets that reach for it.
 */
export interface GlassContact { n: THREE.Vector3; d: number; chance: number }

export function buildFrond(mb: MeshBuilder, r: Rng, f: FrondSpec, st: FrondStyle, id = 0, contact?: GlassContact) {
  const L = f.length;
  const age = f.age;
  const shade = range(r, -0.6, 0.6) + (age - 0.5) * 0.5; // whole-frond tone
  const frondTrans = range(r, 0.8, 1.2) * lerp(1.15, 0.8, age);

  // ---- rachis centreline with a transported frame -------------------------
  const N = 32;
  const P: THREE.Vector3[] = [];
  const T: THREE.Vector3[] = [];
  const U: THREE.Vector3[] = [];
  const d = f.heading.clone().normalize();
  const up = UP.clone().addScaledVector(d, -UP.dot(d));
  if (up.lengthSq() < 1e-4) up.set(0, 0, 1).addScaledVector(d, -d.z);
  up.normalize();
  const droopTotal = st.droop * lerp(0.55, 1.9, age) * range(r, 0.8, 1.2);
  const sideWander = range(r, -0.25, 0.25);
  const twistTotal = range(r, -0.5, 0.5);
  const p = f.root.clone();
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    P.push(p.clone());
    T.push(d.clone());
    // Twist the leaflet plane slowly along the rachis.
    const u = up.clone().applyAxisAngle(d, twistTotal * s);
    U.push(u);
    if (i === N) break;
    // Thin parts bend more: weight grows toward the tip.
    const w = (0.25 + 2.2 * Math.pow(s, 1.3)) / 1.2;
    bendToward(DOWN, (droopTotal * w) / N, d, up);
    d.applyAxisAngle(UP, sideWander / N);
    up.applyAxisAngle(UP, sideWander / N);
    p.addScaledVector(d, L / N);
  }

  // ---- rachis tube --------------------------------------------------------
  const R0 = L * 0.0075;
  const SIDES = 5;
  let prev: number[] = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const rad = R0 * (1 - 0.82 * s);
    const side = new THREE.Vector3().crossVectors(T[i], U[i]).normalize();
    const ring: number[] = [];
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      // Flattened on top (a rachis is D-shaped in section).
      const q = P[i].clone()
        .addScaledVector(side, Math.cos(a) * rad)
        .addScaledVector(U[i], Math.sin(a) * rad * (Math.sin(a) > 0 ? 0.55 : 1));
      mb.w = [id, s, 0, 0];
      mb.d = [L, R0 * 2, 1];
      ring.push(mb.v(q, s, k / SIDES, shade, 0.15, 1, age));
    }
    if (i > 0) for (let k = 0; k < SIDES; k++) mb.quad(prev[k], prev[(k + 1) % SIDES], ring[k], ring[(k + 1) % SIDES]);
    prev = ring;
  }

  // ---- leaflets -----------------------------------------------------------
  const nSide = Math.round(st.leaflets * range(r, 0.85, 1.15));
  const Lmax = L * st.leafletLength * range(r, 0.9, 1.1);
  const fold = THREE.MathUtils.degToRad(st.fold) * lerp(1.25, 0.8, age);
  for (const sgn of [-1, 1]) {
    const phaseS = range(r, 0, 10);
    // Each side of a frond sits a little differently (wind history, growth).
    const sideKeel = range(r, -8, 8);
    const sideHang = range(r, 0.8, 1.25);
    for (let k = 0; k < nSide; k++) {
      // Irregular spacing: slow wobble in density plus per-leaflet jitter, so it never reads as a comb.
      const wob = 0.6 * Math.sin(k * 0.45 + phaseS) + 0.4 * Math.sin(k * 1.7 + phaseS * 2.3);
      const s = 0.07 + 0.92 * ((k + wob * 0.6 + range(r, -0.35, 0.35) + (sgn > 0 ? 0.5 : 0)) / nSide);
      if (s <= 0.02 || s >= 0.995) continue;
      // Missing leaflets on worn fronds.
      if (r() < st.damage * lerp(0.02, 0.12, age)) continue;
      const fi = s * N;
      const i0 = Math.min(N - 1, Math.floor(fi));
      const ft = fi - i0;
      const base = P[i0].clone().lerp(P[i0 + 1], ft);
      const tan = T[i0].clone().lerp(T[i0 + 1], ft).normalize();
      const nrm = U[i0].clone().lerp(U[i0 + 1], ft).normalize();
      const side = new THREE.Vector3().crossVectors(tan, nrm).normalize().multiplyScalar(sgn);

      const len = Lmax * lengthProfile(s) * range(r, 0.88, 1.1);
      const width = len * st.leafletWidth * range(r, 0.85, 1.15) * lerp(1, 0.75, s);
      // Insertion: swept toward the tip, rising out of the frond plane (the frond's keel).
      const axial = THREE.MathUtils.degToRad(lerp(68, 28, s) + range(r, -10, 10));
      const keel = THREE.MathUtils.degToRad(st.keel * lerp(1.2, 0.5, age) + sideKeel + (k % 2 ? 6 : -6) + range(r, -9, 9));
      const dir = tan.clone().multiplyScalar(Math.cos(axial)).addScaledVector(side, Math.sin(axial)).normalize();
      // n starts as the frond's upper side, made perpendicular to the leaflet.
      const n = nrm.clone().addScaledVector(dir, -nrm.dot(dir)).normalize();
      const lift = new THREE.Vector3().crossVectors(dir, n); // axis to tilt dir toward n
      dir.applyAxisAngle(lift, -keel);
      n.applyAxisAngle(lift, -keel);

      // Weight: long leaflets and old fronds hang more. Starts with a little upward arch.
      const hang = st.hang * sideHang * lerp(0.5, 1.7, age) * (len / Lmax) * range(r, 0.6, 1.4);
      const arch = range(r, 0.05, 0.3) * (1 - age * 0.6);
      const twist = THREE.MathUtils.degToRad(st.twist) * range(r, -1, 1);
      const broken = r() < st.damage * lerp(0.03, 0.2, age);
      const uEnd = broken ? range(r, 0.55, 0.85) : 1;
      const tone = shade + range(r, -0.5, 0.5);
      const tr = frondTrans * range(r, 0.85, 1.15);
      const lage = clamp(age + range(r, -0.2, 0.2), 0, 1);
      const lphase = range(r, 0, 100);

      const M = 12;
      const v0 = mb.count;
      const c = base.clone().addScaledVector(dir, R0 * 0.6 * (1 - 0.8 * s));
      const step = (len * uEnd) / M;
      let row: number[] = [];
      for (let j = 0; j <= M; j++) {
        const u = (j / M) * uEnd;
        // Lanceolate half-width: narrow petiolule, widest ~30%, long acuminate tip.
        let hw = width * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.75);
        hw = Math.max(hw, width * 0.04);
        if (u >= 0.999) hw = 0;
        const across = new THREE.Vector3().crossVectors(dir, n).normalize();
        mb.w = [id, s, u, lphase];
        mb.d = [len, width, uEnd];
        // V-fold: both halves rise toward the upper side (induplicate).
        const ex = Math.cos(fold) * hw;
        const ez = Math.sin(fold) * hw;
        const L0 = c.clone().addScaledVector(across, -ex).addScaledVector(n, ez);
        const R1 = c.clone().addScaledVector(across, ex).addScaledVector(n, ez);
        const cur = [
          mb.v(L0, u, -1, tone, tr, 0, lage),
          mb.v(c, u, 0, tone, tr, 0, lage),
          mb.v(c, u, 0, tone, tr, 0, lage),
          mb.v(R1, u, 1, tone, tr, 0, lage),
        ];
        if (j > 0) {
          mb.quad(row[0], row[1], cur[0], cur[1]);
          mb.quad(row[2], row[3], cur[2], cur[3]);
        }
        row = cur;
        if (j === M) break;
        // Advance: arch up near the base, hang toward gravity further out, twist slowly.
        const bend = (hang * 2 * (u + 0.5 / M) - arch * 2 * (1 - u)) / M;
        bendToward(DOWN, bend, dir, n);
        n.applyAxisAngle(dir, twist / M);
        c.addScaledVector(dir, step);
      }

      // Tip contact: some leaflets lean their outer half onto the glass, so only the tip touches.
      // A smooth bend toward the pane that grows along the blade; the tip overshoots a little
      // and the material's soft stop flattens it against the glass, as a real tip presses.
      if (contact) {
        const tipGap = contact.d - contact.n.dot(c);
        if (r() < contact.chance && tipGap > 0 && tipGap < len * 0.9) {
          const push = tipGap + range(r, 2, 6); // pressing on: the soft stop lays the last few cm flat on the glass
          for (let v = v0; v < mb.count; v++) {
            const uu = mb.uv[v * 2] / uEnd;
            const w = Math.pow(THREE.MathUtils.smoothstep(uu, 0.3, 1), 1.6);
            mb.pos[v * 3] += contact.n.x * push * w;
            mb.pos[v * 3 + 1] += contact.n.y * push * w;
            mb.pos[v * 3 + 2] += contact.n.z * push * w;
          }
        }
      }
    }
  }
}

/** Where a frond enters the frame: just outside one edge, pointing inward and partly toward/away from the viewer. */
export function frondRoot(r: Rng, half: number): FrondSpec {
  // Fronds mostly arrive from above and the sides (an overhanging crown), sometimes from below.
  const weights = [0.35, 1.2, 1.2, 1.6]; // bottom, left, right, top
  const tot = weights.reduce((a, b) => a + b, 0);
  let x = r() * tot, e = 0;
  while (x > weights[e]) x -= weights[e++];
  const along = range(r, -0.8, 0.8) * half;
  const out = half * range(r, 1.05, 1.35);
  let root: THREE.Vector3, inward: THREE.Vector3;
  switch (e) {
    case 0: root = new THREE.Vector3(along, -out, 0); inward = new THREE.Vector3(range(r, 0.4, 1.0) * (r() < 0.5 ? -1 : 1), 1, 0); break;
    case 1: root = new THREE.Vector3(-out, along, 0); inward = new THREE.Vector3(1, range(r, 0.2, 0.9), 0); break;
    case 2: root = new THREE.Vector3(out, along, 0); inward = new THREE.Vector3(-1, range(r, 0.2, 0.9), 0); break;
    default: root = new THREE.Vector3(along, out, 0); inward = new THREE.Vector3(range(r, -0.7, 0.7), range(r, -0.1, 0.5), 0); break;
  }
  inward.normalize();
  // Out-of-plane heading: toward or away from the viewer.
  const yaw = range(r, -0.9, 0.9);
  const heading = inward.multiplyScalar(Math.cos(yaw)).add(new THREE.Vector3(0, 0, Math.sin(yaw))).normalize();
  root.z = range(r, -0.25, 0.25) * half;
  return { root, heading, length: 0, age: Math.pow(r(), 0.8) };
}
