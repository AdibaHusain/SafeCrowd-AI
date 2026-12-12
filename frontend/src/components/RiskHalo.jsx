import { LEVEL_COLOR, LEVEL_TEXT } from '../lib/levels.js';

const TICKS = 80;
const START = 135;   // degrees, arc runs 270 degrees clockwise from the lower left

function tickColor(f) {
  if (f < 0.286) return LEVEL_COLOR.normal;
  if (f < 0.571) return LEVEL_COLOR.watch;
  if (f < 0.857) return LEVEL_COLOR.warning;
  return LEVEL_COLOR.critical;
}

/** The signature element: a ring of ticks that fills with the risk score, count in the middle. */
export default function RiskHalo({ reading, running }) {
  const risk = reading ? reading.risk : 0;
  const level = reading ? reading.level : 'normal';
  const lit = Math.round(risk * TICKS);
  const cx = 160, cy = 160, r1 = 124, r2 = 146;

  const ticks = [];
  for (let i = 0; i < TICKS; i++) {
    const a = ((START + (i / (TICKS - 1)) * 270) * Math.PI) / 180;
    const on = i < lit;
    const edge = on && i === lit - 1;
    ticks.push(
      <line key={i} x1={cx + r1 * Math.cos(a)} y1={cy + r1 * Math.sin(a)} x2={cx + r2 * Math.cos(a)} y2={cy + r2 * Math.sin(a)}
        className={`tick${on ? ' on' : ''}${edge ? ' edge' : ''}`}
        style={on ? { stroke: tickColor(i / (TICKS - 1)), color: tickColor(i / (TICKS - 1)) } : undefined} />,
    );
  }
  const ttc = reading && reading.ttc;
  const note = !reading ? 'Waiting for the first reading'
    : level === 'critical' ? 'Critical crowd level reached'
      : reading.early && ttc != null ? `Critical in about ${Math.round(ttc)} s`
        : reading.trend != null && reading.trend > 0.5 ? `Growing by ${reading.trend.toFixed(1)} people per second`
          : reading.trend != null && reading.trend < -0.5 ? `Falling by ${Math.abs(reading.trend).toFixed(1)} people per second` : 'Crowd is steady';

  return (
    <div className="halo" role="img" aria-label={reading ? `${Math.round(reading.count)} people, risk ${Math.round(risk * 100)} percent, ${LEVEL_TEXT[level]}` : 'No data yet'}>
      <div className="halo-ring">
        <svg viewBox="0 0 320 320" className="halo-svg">
          <defs>
            <radialGradient id="discFill" cx="50%" cy="38%" r="70%">
              <stop offset="0" stopColor="#12325a" stopOpacity="0.9" /><stop offset="1" stopColor="#04101f" stopOpacity="0.95" />
            </radialGradient>
          </defs>
          <circle cx={cx} cy={cy} r="158" className={`orbit${running ? ' spin' : ''}`} />
          <circle cx={cx} cy={cy} r="108" className="halo-disc" />
          <text x="62" y="288" className="halo-scale" textAnchor="middle">0</text>
          <text x="258" y="288" className="halo-scale" textAnchor="middle">100%</text>
          {ticks}
        </svg>
        <div className="halo-center">
          <span className="halo-count">{reading ? Math.round(reading.count) : '–'}</span>
          <span className="halo-unit">people in view</span>
          <span className="halo-risk" style={{ color: LEVEL_COLOR[level] }}>{reading ? `Risk ${Math.round(risk * 100)}%` : running ? 'Starting' : 'Stopped'}</span>
        </div>
      </div>
      <p className={`halo-note${reading && reading.early ? ' alert' : ''}`}>{note}</p>
    </div>
  );
}
