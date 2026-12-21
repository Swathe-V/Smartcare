import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { Avatar, Empty, ErrorNote, PageHeader, Spinner } from '../../components/ui';
import { daysText, fmtTime } from '../../utils/format';

export default function FindDoctor() {
  const { data: doctors, loading, error } = usePoll(() => api.get('/doctors').then((r) => r.data));
  const [dept, setDept] = useState('All');
  const [q, setQ] = useState('');
  const depts = ['All', ...new Set((doctors || []).map((d) => d.department))];
  const list = (doctors || []).filter((d) => (dept === 'All' || d.department === dept) && d.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Find a doctor" subtitle="Choose a department, then a doctor, then a time that suits you." />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {depts.map((d) => <button key={d} onClick={() => setDept(d)} aria-pressed={dept === d} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${dept === d ? 'border-clinic-600 bg-clinic-600 text-white' : 'border-clinic-200 bg-white hover:bg-clinic-50'}`}>{d}</button>)}
        <input className="input ml-auto !w-full sm:!w-56" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search doctors by name" />
      </div>
      <ErrorNote>{error}</ErrorNote>
      {loading ? <Spinner /> : list.length === 0 ? <Empty title="No doctors match" hint="Try another department or clear the search." /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((d) => (
            <div key={d.id} className="card flex flex-col p-5">
              <div className="flex items-center gap-3"><Avatar name={d.name} /><div><p className="font-bold">{d.name}</p><p className="text-sm text-ink-soft">{d.specialization}</p></div></div>
              <dl className="mt-4 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-ink-soft">Department</dt><dd className="font-medium">{d.department}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-soft">Hours</dt><dd className="font-medium">{fmtTime(d.workingHours.start)} – {fmtTime(d.workingHours.end)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-soft">Days</dt><dd className="font-medium">{daysText(d.workingHours.days)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-soft">Visit length</dt><dd className="font-medium">{d.consultationDuration} min</dd></div>
              </dl>
              <Link to={`/doctors/${d.id}`} className="btn-primary mt-5">See availability</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
