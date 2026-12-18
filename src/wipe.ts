// Crude debug eraser: paints a soft mask where the pointer drags.
// Only for judging how rewarding the reveal looks. The real stroke physics is Stage 3.
import * as THREE from 'three/webgpu';

export class DebugWipe {
  canvas = document.createElement('canvas');
  tex: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private last: { x: number; y: number } | null = null;
  enabled = true;
  radius = 0.03; // in frame units

  constructor(private el: HTMLElement, size = 512) {
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.flipY = false; // canvas rows top-down, same as full-screen pass uv
    this.clear();
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      el.setPointerCapture(e.pointerId);
      this.last = null;
      this.stroke(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.enabled || !el.hasPointerCapture(e.pointerId)) return;
      for (const ce of e.getCoalescedEvents?.() ?? [e]) this.stroke(ce);
    });
    const end = () => { this.last = null; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  private stroke(e: PointerEvent) {
    const r = this.el.getBoundingClientRect();
    const S = this.canvas.width;
    const x = ((e.clientX - r.left) / r.width) * S;
    const y = ((e.clientY - r.top) / r.height) * S;
    const rad = this.radius * S;
    const from = this.last ?? { x, y };
    const dist = Math.hypot(x - from.x, y - from.y);
    const steps = Math.max(1, Math.ceil(dist / (rad * 0.25)));
    const c = this.ctx;
    c.globalCompositeOperation = 'lighter';
    for (let i = 1; i <= steps; i++) {
      const px = from.x + ((x - from.x) * i) / steps;
      const py = from.y + ((y - from.y) * i) / steps;
      const g = c.createRadialGradient(px, py, rad * 0.55, px, py, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(px, py, rad, 0, Math.PI * 2);
      c.fill();
    }
    this.last = { x, y };
    this.tex.needsUpdate = true;
  }

  clear() {
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.tex.needsUpdate = true;
  }
}
