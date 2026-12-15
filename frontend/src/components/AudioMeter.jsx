import { useMemo } from 'react';

const BANDS = [[0.25, '#6ee7a6', 'Quiet'], [0.5, '#ffd166', 'Raised'], [0.7, '#ff9a4d', 'Loud'], [1.01, '#ff5c73', 'Possible scream or blast']];
const band = (v) => BANDS.find((b) => v < b[0]);

/** Sound risk (0 to 1) from the audio branch. A clip is scored every few seconds, so the last value is held for 12 s. */
export default function AudioMeter({ readings, audio, simulated }) {
  const scored = useMemo(() => readings.filter((r) => r.audio != null), [readings]);
  const last = scored[scored.length - 1];
  const latestT = readings.length ? readings[readings.length - 1].t : 0;
  const fresh = last && latestT - last.t < 12000;
  const v = fresh ? last.audio : null;
  const [, color, label] = v != null ? band(v) : [0, '#9fc0cc', ''];

  const spark = scored.slice(-40);
  const pts = spark.map((r, i) => `${(i / Math.max(1, spark.length - 1)) * 200},${34 - Math.min(1, r.audio) * 32}`).join(' ');

  let note = '';
  if (!audio.on) note = 'Audio is off. Choose a sound source before you press Start.';
  else if (v == null && audio.sent >= 2 && audio.scored === 0) note = 'The ML service did not score the sound. Check its log for an audio error.';
  else if (v == null) note = 'Waiting for the first sound score.';

  return (
    <div className="ameter">
      <div className="ameter-top">
        <b style={{ color }}>{v != null ? `${Math.round(v * 100)}%` : '–'}</b>
        <span>{label}{simulated ? ' (simulated)' : ''}</span>
      </div>
      <div className="ameter-bar" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={v ?? 0} aria-label="Sound risk">
        <i style={{ width: `${(v ?? 0) * 100}%`, background: color }} />
        {[0.25, 0.5, 0.7].map((m) => <u key={m} style={{ left: `${m * 100}%` }} />)}
      </div>
      {pts && <svg className="ameter-spark" viewBox="0 0 200 36" preserveAspectRatio="none"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>}
      {note && <p className="muted small">{note}</p>}
    </div>
  );
}
