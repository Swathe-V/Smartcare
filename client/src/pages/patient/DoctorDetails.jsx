import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useMeta } from '../../context/AuthContext';
import SlotPicker from '../../components/SlotPicker';
import { Avatar, ErrorNote, Spinner } from '../../components/ui';
import { daysText, fmtTime } from '../../utils/format';

export default function DoctorDetails() {
  const { id } = useParams();
  const nav = useNavigate();
  const meta = useMeta();
  const { data: d, loading, error } = usePoll(() => api.get(`/doctors/${id}`).then((r) => r.data), 0, [id]);
  const [pick, setPick] = useState({ date: meta.today, time: '' });
  if (loading) return <Spinner />;
  if (!d) return <ErrorNote>{error || 'Doctor not found'}</ErrorNote>;
  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/doctors" className="text-sm font-semibold text-clinic-700 underline">All doctors</Link>
      <div className="card mt-3 p-6">
        <div className="flex items-center gap-4">
          <Avatar name={d.name} size="h-16 w-16 text-lg" />
          <div><h1 className="text-2xl font-extrabold">{d.name}</h1><p className="text-ink-soft">{d.specialization} · {d.department}</p></div>
        </div>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <p><span className="block text-xs text-ink-soft">Working hours</span><span className="font-semibold">{fmtTime(d.workingHours.start)} – {fmtTime(d.workingHours.end)}</span></p>
          <p><span className="block text-xs text-ink-soft">Working days</span><span className="font-semibold">{daysText(d.workingHours.days)}</span></p>
          <p><span className="block text-xs text-ink-soft">Each visit</span><span className="font-semibold">{d.consultationDuration} minutes</span></p>
        </div>
      </div>
      <div className="card mt-5 p-6">
        <h2 className="mb-4 text-lg font-bold">Choose a time</h2>
        <SlotPicker doctorId={d.id} value={pick} onChange={setPick} />
        <div className="mt-4 flex justify-end">
          <button className="btn-primary" disabled={!pick.time} onClick={() => nav(`/book/${d.id}?date=${pick.date}&time=${pick.time}`)}>{pick.time ? `Continue with ${fmtTime(pick.time)}` : 'Select a time to continue'}</button>
        </div>
      </div>
    </div>
  );
}
