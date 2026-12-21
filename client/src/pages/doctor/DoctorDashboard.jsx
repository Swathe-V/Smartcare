import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Empty, ErrorNote, PageHeader, Spinner, Stat, StatusBadge, useConfirm } from '../../components/ui';
import { errMsg, fmtDate, fmtTime } from '../../utils/format';

export default function DoctorDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const [busy, setBusy] = useState(false);
  const { data: q, setData, loading, error } = usePoll(() => api.get(`/queue/${user.doctorId}`).then((r) => r.data), 5000);
  if (loading) return <Spinner />;
  if (!q) return <ErrorNote>{error || 'Could not load your queue'}</ErrorNote>;

  const run = async (path, ok) => { setBusy(true); try { setData((await api.put(path)).data); if (ok) toast.success(ok); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); } };
  const a = q.active;
  const noShow = async () => { if (await confirm({ title: 'Mark as no-show?', message: `${a.patientName} (token ${a.token}) will be removed from the queue and the slot released.`, confirmLabel: 'Mark no-show', danger: true })) run(`/queue/${a.id}/no-show`, 'Marked as no-show'); };

  return (
    <div>
      {dialog}
      <PageHeader title={q.doctor.name} subtitle={`${q.doctor.department} · ${fmtDate(q.date)} · ${fmtTime(q.now.time)}`}
        actions={<Link to="/doctor/queue" className="btn-outline">Full list for today</Link>} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Waiting" value={q.counts.waiting} tone="text-clinic-700" /><Stat label="Completed" value={q.counts.completed} tone="text-emerald-700" />
        <Stat label="Avg consultation" value={`${q.avgConsultation} min`} /><Stat label="No-shows" value={q.counts.noShow} tone="text-rose-700" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="card p-6">
          <p className="text-sm font-semibold text-ink-soft">Current patient</p>
          {a ? (
            <div className="mt-2">
              <div className="flex items-center gap-4"><span className="text-6xl font-extrabold text-clinic-700">{a.token}</span><div><p className="text-lg font-bold">{a.patientName}</p><p className="text-sm text-ink-soft">{a.appointmentType} · slot {fmtTime(a.time)}</p><div className="mt-1"><StatusBadge status={a.status} /></div></div></div>
            </div>
          ) : <p className="mt-2 text-2xl font-bold text-ink-soft">No patient right now</p>}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button className="btn-primary" disabled={busy || !!a || q.queue.length === 0} onClick={() => run(`/queue/${q.doctor.id}/next`, 'Next patient called')}>Call next</button>
            <button className="btn-primary" disabled={busy || !a || a.status !== 'WAITING'} onClick={() => run(`/queue/${a.id}/start`, 'Consultation started')}>Start consultation</button>
            <button className="btn-primary !bg-emerald-600 hover:!bg-emerald-700" disabled={busy || !a || a.status !== 'IN_CONSULTATION'} onClick={() => run(`/queue/${a.id}/complete`, 'Consultation completed')}>Complete consultation</button>
            <button className="btn-outline" disabled={busy || !a || a.status !== 'WAITING'} onClick={() => run(`/queue/${a.id}/skip`, 'Patient skipped and moved to the back')}>Skip patient</button>
            <button className="btn-outline col-span-2 !border-rose-200 !text-rose-700 hover:!bg-rose-50" disabled={busy || !a || a.status !== 'WAITING'} onClick={noShow}>Mark no-show</button>
          </div>
          <p className="mt-3 text-xs text-ink-soft">Completing a consultation automatically calls the next checked-in patient.</p>
        </section>
        <section>
          <h2 className="mb-3 text-lg font-bold">Today's queue</h2>
          {q.queue.length === 0 ? <Empty title="Nobody is waiting" hint="Patients appear here when they check in." /> : (
            <div className="card divide-y divide-clinic-100">
              {q.queue.map((x) => (
                <div key={x.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-14 text-xl font-extrabold">{x.token}</span>
                  <div className="flex-1"><p className="font-semibold">{x.patientName}</p><p className="text-xs text-ink-soft">Slot {fmtTime(x.time)} · {x.appointmentType}</p></div>
                  <div className="text-right"><p className="text-sm font-bold">#{x.position}</p><p className="text-xs text-ink-soft">~{x.estimatedWait} min</p></div>
                </div>
              ))}
            </div>
          )}
          {q.upcoming.length > 0 && <p className="mt-3 text-sm text-ink-soft">{q.upcoming.length} more booked, not yet arrived.</p>}
        </section>
      </div>
    </div>
  );
}
