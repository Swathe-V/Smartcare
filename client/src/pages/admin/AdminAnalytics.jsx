import { useState } from 'react';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import Charts from '../../components/Charts';
import AiInsight from '../../components/AiInsight';
import { ErrorNote, PageHeader, Spinner, Stat } from '../../components/ui';
import { fmtDate } from '../../utils/format';

export default function AdminAnalytics() {
  const [days, setDays] = useState(7);
  const { data, loading, error } = usePoll(() => api.get('/admin/analytics', { params: { days } }).then((r) => r.data), 30000, [days]);
  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" subtitle={data ? `${fmtDate(data.range.from)} – ${fmtDate(data.range.to)}` : ''}
        actions={<select className="input !w-auto" value={days} onChange={(e) => setDays(+e.target.value)} aria-label="Time range">{[7, 14, 30].map((n) => <option key={n} value={n}>Last {n} days</option>)}</select>} />
      <ErrorNote>{error}</ErrorNote>
      {loading && !data ? <Spinner /> : data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Appointments" value={data.totals.appointments} /><Stat label="Completed" value={data.totals.completed} tone="text-emerald-700" />
            <Stat label="No-shows" value={data.totals.noShow} tone="text-rose-700" sub={`${data.totals.noShowRate}% of bookings`} /><Stat label="Cancelled" value={data.totals.cancelled} tone="text-slate-500" />
            <Stat label="Avg waiting" value={`${data.totals.avgWait} min`} />
          </div>
          <AiInsight />
          <Charts data={data} />
        </>
      )}
    </div>
  );
}
