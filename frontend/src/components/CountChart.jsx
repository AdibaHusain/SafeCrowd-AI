import { useEffect, useMemo, useRef, useState } from 'react';
import { LEVEL_COLOR, THRESHOLDS } from '../lib/levels.js';

const WINDOW_S = 90;      // seconds of history shown
const AHEAD_S = 30;       // seconds of forecast shown
const M = { l: 44, r: 16, t: 14, b: 26 };

/** Count over time: raw count (thin), smoothed count (thick), threshold lines, and the forecast to critical. */
export default function CountChart({ readings, height = 260 }) {
  const box = useRef(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    if (!box.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const model = useMemo(() => {
    if (!readings.length) return null;
    const last = readings[readings.length - 1];
    const tEnd = last.t / 1000;
    const pts = readings.filter((r) => tEnd - r.t / 1000 <= WINDOW_S);
    const maxY = Math.max(THRESHOLDS.critical * 1.2, ...pts.map((p) => p.count)) * 1.05;
    return { last, tEnd, pts, maxY };
  }, [readings]);

  const iw = w - M.l - M.r, ih = height - M.t - M.b;
  const x = (t) => M.l + ((t - (model ? model.tEnd - WINDOW_S : 0)) / (WINDOW_S + AHEAD_S)) * iw;
  const y = (v) => M.t + ih - (v / (model ? model.maxY : 1)) * ih;

  if (!model) return <div ref={box} className="chart-empty" style={{ height }}>The chart starts when the first reading arrives.</div>;

  const { last, tEnd, pts } = model;
  const line = (key) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t / 1000).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  const area = `${line('smoothed')} L${x(tEnd).toFixed(1)},${y(0)} L${x(pts[0].t / 1000).toFixed(1)},${y(0)} Z`;

  // forecast: straight line along the current trend, stops at the critical line
  let forecast = null;
  if (last.trend != null && last.trend > 0.5) {
    const secs = last.ttc != null && last.ttc > 0 ? Math.min(last.ttc, AHEAD_S) : AHEAD_S;
    const endV = last.smoothed + last.trend * secs;
    forecast = { x1: x(tEnd), y1: y(last.smoothed), x2: x(tEnd + secs), y2: y(Math.min(endV, model.maxY)), hits: last.ttc != null && last.ttc > 0 && last.ttc <= AHEAD_S };
  }

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let best = null, bd = 1e9;
    for (const p of pts) { const d = Math.abs(x(p.t / 1000) - px); if (d < bd) { bd = d; best = p; } }
    setHover(best);
  };

  const ticksX = [0, 30, 60, 90].map((s) => ({ s, px: x(tEnd - s) }));
  const color = LEVEL_COLOR[last.level];

  return (
    <div ref={box} className="chart">
      <svg width={w} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img"
        aria-label="Line chart of the estimated people count over the last 90 seconds with a forecast">
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--accent)' }} stopOpacity="0.38" /><stop offset="1" style={{ stopColor: 'var(--accent)' }} stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect x={x(tEnd)} y={M.t} width={iw * (AHEAD_S / (WINDOW_S + AHEAD_S))} height={ih} className="chart-future" />

        {[['watch', 'Watch'], ['warning', 'Warning'], ['critical', 'Critical']].map(([k, label]) => (
          <g key={k}>
            <line x1={M.l} x2={w - M.r} y1={y(THRESHOLDS[k])} y2={y(THRESHOLDS[k])} stroke={LEVEL_COLOR[k]} strokeOpacity="0.45" strokeDasharray="3 5" />
            <text x={M.l - 8} y={y(THRESHOLDS[k]) + 4} textAnchor="end" className="axis" fill={LEVEL_COLOR[k]}>{THRESHOLDS[k]}</text>
            <text x={w - M.r - 4} y={y(THRESHOLDS[k]) - 6} textAnchor="end" className="axis" fill={LEVEL_COLOR[k]}>{label}</text>
          </g>
        ))}
        <text x={M.l - 8} y={y(0) + 4} textAnchor="end" className="axis">0</text>
        {ticksX.map((t) => (
          <text key={t.s} x={t.px} y={height - 6} textAnchor="middle" className="axis">{t.s === 0 ? 'now' : `-${t.s} s`}</text>
        ))}
        <text x={x(tEnd) + 8} y={M.t + 12} className="axis">forecast</text>

        <path d={area} fill="url(#areaFill)" />
        <path d={line('count')} className="line-raw" />
        <path d={line('smoothed')} className="line-smooth" />

        {forecast && (
          <g>
            <line x1={forecast.x1} y1={forecast.y1} x2={forecast.x2} y2={forecast.y2} stroke={color} strokeWidth="2" strokeDasharray="6 5" strokeLinecap="round" />
            {forecast.hits && <circle cx={forecast.x2} cy={forecast.y2} r="5" fill="#06101f" stroke={LEVEL_COLOR.critical} strokeWidth="2" />}
          </g>
        )}
        <circle cx={x(tEnd)} cy={y(last.smoothed)} r="5" fill={color} stroke="#06101f" strokeWidth="2" />

        {hover && (
          <g pointerEvents="none">
            <line x1={x(hover.t / 1000)} x2={x(hover.t / 1000)} y1={M.t} y2={y(0)} className="crosshair" />
            <circle cx={x(hover.t / 1000)} cy={y(hover.smoothed)} r="4.5" fill="var(--accent)" stroke="#06101f" strokeWidth="2" />
          </g>
        )}
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: Math.min(w - 170, Math.max(8, x(hover.t / 1000) + 12)), top: 10 }}>
          <b>{Math.round(hover.t / 1000 - tEnd)} s</b>
          <span>Count <em>{Math.round(hover.count)}</em></span>
          <span>Smoothed <em>{Math.round(hover.smoothed)}</em></span>
          <span>Level <em style={{ color: LEVEL_COLOR[hover.level] }}>{hover.level}</em></span>
        </div>
      )}
      <div className="legend">
        <span><i className="sw raw" />Count per frame</span>
        <span><i className="sw smooth" />Smoothed</span>
        <span><i className="sw fc" />Forecast</span>
      </div>
    </div>
  );
}
