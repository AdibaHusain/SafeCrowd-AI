import { useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import RiskHalo from '../components/RiskHalo.jsx';
import { Logo } from '../components/Icons.jsx';

const PREVIEW = { count: 286, smoothed: 281, risk: 0.74, level: 'warning', early: true, ttc: 24, trend: 2.6 };

export default function Login() {
  const { login, enterDemo } = useApp();
  const [email, setEmail] = useState('operator@safecrowd.local');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await login(email, password); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <main className="login">
      <section className="login-hero">
        <div className="brand"><Logo size={40} /><span>Crowd safety intelligence</span></div>
        <h1 className="wordmark">SafeCrowd<span>AI</span></h1>
        <div className="rule" />
        <p className="tagline">See a crowd building before it becomes dangerous. Live counts, risk and early warning from any camera.</p>
        <div className="login-halo"><RiskHalo reading={PREVIEW} running /></div>
      </section>

      <section className="login-card">
        <h2>Sign in</h2>
        <form onSubmit={submit}>
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</button>
        </form>
        <div className="or"><span>or</span></div>
        <button type="button" className="btn ghost wide" onClick={enterDemo}>Open the demo without a backend</button>
        <p className="muted small">The demo runs a simulated crowd in your browser. Use it to show the system when the cameras or servers are not available.</p>
      </section>
    </main>
  );
}
