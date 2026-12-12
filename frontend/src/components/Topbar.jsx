import { useApp } from '../state/AppContext.jsx';

function Pill({ ok, children }) {
  return <span className={`pill ${ok === true ? 'ok' : ok === false ? 'bad' : ''}`}><i />{children}</span>;
}

export default function Topbar({ title, subtitle }) {
  const { mode, user, health, socketUp } = useApp();
  const live = mode === 'live';
  const mlOk = live && health && health !== 'down' ? health.ml_service === 'up' : live ? false : null;
  const dbOk = live && health && health !== 'down' ? health.db === 'up' : live ? false : null;
  return (
    <header className="topbar">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted small">{subtitle}</p>}
      </div>
      <div className="topbar-right">
        {live ? (
          <>
            <Pill ok={health !== 'down' && !!health}>Backend</Pill>
            <Pill ok={mlOk}>ML service</Pill>
            <Pill ok={dbOk}>Database</Pill>
            <Pill ok={socketUp}>Live events</Pill>
          </>
        ) : <span className="pill demo"><i />Demo mode</span>}
        <div className="user"><span className="avatar">{(user?.name || 'U').slice(0, 1)}</span><span className="small">{user?.name}<em>{user?.role}</em></span></div>
      </div>
    </header>
  );
}
