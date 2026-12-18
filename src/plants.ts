// Plants as 2D skeletons of springy bones with leaves attached.
// Wind applies torque to each bone; bones are damped springs, so gusts bend
// branches and release lets them swing back past rest (the "gust release").
import { Cell, aspect } from './atlas';
import type { Species } from './params';
import { type Rng, range, noise1 } from './util';

export interface Bone {
  parent: number; attach: number; rest: number; len: number; width: number;
  k: number; zeta: number; resp: number; phase: number;
  theta: number; omega: number; // dynamic state (radians)
  x: number; y: number; a: number; // world transform of the bone base
}
export interface Leaf {
  bone: number; attach: number; rest: number; size: number; cell: Cell; flip: number;
  phase: number; flutter: number; shade: number; trans: number;
}
export interface Plant { bones: Bone[]; leaves: Leaf[]; rootX: number; rootY: number; rootA: number }

export interface WindSample { force: number; turb: number; flutter: number; time: number }

const dirX = (a: number) => -Math.sin(a);
const dirY = (a: number) => Math.cos(a);

class Builder {
  bones: Bone[] = [];
  leaves: Leaf[] = [];
  constructor(public r: Rng) {}
  bone(parent: number, attach: number, rest: number, len: number, width: number, opts: Partial<Bone> = {}) {
    const stiffBase = 9 + 160 / (1 + len * 0.15); // short twigs are stiffer, quicker
    this.bones.push({
      parent, attach, rest, len, width,
      k: stiffBase * range(this.r, 0.8, 1.25), zeta: range(this.r, 0.12, 0.22), resp: 1, phase: this.r() * 100,
      theta: 0, omega: 0, x: 0, y: 0, a: 0, ...opts,
    });
    return this.bones.length - 1;
  }
  /** A chain of n bones bending progressively by `curve` radians in total. */
  chain(parent: number, attach: number, rest: number, n: number, len: number, w0: number, w1: number, curve: number, resp = 1) {
    const ids: number[] = [];
    let p = parent, at = attach;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1);
      const rr = (i === 0 ? rest : 0) + curve / n + range(this.r, -0.04, 0.04);
      p = this.bone(p, at, rr, len / n, w0 + (w1 - w0) * t, { resp: resp * (0.6 + 0.8 * t) });
      at = 1;
      ids.push(p);
    }
    return ids;
  }
  leaf(bone: number, attach: number, rest: number, size: number, cell: Cell, opts: Partial<Leaf> = {}) {
    this.leaves.push({
      bone, attach, rest, size, cell, flip: this.r() < 0.5 ? -1 : 1,
      phase: this.r() * 100, flutter: 1, shade: range(this.r, -1, 1), trans: range(this.r, 0.7, 1.2), ...opts,
    });
  }
}

/** Choose a root just outside one edge of a square of half-size h, pointing inward. */
function edgeRoot(r: Rng, h: number, weights: [number, number, number, number]) {
  // bottom, left, right, top
  const tot = weights.reduce((a, b) => a + b, 0);
  let x = r() * tot, e = 0;
  while (x > weights[e]) x -= weights[e++];
  const along = range(r, -0.85, 0.85) * h;
  const out = h * 1.06;
  switch (e) {
    case 0: return { x: along, y: -out, a: range(r, -0.5, 0.5) };
    case 1: return { x: -out, y: along, a: -Math.PI / 2 + range(r, -0.6, 0.6) };
    case 2: return { x: out, y: along, a: Math.PI / 2 + range(r, -0.6, 0.6) };
    default: return { x: along, y: out, a: Math.PI + range(r, -0.7, 0.7) };
  }
}

