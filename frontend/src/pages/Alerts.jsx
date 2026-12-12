import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { request } from '../lib/api.js';
import Topbar from '../components/Topbar.jsx';
import LevelBadge from '../components/LevelBadge.jsx';
import { LEVELS, LEVEL_TEXT } from '../lib/levels.js';

const RANGES = [['all', 'All time', 0], ['1h', 'Last hour', 3600e3], ['24h', 'Last 24 hours', 86400e3]];

export default function Alerts() {
  const { mode, token, alerts } = useApp();
  const [level, setLevel] = useState('all');
  const [range, setRange] = useState('all');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');

  // live mode asks the backend (filters run in the database); demo mode filters the in-memory list
  useEffect(() => {
    if (mode !== 'live') return undefined;
    const q = new URLSearchParams({ limit: '200' });
    if (level !== 'all') q.set('level', level);
    const ms = RANGES.find((r) => r[0] === range)[2];
    if (ms) q.set('from', new Date(Date.now() - ms).toISOString());
    let dead = false;
    request(`/alerts?${q}`, { token }).then((r) => { if (!dead) { setRows(r.alerts); setError(''); } }).catch((e) => !dead && setError(e.message));
    return () => { dead = true; };
  }, [mode, token, level, range, alerts.length]);

  const shown = useMemo(() => {
    if (mode === 'live') return rows;
    const ms = RANGES.find((r) => r[0] === range)[2];
    return alerts.filter((a) => (level === 'all' || a.alert_level === level) && (!ms || Date.now() - Date.parse(a.timestamp) <= ms));
  }, [mode, rows, alerts, level, range]);

  return (
    <>
      <Topbar title="Alerts" subtitle="Every time the crowd reached Watch, Warning or Critical." />
      <section className="panel">
        <div className="filters">
          <div className="chips" role="group" aria-label="Alert level">
            {['all', ...LEVELS.slice(1)].map((l) => (
              <button key={l} type="button" className={`chip${level === l ? ' on' : ''}`} aria-pressed={level === l} onClick={() => setLevel(l)}>{l === 'all' ? 'All levels' : LEVEL_TEXT[l]}</button>
            ))}
          </div>
          <div className="chips" role="group" aria-label="Time range">
            {RANGES.map(([k, label]) => (
              <button key={k} type="button" className={`chip${range === k ? ' on' : ''}`} aria-pressed={range === k} onClick={() => setRange(k)}>{label}</button>
            ))}
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {shown.length === 0 ? (
          <p className="muted empty">No alerts match these filters. Start a session on the Live monitor to generate some.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Time</th><th>Level</th><th className="num">People</th><th className="num">Risk</th><th>Session</th></tr></thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.timestamp).toLocaleString([], { hour12: false })}</td>
                    <td><LevelBadge level={a.alert_level} size="sm" /></td>
                    <td className="num">{Math.round(a.estimated_count)}</td>
                    <td className="num">{Math.round(a.risk_score * 100)}%</td>
                    <td className="muted">{String(a.sessionId).slice(-6)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
