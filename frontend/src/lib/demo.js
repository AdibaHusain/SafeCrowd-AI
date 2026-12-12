// Demo mode: a simulated crowd at "Gate B" that builds up, peaks and disperses (150 s loop).
// It needs no backend. Counts come from the people actually drawn, so heat, boxes and zones always agree.
import { zoneStatsFromGrid } from './engine.js';

export const SCENE_W = 960;
export const SCENE_H = 540;
export const HOTSPOT = { x: 0.3, y: 0.62 };
const CYCLE = 150;

// target head-count over one cycle (seconds -> people)
export function targetAt(t) {
  const c = t % CYCLE;
  if (c < 18) return 55 + c * 1.2;                                   // calm
  if (c < 78) { const k = (c - 18) / 60; return 76 + 360 * k * k * (3 - 2 * k) * 0.9 + 60 * k; }  // building
  if (c < 98) return 440 + Math.sin(c) * 8;                          // peak
  if (c < 135) { const k = (c - 98) / 37; return 440 - 360 * (1 - Math.pow(1 - k, 2)); }          // dispersal
  return 80 - (c - 135) * 1.0;                                       // calm again
}

const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

export class DemoScene {
  constructor() { this.people = []; this.t = 0; }

  #spawn() {
    const near = Math.random() < 0.84;
    const hx = near ? HOTSPOT.x + gauss() * 0.085 : rnd(0.05, 0.95);
    const hy = near ? HOTSPOT.y + gauss() * 0.11 : rnd(0.42, 0.95);
    const fromEdge = Math.random() < 0.5;
    return {
      x: fromEdge ? (Math.random() < 0.5 ? -0.02 : 1.02) : hx + gauss() * 0.05,
      y: fromEdge ? rnd(0.45, 0.95) : hy + gauss() * 0.05,
      hx: Math.min(0.97, Math.max(0.03, hx)), hy: Math.min(0.96, Math.max(0.44, hy)),
      ph: Math.random() * 6.28, tone: Math.floor(Math.random() * 4),
    };
  }

  step(dt, simT) {
    this.t = simT;
    const target = Math.round(targetAt(simT));
    while (this.people.length < target) this.people.push(this.#spawn());
    // leavers walk away: remove a few per step instead of all at once
    let remove = Math.min(this.people.length - target, Math.max(1, Math.ceil(dt * 14)));
    while (remove-- > 0 && this.people.length > target) {
      const i = Math.floor(Math.random() * this.people.length);
      this.people.splice(i, 1);
    }
    for (const p of this.people) {
      p.ph += dt * 1.3;
      const dx = p.hx - p.x, dy = p.hy - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(0.06, d * 0.5) * dt;
      p.x += (dx / d) * sp + Math.cos(p.ph) * 0.0016 * dt * 6;
      p.y += (dy / d) * sp + Math.sin(p.ph * 0.8) * 0.0012 * dt * 6;
    }
  }

  // what the "ML service" would report for this moment
  snapshot() {
    const n = this.people.length;
    const noisy = Math.max(0, Math.round(n * (1 + gauss() * 0.04)));
    const grid = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const p of this.people) {
      const c = Math.min(2, Math.max(0, Math.floor(p.x * 3)));
      const r = Math.min(2, Math.max(0, Math.floor(p.y * 3)));
      grid[r][c] += 1;
    }
    const sparse = noisy < 100;
    return {
      count: noisy,
      model: sparse ? 'yolo' : 'p2pnet',
      ms: sparse ? 38 + Math.random() * 14 : 150 + Math.random() * 60,
      boxes: sparse ? this.people.map((p) => this.box(p)) : [],
      zones: zoneStatsFromGrid(grid, noisy),
    };
  }

  box(p) {
    const px = p.x * SCENE_W, py = p.y * SCENE_H;
    const H = 20 + 62 * p.y, W = H * 0.4;
    return { x1: px - W / 2, y1: py - H, x2: px + W / 2, y2: py, confidence: 0.82 + (p.tone % 4) * 0.04 };
  }

  draw(ctx, overlay = {}) {
    const W = SCENE_W, H = SCENE_H;
    // ground
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1424'); g.addColorStop(0.38, '#101c30'); g.addColorStop(1, '#16243a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // skyline
    ctx.fillStyle = '#0b1526';
    for (let i = 0; i < 14; i++) { const bw = 50 + ((i * 37) % 40), bh = 60 + ((i * 53) % 90); ctx.fillRect(i * 72 - 10, 0.36 * H - bh, bw, bh); }
    ctx.fillStyle = 'rgba(255,214,140,.28)';
    for (let i = 0; i < 60; i++) ctx.fillRect(((i * 97) % W), 0.36 * H - 20 - ((i * 41) % 110), 3, 4);
    // plaza perspective lines
    ctx.strokeStyle = 'rgba(120,150,200,.10)'; ctx.lineWidth = 1;
    for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 22, 0.4 * H); ctx.lineTo(W / 2 + i * 150, H); ctx.stroke(); }
    for (let k = 0; k < 8; k++) { const y = 0.4 * H + Math.pow(k / 7, 1.7) * 0.6 * H; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // Gate B: warm light pool
    const hx = HOTSPOT.x * W, hy = HOTSPOT.y * H;
    const pool = ctx.createRadialGradient(hx, hy, 10, hx, hy, 260);
    pool.addColorStop(0, 'rgba(255,196,120,.20)'); pool.addColorStop(1, 'rgba(255,196,120,0)');
    ctx.fillStyle = pool; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,220,170,.8)'; ctx.fillRect(hx - 54, 0.36 * H - 34, 108, 34);
    ctx.fillStyle = '#0b1526'; ctx.fillRect(hx - 40, 0.36 * H - 28, 80, 28);
    // people, back to front
    const ps = [...this.people].sort((a, b) => a.y - b.y);
    const tones = ['#cfd8ea', '#b8c6e0', '#e0cdb8', '#a9b9d6'];
    const bodies = ['#3b4f78', '#5a4a6e', '#2f5c63', '#6a5a46'];
    for (const p of ps) {
      const px = p.x * W, py = p.y * H;
      const h = 20 + 62 * p.y, bob = Math.sin(p.ph * 2.2) * h * 0.02;
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(px, py, h * 0.22, h * 0.06, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = bodies[p.tone]; ctx.beginPath(); ctx.roundRect(px - h * 0.13, py - h * 0.78 + bob, h * 0.26, h * 0.5, h * 0.07); ctx.fill();
      ctx.fillRect(px - h * 0.09, py - h * 0.3 + bob, h * 0.07, h * 0.3); ctx.fillRect(px + h * 0.02, py - h * 0.3 - bob, h * 0.07, h * 0.3);
      ctx.fillStyle = tones[p.tone]; ctx.beginPath(); ctx.arc(px, py - h * 0.88 + bob, h * 0.085, 0, 6.3); ctx.fill();
    }
    // detector boxes follow the people every frame (only while the sparse-scene model is active)
    if (overlay.boxes && this.people.length < 100) {
      ctx.lineWidth = 1.6; ctx.strokeStyle = overlay.color || '#6ee7a6';
      for (const p of ps) { const b = this.box(p); ctx.strokeRect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1); }
    }
    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  drawHeat(ctx) {
    const W = SCENE_W, H = SCENE_H;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const k = Math.min(1, 110 / Math.max(1, this.people.length));   // keep dense crowds from burning out to white
    for (const p of this.people) {
      const px = p.x * W, py = p.y * H - (20 + 62 * p.y) * 0.5, r = 26 + 40 * p.y;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(255,80,30,${0.06 * k})`); g.addColorStop(0.5, `rgba(255,170,40,${0.028 * k})`); g.addColorStop(1, 'rgba(40,120,255,0)');
      ctx.fillStyle = g; ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}
