import { NavLink } from 'react-router-dom';
import { IconBell, IconChart, IconLive, IconLogout, IconModels, Logo } from './Icons.jsx';

const items = [
  { to: '/', label: 'Live monitor', Icon: IconLive },
  { to: '/alerts', label: 'Alerts', Icon: IconBell },
  { to: '/analytics', label: 'Analytics', Icon: IconChart },
  { to: '/models', label: 'Models', Icon: IconModels },
];

export default function Sidebar({ onLogout, alertCount }) {
  return (
    <nav className="rail" aria-label="Main">
      <div className="rail-logo"><Logo size={40} /></div>
      <div className="rail-items">
        {items.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `rail-link${isActive ? ' active' : ''}`} title={label} aria-label={label}>
            <Icon />
            {to === '/alerts' && alertCount > 0 && <i className="rail-dot" />}
            <span className="rail-tip">{label}</span>
          </NavLink>
        ))}
      </div>
      <button type="button" className="rail-link" onClick={onLogout} title="Sign out" aria-label="Sign out"><IconLogout /><span className="rail-tip">Sign out</span></button>
    </nav>
  );
}
