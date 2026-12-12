// Browser copy of the ML service risk engine (ml-service/app/risk_engine.py).
// Used only by the demo mode, so the demo shows the same behaviour: EMA smoothing, trend, early warning, hysteresis.
import { LEVELS, THRESHOLDS, ZONE_FACTOR, levelFor, levelIndex } from './levels.js';

const CFG = { tau: 3, window: 10, minPoints: 4, minSlope: 0.5, earlyS: 30, hysteresis: 0.1 };

export class RiskEngineJS {
  constructor() { this.reset(); }
  reset() { this.ema = null; this.last = null; this.level = 'normal'; this.hist = []; }

  update(count, now) {                                  // now in seconds
    if (this.ema === null) this.ema = count;
    else {
      const dt = Math.max(now - this.last, 1e-3);
      this.ema += (1 - Math.exp(-dt / CFG.tau)) * (count - this.ema);
    }
    this.last = now;
    const sm = this.ema;
    this.hist.push([now, sm]);
    while (this.hist.length && now - this.hist[0][0] > CFG.window) this.hist.shift();
    const slope = this.#slope();

    let ttc = null;
    if (sm >= THRESHOLDS.critical) ttc = 0;
    else if (slope !== null && slope >= CFG.minSlope) ttc = (THRESHOLDS.critical - sm) / slope;

    let level = this.#hyst(this.level, sm);
    const early = ttc !== null && ttc > 0 && ttc <= CFG.earlyS;
    if (early && levelIndex(level) < levelIndex('warning')) level = 'warning';
    this.level = level;

    const countRisk = Math.min(1, sm / THRESHOLDS.critical);
    const soon = ttc === null ? 0 : ttc === 0 ? 1 : 0.9 * Math.max(0, 1 - ttc / CFG.earlyS);
    return {
      smoothed: sm, trend: slope, ttc: ttc === null ? null : Math.round(ttc * 10) / 10,
      early, level, risk: Math.round(Math.max(countRisk, soon) * 1000) / 1000,
    };
  }

  #slope() {
    const h = this.hist;
    if (h.length < CFG.minPoints) return null;
    const t0 = h[0][0];
    const n = h.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const [t, y] of h) { const x = t - t0; sx += x; sy += y; sxx += x * x; sxy += x * y; }
    const d = n * sxx - sx * sx;
    return Math.abs(d) < 1e-9 ? null : (n * sxy - sx * sy) / d;
  }

  #hyst(current, sm) {
    const raw = levelFor(sm);
    if (levelIndex(raw) >= levelIndex(current)) return raw;
    let level = current;
    while (level !== 'normal' && sm < THRESHOLDS[level] * (1 - CFG.hysteresis)) level = LEVELS[levelIndex(level) - 1];
    return level;
  }
}

export function zoneStatsFromGrid(grid, total, rows = 3, cols = 3) {
  const sum = grid.flat().reduce((a, b) => a + b, 0);
  const counts = grid.map((r) => r.map((v) => (sum > 0 ? (v / sum) * total : 0)));
  const levels = counts.map((r) => r.map((v) => levelFor(v, ZONE_FACTOR)));
  let best = { row: 0, col: 0, count: -1 };
  counts.forEach((r, i) => r.forEach((v, j) => { if (v > best.count) best = { row: i, col: j, count: v }; }));
  return {
    rows, cols,
    counts: counts.map((r) => r.map((v) => Math.round(v * 10) / 10)),
    levels,
    hotspot: { ...best, count: Math.round(best.count * 10) / 10, share: total > 0 ? Math.round((best.count / total) * 1000) / 1000 : 0 },
  };
}
