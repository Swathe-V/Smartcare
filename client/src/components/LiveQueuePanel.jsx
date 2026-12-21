import { useState } from 'react';
import api from '../api';
import usePoll from '../hooks/usePoll';
import { useToast } from '../context/ToastContext';
import TokenTicket from './TokenTicket';
import { Spinner, StatusBadge, useConfirm } from './ui';
import { errMsg, fmtDate, fmtTime } from '../utils/format';

const CAPTION = {
  CHECKED_IN: 'You are checked in and in the queue',
  WAITING: "It's your turn — please go to the consultation room",
  IN_CONSULTATION: 'Your consultation is in progress',
  LATE: 'You arrived after the grace period. Reception will decide how to fit you in',
  COMPLETED: 'Your consultation is complete',
};

// Patient's live view of one appointment: token, position, estimated wait and the queue (polled every 6 s).
export default function LiveQueuePanel({ apptId, showList = true }) {
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const [busy, setBusy] = useState(false);
  const a = usePoll(() => api.get(`/appointments/${apptId}`).then((r) => r.data), 6000, [apptId]);
  const appt = a.data;
  const qp = usePoll(() => (appt ? api.get(`/queue/${appt.doctorId}`).then((r) => r.data) : Promise.resolve(null)), 6000, [appt?.doctorId]);
  const q = qp.data;
  if (a.loading || (appt && qp.loading && !q)) return <Spinner label="Loading your queue…" />;
  if (!appt) return <p className="text-sm text-rose-700">{a.error || 'Appointment not found'}</p>;

  const mine = q?.queue.find((x) => x.id === appt.id);
  const st = appt.status;
  const position = st === 'WAITING' ? 'Now' : mine?.position;
  const wait = st === 'WAITING' ? 0 : mine?.estimatedWait;
  const caption = st === 'BOOKED' ? `Booked for ${fmtTime(appt.time)} · check-in ${appt.canCheckIn ? 'is open' : `opens ${fmtTime(appt.checkInOpensAt)}`}` : CAPTION[st] || '';

  const checkIn = async () => {
    if (appt.checkInWouldBeLate && !(await confirm({ title: 'Check in late?', message: `The ${appt.gracePeriod}-minute grace period ended at ${fmtTime(appt.checkInDeadline)}. If you check in now you will be marked as late and reception will decide whether you can rejoin the queue.`, confirmLabel: 'Check in anyway', cancelLabel: 'Not yet' }))) return;
    setBusy(true);
    try { const r = await api.put(`/appointments/${appt.id}/check-in`); a.setData(r.data); toast.success(r.data.status === 'LATE' ? 'Checked in — marked as late' : 'Checked in! You are in the queue'); qp.reload(); }
    catch (e) { toast.error(errMsg(e)); a.reload(); } finally { setBusy(false); }
  };

  return (
    <div>
      {dialog}
      <TokenTicket token={appt.token} position={position} wait={wait} nowServing={q?.nowServing} caption={caption}
        footer={q ? `Average consultation ${q.avgConsultation} min · updated ${fmtTime(q.now.time)}` : undefined} />
      <div className="mx-auto mt-4 max-w-md text-center">
        <p className="text-sm font-semibold">{appt.doctor?.name} · {appt.department}</p>
        <p className="text-sm text-ink-soft">{fmtDate(appt.date)} at {fmtTime(appt.time)} · <StatusBadge status={st} /></p>
        {st === 'BOOKED' && (
          <div className="mt-4">
            {appt.canCheckIn
              ? <button className="btn-primary w-full" onClick={checkIn} disabled={busy}>{busy ? 'Checking in…' : 'Check in and join the queue'}</button>
              : <p className="rounded-lg bg-clinic-50 px-4 py-3 text-sm text-ink-soft">{appt.date === q?.date ? `Check-in opens at ${fmtTime(appt.checkInOpensAt)}.` : `Check-in opens on the day of your appointment (${fmtDate(appt.date)}).`}</p>}
            <p className="mt-2 text-xs text-ink-soft">Check in by {fmtTime(appt.checkInDeadline)} to keep your slot. After that you are marked late, and a no-show at {fmtTime(appt.lateUntil)}.</p>
          </div>
        )}
      </div>
      {showList && q && (
        <div className="card mx-auto mt-6 max-w-md divide-y divide-clinic-100">
          <div className="flex items-center justify-between px-4 py-3">
            <p className="font-semibold">Queue for {q.doctor.name}</p><p className="text-xs text-ink-soft">{q.queue.length} waiting</p>
          </div>
          <div className="flex items-center justify-between bg-clinic-50 px-4 py-3">
            <span className="flex items-center gap-2 text-lg font-extrabold">{q.nowServing || '—'}</span>
            <span className="flex items-center gap-2 text-sm font-semibold text-clinic-800"><span className="pulse-dot h-2 w-2 rounded-full bg-clinic-600" />{q.nowServing ? (q.activeStatus === 'WAITING' ? 'Called' : 'Now serving') : 'Doctor is free'}</span>
          </div>
          {q.queue.length === 0 && <p className="px-4 py-4 text-sm text-ink-soft">Nobody is waiting right now.</p>}
          {q.queue.map((x) => (
            <div key={x.id} className={`flex items-center justify-between px-4 py-3 ${x.id === appt.id ? 'bg-clinic-600 text-white' : ''}`}>
              <span className="text-lg font-bold">{x.token}</span>
              <span className={`text-sm ${x.id === appt.id ? 'font-extrabold' : 'text-ink-soft'}`}>{x.id === appt.id ? 'YOU' : `Waiting · ${x.estimatedWait} min`}</span>
            </div>
          ))}
          {st === 'BOOKED' && <div className="flex items-center justify-between px-4 py-3"><span className="text-lg font-bold">{appt.token}</span><span className="text-sm font-semibold text-clinic-700">YOU · not checked in yet</span></div>}
        </div>
      )}
    </div>
  );
}
