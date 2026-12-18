// Procedural leaf silhouettes painted into one texture atlas.
// Alpha = coverage. RGB = relative thickness for backlit translucency
// (1 = thin blade that glows, darker = veins and midribs that block light).
import * as THREE from 'three/webgpu';
import { rng, type Rng, range } from './util';

export enum Cell {
  MonsteraA, MonsteraB, PalmLeaflet, PalmLeafletCurved, Stem,
}
const GRID = 4;
const CELL = 512;

export interface Rect { u: number; v: number; w: number; h: number }

export function cellRect(c: Cell): Rect {
  const col = c % GRID, row = Math.floor(c / GRID);
  // flipY is off, so v=0 is the canvas top. Shaders map the leaf base (uv.y=0) to the cell bottom.
  return { u: col / GRID, v: row / GRID, w: 1 / GRID, h: 1 / GRID };
}

/** Aspect (width / height) each leaf is drawn at, so quads can be sized to match. */
export const aspect: Record<number, number> = {
  [Cell.MonsteraA]: 0.92, [Cell.MonsteraB]: 0.92,
  [Cell.PalmLeaflet]: 0.075, [Cell.PalmLeafletCurved]: 0.16, [Cell.Stem]: 1,
};

type Ctx = CanvasRenderingContext2D;

export function buildAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID * CELL;
  const ctx = canvas.getContext('2d')!;
  const r = rng(4242);

  const draw = (c: Cell, fn: (ctx: Ctx, H: number, r: Rng) => void) => {
    const col = c % GRID, row = Math.floor(c / GRID);
    ctx.save();
    ctx.beginPath();
    ctx.rect(col * CELL, row * CELL, CELL, CELL);
    ctx.clip();
    // Origin at the bottom centre of the cell, y pointing up.
    ctx.translate(col * CELL + CELL / 2, (row + 1) * CELL - 6);
    ctx.scale(1, -1);
    fn(ctx, CELL - 14, r);
    ctx.restore();
  };

  draw(Cell.MonsteraA, (c, H, r) => monstera(c, H, r, 9));
  draw(Cell.MonsteraB, (c, H, r) => monstera(c, H, r, 7));
  draw(Cell.PalmLeaflet, (c, H) => lanceolate(c, H, 0.075, 0, 0.02));
  draw(Cell.PalmLeafletCurved, (c, H) => lanceolate(c, H, 0.075, 0.5, 0.02));
  draw(Cell.Stem, (c, H) => {
    c.fillStyle = 'rgb(90,90,90)';
    c.beginPath();
    c.roundRect(-H * 0.48, 0, H * 0.96, H, H * 0.3);
    c.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---- shapes -------------------------------------------------------------

function blade(c: Ctx, H: number, halfW: (t: number) => number, curve = 0, steps = 80) {
  // Outline symmetric about a (possibly curved) midrib running from base (t=0) to tip (t=1).
  const mid = (t: number) => curve * H * 0.25 * Math.sin(t * Math.PI * 0.9) * t;
  c.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    c.lineTo(mid(t) + halfW(t), t * H);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    c.lineTo(mid(t) - halfW(t), t * H);
  }
  c.closePath();
  return mid;
}

function veins(c: Ctx, H: number, mid: (t: number) => number, halfW: (t: number) => number,
  n: number, angle: number, shade: number, width: number) {
  c.save();
  c.globalCompositeOperation = 'source-atop';
  c.strokeStyle = `rgb(${shade},${shade},${shade})`;
  c.lineCap = 'round';
  // Midrib
  c.lineWidth = width * 2.2;
  c.beginPath();
  for (let i = 0; i <= 40; i++) c.lineTo(mid(i / 40), (i / 40) * H);
  c.stroke();
  c.lineWidth = width;
  for (let k = 1; k <= n; k++) {
    const t = k / (n + 1);
    for (const s of [-1, 1]) {
      const w = halfW(t);
      c.beginPath();
      c.moveTo(mid(t), t * H);
      c.quadraticCurveTo(mid(t) + s * w * 0.5, t * H + w * angle * 0.6, mid(t) + s * w * 1.05, t * H + w * angle);
      c.stroke();
    }
  }
  c.restore();
}

function lanceolate(c: Ctx, H: number, wRatio: number, curve: number, petiole: number) {
  const halfW = (t: number) => {
    if (t < petiole) return H * 0.006;
    const u = (t - petiole) / (1 - petiole);
    return H * wRatio * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.9) + H * 0.004;
  };
  c.fillStyle = 'rgb(235,235,235)';
  const mid = blade(c, H, halfW, curve);
  c.fill();
  veins(c, H, mid, halfW, 0, 0, 150, H * 0.004);
}

function monstera(c: Ctx, H: number, r: Rng, slits: number) {
  const top = 0.97;
  const halfW = (t: number) => {
    if (t < 0.04) return H * 0.015;
    const u = (t - 0.04) / (top - 0.04);
    // Broad heart shape with base lobes.
    return H * 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.12 + 0.1)), 0.65) + H * 0.005;
  };
  c.fillStyle = 'rgb(220,220,220)';
  const mid = blade(c, H * top, (t) => halfW(t), 0.05);
  c.fill();

  // Pinnatifid slits from the margin toward the midrib, following lateral veins.
  c.save();
  c.globalCompositeOperation = 'destination-out';
  for (const s of [-1, 1]) {
    for (let k = 0; k < slits; k++) {
      const t = 0.16 + (k / slits) * 0.78 + range(r, -0.015, 0.015);
      const w = halfW(t);
      const y = t * H * top;
      const depth = range(r, 0.45, 0.78);
      const rise = w * range(r, 0.35, 0.6);
      const gap = H * range(r, 0.008, 0.016);
      c.beginPath();
      c.moveTo(mid(t) + s * w * 1.1, y + rise + gap * 2);
      c.quadraticCurveTo(mid(t) + s * w * 0.7, y + rise * 0.55, mid(t) + s * w * (1 - depth), y + gap * 0.3);
      c.lineTo(mid(t) + s * w * (1 - depth), y - gap * 0.3);
      c.quadraticCurveTo(mid(t) + s * w * 0.7, y + rise * 0.55 - gap * 1.4, mid(t) + s * w * 1.1, y + rise - gap * 2);
      c.closePath();
      c.fill();
      // Fenestration holes between slits, near the midrib.
      if (r() < 0.8 && t > 0.2 && t < 0.85) {
        const ht = t + 0.5 / slits;
        const hw = halfW(ht);
        c.beginPath();
        c.ellipse(mid(ht) + s * hw * range(r, 0.22, 0.34), ht * H * top + hw * 0.12,
          hw * range(r, 0.06, 0.1), hw * range(r, 0.025, 0.045), s * 0.45, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  c.restore();
  veins(c, H * top, mid, halfW, slits, 0.55, 160, H * 0.006);
}
