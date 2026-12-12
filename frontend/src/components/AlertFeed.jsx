import LevelBadge from './LevelBadge.jsx';

export const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function AlertFeed({ alerts, limit = 6 }) {
  if (!alerts.length) {
    return <p className="muted small empty">No alerts yet. An alert appears here when the crowd reaches Watch, Warning or Critical.</p>;
  }
  return (
    <ul className="feed">
      {alerts.slice(0, limit).map((a) => (
        <li key={a.id} className="feed-item">
          <LevelBadge level={a.alert_level} size="sm" />
          <div className="feed-text">
            <b>{Math.round(a.estimated_count)} people</b>
            <span className="muted small">risk {Math.round(a.risk_score * 100)}%</span>
          </div>
          <time className="muted small">{timeOf(a.timestamp)}</time>
        </li>
      ))}
    </ul>
  );
}