export function makePlant(species: Species, r: Rng, half: number, scale: number): Plant {
  const b = new Builder(r);
  const S = scale;
  let root = edgeRoot(r, half, [1, 1, 1, 1]);
  const side = () => (r() < 0.5 ? -1 : 1);

  switch (species) {
    case 'monstera': {
      root = edgeRoot(r, half, [3, 1, 1, 0.3]);
      const n = 1 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const s = side();
        const ids = b.chain(-1, 0, range(r, -0.35, 0.35) + i * 0.4 * s, 4, range(r, 30, 55) * S, 1.1 * S, 0.8 * S, s * range(r, 0.3, 0.9), 0.8);
        b.leaf(ids[ids.length - 1], 1, s * range(r, 1.2, 2.2), range(r, 26, 42) * S, r() < 0.5 ? Cell.MonsteraA : Cell.MonsteraB, { flutter: 0.35, trans: 0.8 });
      }
      break;
    }
    case 'palm': {
      root = edgeRoot(r, half, [0.6, 1.4, 1.4, 1]);
      const s = side();
      const n = 11;
      const ids = b.chain(-1, 0, range(r, -0.25, 0.25), n, range(r, 95, 140) * S, 1.6 * S, 0.4 * S, s * range(r, 0.5, 1.2), 1);
      ids.forEach((id, i) => {
        const t = i / n;
        for (let k = 0; k < 3; k++) {
          for (const sd of [-1, 1]) {
            const len = (38 - 22 * t) * S * range(r, 0.85, 1.1);
            b.leaf(id, k / 3, sd * range(r, 0.45, 0.85) - s * 0.25, len, r() < 0.6 ? Cell.PalmLeafletCurved : Cell.PalmLeaflet, { flutter: 1.4, trans: 1.1 });
          }
        }
      });
      break;
    }
  }
  return { bones: b.bones, leaves: b.leaves, rootX: root.x, rootY: root.y, rootA: root.a };
}

/** Advance bone springs and compute world transforms. */
export function stepPlant(p: Plant, dt: number, wind: WindSample, stiffness: number, damping: number) {
  const { bones } = p;
  for (let i = 0; i < bones.length; i++) {
    const bn = bones[i];
    let px: number, py: number, pa: number;
    if (bn.parent < 0) {
      px = p.rootX; py = p.rootY; pa = p.rootA;
    } else {
      const pb = bones[bn.parent];
      px = pb.x + dirX(pb.a) * pb.len * bn.attach;
      py = pb.y + dirY(pb.a) * pb.len * bn.attach;
      pa = pb.a;
    }
    const restA = pa + bn.rest;
    // Horizontal wind force gives torque proportional to the bone's vertical extent.
    const local = wind.force + wind.turb * noise1(wind.time * 1.3 + bn.phase, 3) * 0.6;
    const target = -bn.resp * local * dirY(restA) * 0.35;
    const k = bn.k * stiffness;
    const c = 2 * bn.zeta * damping * Math.sqrt(k);
    bn.omega += (k * (target - bn.theta) - c * bn.omega) * dt;
    bn.theta += bn.omega * dt;
    bn.x = px; bn.y = py; bn.a = restA + bn.theta;
  }
}

/** Instance layout: per quad, 2D affine (x, y, angle, sx, sy) + atlas cell + shade/translucency. */
export interface InstanceSink {
  push(x: number, y: number, a: number, sx: number, sy: number, cell: Cell, shade: number, trans: number, isStem: number): void;
}

export function emitPlant(p: Plant, wind: WindSample, flutterAmt: number, sink: InstanceSink) {
  for (const bn of p.bones) {
    if (bn.width < 0.05) continue;
    sink.push(bn.x, bn.y, bn.a, bn.width, bn.len * 1.04, Cell.Stem, 0, 0.3, 1);
  }
  const gust = Math.min(1.5, Math.abs(wind.force) + 0.15);
  for (const lf of p.leaves) {
    const bn = p.bones[lf.bone];
    const x = bn.x + dirX(bn.a) * bn.len * lf.attach;
    const y = bn.y + dirY(bn.a) * bn.len * lf.attach;
    const n = noise1(wind.time * (2.2 + lf.flutter) + lf.phase, 7);
    const a = bn.a + lf.rest + n * 0.22 * lf.flutter * flutterAmt * gust;
    // Leaves turning edge-on in gusts narrow their silhouette.
    const twist = 1 - 0.45 * flutterAmt * gust * Math.max(0, noise1(wind.time * 1.7 + lf.phase * 1.3, 11)) * Math.min(1, lf.flutter);
    const asp = aspect[lf.cell] ?? 0.5;
    sink.push(x, y, a, lf.size * asp * twist * lf.flip, lf.size, lf.cell, lf.shade, lf.trans, 0);
  }
}
