import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useMeta } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import SlotPicker from '../../components/SlotPicker';
import { Avatar, ErrorNote, Spinner, useConfirm } from '../../components/ui';
import { errMsg, fmtDate, fmtTime } from '../../utils/format';

export default function BookAppointment() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const meta = useMeta();
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const { data: d, loading, error } = usePoll(() => api.get(`/doctors/${id}`).then((r) => r.data), 0, [id]);
  const [pick, setPick] = useState({ date: sp.get('date') || meta.today, time: sp.get('time') || '' });
  const [type, setType] = useState('Normal');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  if (loading) return <Spinner />;
  if (!d) return <ErrorNote>{error || 'Doctor not found'}</ErrorNote>;

  const book = async () => {
    const ok = await confirm({ title: 'Confirm your appointment', confirmLabel: 'Book appointment', cancelLabel: 'Go back',
      message: `${d.name} · ${fmtDate(pick.date)} at ${fmtTime(pick.time)} · ${type} visit. You will receive a token number right away.` });
    if (!ok) return;
    setBusy(true);
    try {
      const { data } = await api.post('/appointments', { doctorId: d.id, date: pick.date, time: pick.time, appointmentType: type });
      toast.success(`Booked! Your token is ${data.token}`);
      nav(`/appointments/${data.id}/confirmation`);
    } catch (e) { toast.error(errMsg(e)); setPick({ ...pick, time: '' }); setRefresh((n) => n + 1); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_20rem]">
      {dialog}
      <div className="card p-6">
        <Link to={`/doctors/${d.id}`} className="text-sm font-semibold text-clinic-700 underline">Doctor details</Link>
        <h1 className="mb-4 mt-2 text-2xl font-extrabold">Book an appointment</h1>
        <div className="mb-5">
          <p className="label">Appointment type</p>
          <div className="flex gap-2">
            {['Normal', 'Follow-up'].map((t) => <button key={t} type="button" onClick={() => setType(t)} aria-pressed={type === t} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${type === t ? 'border-clinic-600 bg-clinic-50 text-clinic-800' : 'border-clinic-200 bg-white'}`}>{t}</button>)}
          </div>
        </div>
        <SlotPicker doctorId={d.id} value={pick} onChange={setPick} refreshKey={refresh} />
      </div>
      <aside className="card h-fit p-5 lg:sticky lg:top-24">
        <div className="flex items-center gap-3"><Avatar name={d.name} /><div><p className="font-bold">{d.name}</p><p className="text-sm text-ink-soft">{d.department}</p></div></div>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-ink-soft">Date</dt><dd className="font-semibold">{fmtDate(pick.date)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-soft">Time</dt><dd className="font-semibold">{pick.time ? fmtTime(pick.time) : 'Not selected'}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-soft">Type</dt><dd className="font-semibold">{type}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-ink-soft">Check in up to {meta.checkInOpenMinutes} minutes before your slot and no later than {meta.graceMinutes} minutes after it starts.</p>
        <button className="btn-primary mt-4 w-full" disabled={!pick.time || busy} onClick={book}>{busy ? 'Booking…' : 'Book appointment'}</button>
      </aside>
    </div>
  );
}
