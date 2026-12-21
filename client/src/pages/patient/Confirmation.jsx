import { Link, useParams } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { ErrorNote, Spinner, StatusBadge } from '../../components/ui';
import { apptCode, fmtDate, fmtTime } from '../../utils/format';

export default function Confirmation() {
  const { id } = useParams();
  const { data: a, loading, error } = usePoll(() => api.get(`/appointments/${id}`).then((r) => r.data), 0, [id]);
  if (loading) return <Spinner />;
  if (!a) return <ErrorNote>{error}</ErrorNote>;
  const rows = [
    ['Appointment ID', apptCode(a.id)], ['Doctor', a.doctor?.name], ['Department', a.department], ['Date', fmtDate(a.date)],
    ['Time', fmtTime(a.time)], ['Type', a.appointmentType], ['Status', <StatusBadge key="s" status={a.status} />],
    ['Check-in opens', fmtTime(a.checkInOpensAt)], ['Check-in deadline', `${fmtTime(a.checkInDeadline)} (${a.gracePeriod} min grace)`],
  ];
  return (
    <div className="mx-auto max-w-md">
      <div className="mb-5 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-xl text-emerald-700" aria-hidden>✓</span>
        <h1 className="mt-3 text-2xl font-extrabold">Appointment confirmed</h1>
      </div>
      <div className="ticket px-6 pb-6 pt-6 text-center shadow-card">
        <p className="text-sm font-semibold text-white/80">Your token</p>
        <p className="text-7xl font-extrabold leading-none">{a.token}</p>
        <p className="mt-3 text-sm text-white/85">{fmtDate(a.date)} · {fmtTime(a.time)}</p>
      </div>
      <dl className="card mt-5 divide-y divide-clinic-100">
        {rows.map(([k, v]) => <div key={k} className="flex items-center justify-between px-4 py-2.5 text-sm"><dt className="text-ink-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
      </dl>
      <div className="mt-5 flex gap-2">
        <Link to="/queue" className="btn-primary flex-1">Live queue</Link>
        <Link to="/appointments" className="btn-outline flex-1">My appointments</Link>
      </div>
    </div>
  );
}
