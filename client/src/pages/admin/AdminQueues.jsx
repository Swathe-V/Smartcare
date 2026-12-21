import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { Empty, ErrorNote, PageHeader, Spinner, StatusBadge } from '../../components/ui';
import { fmtTime } from '../../utils/format';

export default function AdminQueues() {
  const { data, loading, error } = usePoll(() => api.get('/admin/queues').then((r) => r.data), 6000);
  return (
    <div>
      <PageHeader title="Live queues" subtitle="Every doctor's queue for today, refreshed automatically." />
      <ErrorNote>{error}</ErrorNote>
      {loading && !data ? <Spinner /> : !data?.length ? <Empty title="No doctors yet" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((q) => (
            <div key={q.doctor.id} className="card p-5">
              <div className="flex items-start justify-between gap-2">
                <div><p className="font-bold">{q.doctor.name}</p><p className="text-sm text-ink-soft">{q.doctor.department} · avg {q.avgConsultation} min</p></div>
                <div className="text-right"><p className="text-xs text-ink-soft">Now serving</p><p className="text-2xl font-extrabold text-clinic-700">{q.nowServing || '—'}</p></div>
              </div>
              {q.active && <p className="mt-2 text-sm">{q.active.token} <StatusBadge status={q.active.status} /></p>}
              <p className="mb-1 mt-4 text-xs font-semibold text-ink-soft">Waiting ({q.queue.length})</p>
              {q.queue.length === 0 ? <p className="text-sm text-ink-soft">Nobody waiting.</p> : (
                <ul className="divide-y divide-clinic-100 rounded-lg border border-clinic-100">
                  {q.queue.map((x) => <li key={x.id} className="flex items-center gap-3 px-3 py-2 text-sm"><span className="w-12 font-extrabold">{x.token}</span><span className="flex-1">{x.patientName}</span><span className="text-xs text-ink-soft">#{x.position} · ~{x.estimatedWait} min</span></li>)}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
                <span>{q.counts.booked} booked, not arrived{q.upcoming[0] ? ` (next ${fmtTime(q.upcoming[0].time)})` : ''}</span><span>{q.counts.late} late</span><span>{q.counts.completed} done</span><span>{q.counts.noShow} no-show</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
