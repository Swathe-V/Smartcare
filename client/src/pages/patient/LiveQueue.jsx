import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useMeta } from '../../context/AuthContext';
import LiveQueuePanel from '../../components/LiveQueuePanel';
import { Empty, PageHeader, Spinner } from '../../components/ui';
import { ACTIVE, fmtTime } from '../../utils/format';

export default function LiveQueue() {
  const meta = useMeta();
  const { data, loading } = usePoll(() => api.get('/appointments/my').then((r) => r.data), 10000);
  const [sel, setSel] = useState(null);
  if (loading) return <Spinner />;
  const live = (data || []).filter((a) => a.date === meta.today && ACTIVE.includes(a.status)).sort((x, y) => x.time.localeCompare(y.time));
  const current = live.find((a) => a.id === sel) || live[0];
  return (
    <div>
      <PageHeader title="Live queue" subtitle="Updates automatically every few seconds." />
      {!current ? <Empty title="No active appointment today" hint="Once you have an appointment today, your token, position and waiting time appear here." action={<Link className="btn-primary" to="/doctors">Book an appointment</Link>} /> : (
        <>
          {live.length > 1 && (
            <div className="mb-5 flex flex-wrap justify-center gap-2">
              {live.map((a) => <button key={a.id} onClick={() => setSel(a.id)} aria-pressed={current.id === a.id} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${current.id === a.id ? 'border-clinic-600 bg-clinic-600 text-white' : 'border-clinic-200 bg-white'}`}>{a.token} · {fmtTime(a.time)}</button>)}
            </div>
          )}
          <LiveQueuePanel key={current.id} apptId={current.id} />
        </>
      )}
    </div>
  );
}
