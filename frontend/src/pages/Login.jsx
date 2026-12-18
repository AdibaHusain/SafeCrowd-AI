import { useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import RiskHalo from '../components/RiskHalo.jsx';
import { Logo } from '../components/Icons.jsx';

const PREVIEW = { count: 286, smoothed: 281, risk: 0.74, level: 'warning', early: true, ttc: 24, trend: 2.6 };

export default function Login() {
  const { login, register, enterDemo } = useApp();
  const [mode, setMode] = useState('signin');          // 'signin' or 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (mode === 'signup' && password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      if (mode === 'signup') await register(name, email, password); else await login(email, password);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const switchTo = (m) => { setMode(m); setError(''); setPassword(''); setConfirm(''); };
  const signup = mode === 'signup';

  return (
    <main className="login">
      <section className="login-hero">
        <div className="brand"><Logo size={64} /><span>Crowd safety intelligence</span></div>
        <h1 className="wordmark">SafeCrowd<span>AI</span></h1>
        <div className="rule" />
        <p className="tagline">See a crowd building before it becomes dangerous. Live counts, risk and early warning from any camera.</p>
        <div className="login-halo"><RiskHalo reading={PREVIEW} running /></div>
      </section>

      <section className="login-card">
        <div className="auth-tabs" role="tablist" aria-label="Account">
          <button type="button" role="tab" aria-selected={!signup} className={!signup ? 'on' : ''} onClick={() => switchTo('signin')}>Sign in</button>
          <button type="button" role="tab" aria-selected={signup} className={signup ? 'on' : ''} onClick={() => switchTo('signup')}>Create account</button>
        </div>
        <form onSubmit={submit}>
          {signup && <label>Name<input type="text" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} autoComplete="name" /></label>}
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={signup ? 8 : undefined} maxLength={72} autoComplete={signup ? 'new-password' : 'current-password'} /></label>
          {signup && <label>Confirm password<input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" /></label>}
          {signup && <p className="muted small">Use at least 8 characters. New accounts can monitor and view alerts.</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy}>{signup ? (busy ? 'Creating account' : 'Create account') : (busy ? 'Signing in' : 'Sign in')}</button>
        </form>
        <div className="or"><span>or</span></div>
        <button type="button" className="btn ghost wide" onClick={enterDemo}>Open the demo without a backend</button>
        <p className="muted small">The demo runs a simulated crowd in your browser. Use it to show the system when the cameras or servers are not available.</p>
      </section>
    </main>
  );
}
