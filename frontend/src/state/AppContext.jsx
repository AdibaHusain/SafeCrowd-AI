import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { connectSocket, request } from '../lib/api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const read = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* storage blocked */ } };

export function AppProvider({ children }) {
  const [token, setToken] = useState(() => read('sc_token'));
  const [user, setUser] = useState(() => { try { return JSON.parse(read('sc_user') || 'null'); } catch { return null; } });
  const [demo, setDemo] = useState(() => read('sc_demo') === '1');
  const [alerts, setAlerts] = useState([]);
  const [health, setHealth] = useState(null);       // { db, ml_service } or 'down'
  const [socketUp, setSocketUp] = useState(false);
  const seen = useRef(new Set());

  const mode = demo ? 'demo' : token ? 'live' : null;

  const pushAlert = useCallback((a) => {
    const key = a.id || `${a.timestamp}-${a.alert_level}`;
    if (seen.current.has(key)) return;
    seen.current.add(key);
    setAlerts((prev) => [{ ...a, id: key }, ...prev].slice(0, 300));
  }, []);

  const register = useCallback(async (name, email, password) => {
    const r = await request('/auth/register', { method: 'POST', json: { name, email, password } });
    setToken(r.token); setUser(r.user); setDemo(false);
    write('sc_token', r.token); write('sc_user', JSON.stringify(r.user)); write('sc_demo', null);
  }, []);

  const login = useCallback(async (email, password) => {
    const r = await request('/auth/login', { method: 'POST', json: { email, password } });
    setToken(r.token); setUser(r.user); setDemo(false);
    write('sc_token', r.token); write('sc_user', JSON.stringify(r.user)); write('sc_demo', null);
  }, []);

  const enterDemo = useCallback(() => {
    setDemo(true); setToken(null); setUser({ name: 'Demo operator', role: 'operator' });
    write('sc_demo', '1'); write('sc_token', null);
  }, []);

  const logout = useCallback(() => {
    setToken(null); setUser(null); setDemo(false); setAlerts([]); seen.current.clear();
    write('sc_token', null); write('sc_user', null); write('sc_demo', null);
  }, []);

  // live mode: initial alert history + Socket.IO alert stream + health polling
  useEffect(() => {
    if (mode !== 'live') return undefined;
    let dead = false;
    request('/alerts?limit=100', { token }).then((r) => { if (!dead) [...r.alerts].reverse().forEach(pushAlert); })
      .catch((e) => { if (e.status === 401) logout(); });
    const sock = connectSocket(token);
    sock.on('connect', () => setSocketUp(true));
    sock.on('disconnect', () => setSocketUp(false));
    sock.on('connect_error', () => setSocketUp(false));
    sock.on('alert:new', pushAlert);
    const poll = () => request('/health').then((h) => !dead && setHealth(h)).catch(() => !dead && setHealth('down'));
    poll();
    const iv = setInterval(poll, 8000);
    return () => { dead = true; sock.close(); clearInterval(iv); setSocketUp(false); };
  }, [mode, token, pushAlert, logout]);

  const value = useMemo(() => ({
    token, user, mode, alerts, health, socketUp, login, register, enterDemo, logout, pushAlert, setAlerts,
  }), [token, user, mode, alerts, health, socketUp, login, register, enterDemo, logout, pushAlert]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
