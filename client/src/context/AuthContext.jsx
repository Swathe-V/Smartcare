import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api';

const AuthCtx = createContext(null);
const MetaCtx = createContext({ today: '', maxDate: '', now: { time: '' } });
export const useAuth = () => useContext(AuthCtx);
export const useMeta = () => useContext(MetaCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('sc_user')); } catch { return null; } });
  const save = ({ token, user: u }) => { localStorage.setItem('sc_token', token); localStorage.setItem('sc_user', JSON.stringify(u)); setUser(u); return u; };
  const login = async (email, password) => save((await api.post('/auth/login', { email, password })).data);
  const register = async (form) => save((await api.post('/auth/register', form)).data);
  const logout = () => { localStorage.removeItem('sc_token'); localStorage.removeItem('sc_user'); setUser(null); };
  return <AuthCtx.Provider value={{ user, login, register, logout }}>{children}</AuthCtx.Provider>;
}

// Server-side clock (hospital timezone): the browser's own date/time is never used for booking rules.
export function MetaProvider({ children }) {
  const [meta, setMeta] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => api.get('/meta').then((r) => { setMeta(r.data); setFailed(false); }).catch(() => setFailed(true));
    load();
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, []);
  if (!meta) return <div className="grid min-h-screen place-items-center p-6 text-center text-sm text-ink-soft">{failed ? 'Cannot reach the SmartCare server. Start the backend (npm run dev in /server) and refresh.' : 'Connecting to SmartCare…'}</div>;
  return <MetaCtx.Provider value={meta}>{children}</MetaCtx.Provider>;
}
