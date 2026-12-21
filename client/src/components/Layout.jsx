import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth, useMeta } from '../context/AuthContext';
import { fmtTime } from '../utils/format';

const NAV = {
  patient: [['/', 'Home', true], ['/doctors', 'Find a doctor'], ['/queue', 'Live queue'], ['/appointments', 'My appointments']],
  doctor: [['/doctor', 'My queue', true], ['/doctor/queue', "Today's list"]],
  admin: [['/admin', 'Dashboard', true], ['/admin/queues', 'Queues'], ['/admin/appointments', 'Appointments'], ['/admin/doctors', 'Doctors'], ['/admin/analytics', 'Analytics']],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const meta = useMeta();
  const nav = useNavigate();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const load = () => api.get('/notifications').then((r) => setUnread(r.data.unread)).catch(() => {});
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);
  const link = ({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${isActive ? 'bg-clinic-100 text-clinic-800' : 'text-ink-soft hover:bg-clinic-50'}`;
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-clinic-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-extrabold text-clinic-800">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-clinic-600 text-white" aria-hidden>✚</span>SmartCare
          </NavLink>
          <nav className="ml-4 hidden gap-1 md:flex">{NAV[user.role].map(([to, label, end]) => <NavLink key={to} to={to} end={end} className={link}>{label}</NavLink>)}</nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-ink-soft sm:block" title={`Hospital time (${meta.timezone})`}>{fmtTime(meta.now.time)}</span>
            <button className="btn-ghost btn-sm relative" onClick={() => nav('/notifications')} aria-label={`Notifications, ${unread} unread`}>
              🔔{unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">{unread}</span>}
            </button>
            <span className="hidden text-sm font-semibold lg:block">{user.name}</span>
            <button className="btn-outline btn-sm" onClick={() => { logout(); nav('/login'); }}>Log out</button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-clinic-100 px-3 py-1.5 md:hidden">{NAV[user.role].map(([to, label, end]) => <NavLink key={to} to={to} end={end} className={link}>{label}</NavLink>)}</nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8"><Outlet /></main>
    </div>
  );
}
