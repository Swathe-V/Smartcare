import { Link } from 'react-router-dom';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useAuth, useMeta } from '../../context/AuthContext';
import LiveQueuePanel from '../../components/LiveQueuePanel';
import AiAssistant from '../../components/AiAssistant';
import { Empty, PageHeader, Spinner, StatusBadge } from '../../components/ui';
import { ACTIVE, dayLabel, fmtTime } from '../../utils/format';

export default function Dashboard() {
  const { user } = useAuth();
  const meta = useMeta();
  const { data: appts, loading } = usePoll(() => api.get('/appointments/my').then((r) => r.data), 10000);
  const live = (appts || []).filter((a) => a.date === meta.today && ACTIVE.includes(a.status)).sort((x, y) => x.time.localeCompare(y.time));
  const upcoming = (appts || []).filter((a) => a.date > meta.today && ACTIVE.includes(a.status)).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
  const mine = live[0];
  return (
    <div>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} subtitle="Your appointments and live queue status at a glance."
        actions={<Link to="/doctors" className="btn-primary">Book an appointment</Link>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-bold">Today</h2>
          {loading ? <Spinner /> : mine ? (
            <>
              <LiveQueuePanel apptId={mine.id} showList={false} />
              {live.length > 1 && <p className="mt-3 text-center text-sm text-ink-soft">You have {live.length} appointments today. <Link className="font-semibold text-clinic-700 underline" to="/queue">See all</Link></p>}
              <p className="mt-3 text-center"><Link className="text-sm font-semibold text-clinic-700 underline" to="/queue">Open the full queue</Link></p>
            </>
          ) : <Empty title="No appointment today" hint="Book a slot with a doctor and your token will appear here." action={<Link className="btn-primary" to="/doctors">Find a doctor</Link>} />}
        </section>
        <section className="space-y-6">
          <AiAssistant />
          <div>
            <h2 className="mb-3 text-lg font-bold">Coming up</h2>
            {upcoming.length === 0 ? <p className="text-sm text-ink-soft">No upcoming appointments after today.</p> : (
              <div className="space-y-2">
                {upcoming.slice(0, 3).map((a) => (
                  <Link key={a.id} to="/appointments" className="card flex items-center justify-between p-3.5 hover:border-clinic-200">
                    <div><p className="font-semibold">{a.doctor?.name}</p><p className="text-sm text-ink-soft">{dayLabel(a.date, meta.today)} at {fmtTime(a.time)} · token {a.token}</p></div>
                    <StatusBadge status={a.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
