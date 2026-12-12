import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { request } from '../lib/api.js';
import Topbar from '../components/Topbar.jsx';
import { LEVEL_COLOR, LEVEL_TEXT } from '../lib/levels.js';

function Stat({ label, value, hint }) {
  return <div className="stat"><span className="muted small">{label}</span><b>{value}</b>{hint && <span className="small muted">{hint}</span>}</div>;
}

export default function Analytics() {
  const { mode, token, alerts } = useApp();
  const [summary, setSummary] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (mode !== 'live') {
      const by = { watch: 0, warning: 0, critical: 0 };
      alerts.forEach((a) => { by[a.alert_level] += 1; });
      const peak = alerts.reduce((m, a) => Math.max(m, a.estimated_count), 0);
      setSummary({ peak_count: peak, average_count: alerts.length ? alerts.reduce((s, a) => s + a.estimated_count, 0) / alerts.length : 0, alerts_by_level: by, readings: alerts.length });
      setSessions([]);
      return undefined;
    }
    let dead = false;
    Promise.all([request('/analytics/summary', { token }), request('/sessions?limit=20', { token })])
      .then(([s, l]) => { if (!dead) { setSummary(s); setSessions(l.sessions); setError(''); } })
      .catch((e) => !dead && setError(e.message));
    return () => { dead = true; };
  }, [mode, token, alerts]);

  const by = summary ? summary.alerts_by_level : { watch: 0, warning: 0, critical: 0 };
  const maxBy = Math.max(1, ...Object.values(by));

  return (
    <>
      <Topbar title="Analytics" subtitle={mode === 'demo' ? 'Demo mode: numbers come from the alerts raised in this browser session.' : 'Totals across every session stored in the database.'} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="stats">
        <Stat label="Peak crowd" value={summary ? Math.round(summary.peak_count) : '–'} hint="people in one frame" />
        <Stat label="Average crowd" value={summary ? Math.round(summary.average_count) : '–'} hint="people per reading" />
        <Stat label="Readings stored" value={summary ? summary.readings.toLocaleString() : '–'} />
        <Stat label="Alerts raised" value={summary ? Object.values(by).reduce((a, b) => a + b, 0) : '–'} />
      </div>

      <div className="grid-2">
        <section className="panel">
          <h2>Alerts by level</h2>
          <ul className="bars">
            {['watch', 'warning', 'critical'].map((l) => (
              <li key={l}>
                <span className="bar-label">{LEVEL_TEXT[l]}</span>
                <span className="bar-track"><i style={{ width: `${(by[l] / maxBy) * 100}%`, background: LEVEL_COLOR[l] }} /></span>
                <b className="num">{by[l]}</b>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel">
          <h2>Recent sessions</h2>
          {sessions.length === 0 ? <p className="muted small empty">{mode === 'demo' ? 'Sessions are stored by the backend, so they appear in live mode.' : 'No sessions yet. Start one on the Live monitor.'}</p> : (
            <table className="table">
              <thead><tr><th>Name</th><th>Source</th><th>Started</th><th>Status</th></tr></thead>
              <tbody>{sessions.map((s) => (
                <tr key={s.id}><td>{s.name}</td><td className="muted">{s.source}</td><td>{new Date(s.startedAt).toLocaleString([], { hour12: false })}</td><td>{s.endedAt ? <span className="muted">Ended</span> : <span className="ok-text">Running</span>}</td></tr>
              ))}</tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
