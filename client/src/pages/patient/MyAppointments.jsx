import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useMeta } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import SlotPicker from '../../components/SlotPicker';
import { Empty, ErrorNote, Modal, PageHeader, Spinner, StatusBadge, useConfirm } from '../../components/ui';
import { ACTIVE, apptCode, errMsg, fmtDate, fmtTime } from '../../utils/format';

export default function MyAppointments() {
  const meta = useMeta();
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const { data, loading, error, reload } = usePoll(() => api.get('/appointments/my').then((r) => r.data), 10000);
  const [tab, setTab] = useState('upcoming');
  const [resch, setResch] = useState(null); // appointment being rescheduled
  const [pick, setPick] = useState({ date: meta.today, time: '' });
  const [busy, setBusy] = useState(false);

  const isUpcoming = (a) => ACTIVE.includes(a.status) && a.date >= meta.today;
  const list = (data || []).filter((a) => (tab === 'upcoming' ? isUpcoming(a) : !isUpcoming(a)))
    .sort((x, y) => (tab === 'upcoming' ? (x.date + x.time).localeCompare(y.date + y.time) : (y.date + y.time).localeCompare(x.date + x.time)));

  const act = async (fn, okMsg) => { setBusy(true); try { await fn(); toast.success(okMsg); await reload(); } catch (e) { toast.error(errMsg(e)); reload(); } finally { setBusy(false); } };
  const cancel = async (a) => {
    if (await confirm({ title: 'Cancel this appointment?', message: `${a.doctor?.name} · ${fmtDate(a.date)} at ${fmtTime(a.time)}. The slot will be released for other patients.`, confirmLabel: 'Cancel appointment', danger: true }))
      act(() => api.put(`/appointments/${a.id}/cancel`), 'Appointment cancelled');
  };
  const checkIn = async (a) => {
    if (a.checkInWouldBeLate && !(await confirm({ title: 'Check in late?', message: `The grace period ended at ${fmtTime(a.checkInDeadline)}. You will be marked as late and reception will decide how to fit you in.`, confirmLabel: 'Check in anyway', cancelLabel: 'Not yet' }))) return;
    act(() => api.put(`/appointments/${a.id}/check-in`), 'Check-in recorded');
  };
  const openResch = (a) => { setResch(a); setPick({ date: a.date > meta.today ? a.date : meta.today, time: '' }); };
  const doResch = async () => {
    setBusy(true);
    try { await api.put(`/appointments/${resch.id}/reschedule`, pick); toast.success('Appointment rescheduled'); setResch(null); await reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div>
      {dialog}
      <PageHeader title="My appointments" subtitle="Upcoming visits and your history." actions={<Link to="/doctors" className="btn-primary">Book new</Link>} />
      <div className="mb-5 inline-flex rounded-lg bg-clinic-100 p-1">
        {[['upcoming', 'Upcoming'], ['history', 'History']].map(([k, l]) => <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k} className={`rounded-md px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-white shadow-sm' : 'text-ink-soft'}`}>{l}</button>)}
      </div>
      <ErrorNote>{error}</ErrorNote>
      {loading ? <Spinner /> : list.length === 0 ? <Empty title={tab === 'upcoming' ? 'Nothing coming up' : 'No past appointments yet'} action={tab === 'upcoming' && <Link to="/doctors" className="btn-primary">Find a doctor</Link>} /> : (
        <div className="space-y-3">
          {list.map((a) => (
            <div key={a.id} className="card flex flex-wrap items-center gap-4 p-4">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-clinic-100 text-xl font-extrabold text-clinic-800">{a.token}</div>
              <div className="min-w-[12rem] flex-1">
                <p className="font-bold">{a.doctor?.name} <span className="font-normal text-ink-soft">· {a.department}</span></p>
                <p className="text-sm text-ink-soft">{a.date === meta.today ? 'Today' : fmtDate(a.date)} at {fmtTime(a.time)} · {a.appointmentType} · {apptCode(a.id)}</p>
                {a.status === 'BOOKED' && a.date === meta.today && <p className="text-xs text-ink-soft">Check in {fmtTime(a.checkInOpensAt)} – {fmtTime(a.checkInDeadline)}</p>}
              </div>
              <StatusBadge status={a.status} />
              <div className="flex flex-wrap gap-2">
                {a.canCheckIn && <button className="btn-primary btn-sm" disabled={busy} onClick={() => checkIn(a)}>Check in</button>}
                {a.date === meta.today && ['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'LATE'].includes(a.status) && <Link to="/queue" className="btn-outline btn-sm">Live queue</Link>}
                {['BOOKED', 'CHECKED_IN', 'LATE'].includes(a.status) && <button className="btn-outline btn-sm" disabled={busy} onClick={() => openResch(a)}>Reschedule</button>}
                {['BOOKED', 'CHECKED_IN', 'WAITING', 'LATE'].includes(a.status) && <button className="btn-outline btn-sm !border-rose-200 !text-rose-700 hover:!bg-rose-50" disabled={busy} onClick={() => cancel(a)}>Cancel</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!resch} onClose={() => setResch(null)} title="Reschedule appointment" wide>
        {resch && (
          <>
            <p className="mb-4 text-sm text-ink-soft">{resch.doctor?.name} · currently {fmtDate(resch.date)} at {fmtTime(resch.time)}. You will get a new token for the new slot.</p>
            <SlotPicker doctorId={resch.doctorId} value={pick} onChange={setPick} />
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-outline" onClick={() => setResch(null)}>Close</button>
              <button className="btn-primary" disabled={!pick.time || busy} onClick={doResch}>{busy ? 'Saving…' : 'Confirm new time'}</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
