import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useApp } from './state/AppContext.jsx';
import Sidebar from './components/Sidebar.jsx';
import Login from './pages/Login.jsx';
import Monitor from './pages/Monitor.jsx';
import Alerts from './pages/Alerts.jsx';
import Analytics from './pages/Analytics.jsx';
import Models from './pages/Models.jsx';

export default function App() {
  const { mode, logout, alerts } = useApp();
  const nav = useNavigate();
  if (!mode) return <Login />;
  return (
    <div className="shell">
      <Sidebar alertCount={alerts.length} onLogout={() => { logout(); nav('/'); }} />
      <main className="content">
        <Routes>
          <Route path="/" element={<Monitor />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/models" element={<Models />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
