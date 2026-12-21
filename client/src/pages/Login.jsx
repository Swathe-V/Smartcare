import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../utils/format';

const COPY = {
  patient: { title: 'Welcome back', sub: 'Log in to book appointments and follow your place in the queue.', demo: ['patient1@smartcare.com', 'patient123'] },
  doctor: { title: 'Doctor sign in', sub: 'Open your queue, call the next patient and complete consultations.', demo: ['priya@smartcare.com', 'doctor123'] },
  admin: { title: 'Reception & admin sign in', sub: 'Manage doctors, late arrivals, no-shows and released slots.', demo: ['admin@smartcare.com', 'admin123'] },
};

export default function Login({ role }) {
  const { login, logout } = useAuth();
  const nav = useNavigate();
  const c = COPY[role];
  const [form, setForm] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const u = await login(form.email, form.password);
      if (u.role !== role) { logout(); setErr(`This is a ${u.role} account. Please use the ${u.role} sign-in page.`); }
      else nav(role === 'patient' ? '/' : `/${role}`);
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-clinic-600 to-clinic-800 p-12 text-white lg:flex">
        <p className="flex items-center gap-2 text-xl font-extrabold"><span className="grid h-9 w-9 place-items-center rounded-lg bg-white/15">✚</span>SmartCare</p>
        <div>
          <p className="max-w-md text-4xl font-extrabold leading-tight">Book a time. Get a token. Watch your turn come up.</p>
          <p className="mt-4 max-w-md text-white/80">No more guessing how long the wait is. SmartCare shows your position in the queue and an estimated waiting time that updates as the doctor works through the line.</p>
        </div>
        <p className="text-sm text-white/70">Appointments, queues and waiting times for clinics and hospitals.</p>
      </div>
      <div className="grid place-items-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm">
          <h1 className="text-3xl font-extrabold">{c.title}</h1>
          <p className="mt-2 text-sm text-ink-soft">{c.sub}</p>
          <div className="mt-6 space-y-4">
            <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" required className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></div>
            <div><label className="label" htmlFor="pw">Password</label><input id="pw" type="password" required className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" /></div>
            {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
            <button type="button" className="btn-outline w-full" onClick={() => setForm({ email: c.demo[0], password: c.demo[1] })}>Fill demo {role} account</button>
          </div>
          <div className="mt-6 space-y-1 text-sm text-ink-soft">
            {role === 'patient' && <p>New here? <Link className="font-semibold text-clinic-700 underline" to="/register">Create a patient account</Link></p>}
            {role !== 'patient' && <p><Link className="font-semibold text-clinic-700 underline" to="/login">Patient login</Link></p>}
            {role === 'patient' && <p>Staff? <Link className="font-semibold text-clinic-700 underline" to="/doctor/login">Doctor login</Link> · <Link className="font-semibold text-clinic-700 underline" to="/admin/login">Admin login</Link></p>}
          </div>
        </form>
      </div>
    </div>
  );
}
