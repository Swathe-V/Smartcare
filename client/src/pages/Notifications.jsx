import api from '../api';
import usePoll from '../hooks/usePoll';
import { Empty, PageHeader, Spinner } from '../components/ui';
import { timeAgo } from '../utils/format';

export default function Notifications() {
  const { data, loading, reload } = usePoll(() => api.get('/notifications').then((r) => r.data), 15000);
  const readAll = async () => { await api.put('/notifications/read-all'); reload(); };
  const read = async (n) => { if (!n.isRead) { await api.put(`/notifications/${n._id}/read`); reload(); } };
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Notifications" subtitle="Booking updates, reminders and queue alerts."
        actions={data?.unread > 0 && <button className="btn-outline" onClick={readAll}>Mark all as read</button>} />
      {loading ? <Spinner /> : !data?.items.length ? <Empty title="You're all caught up" hint="Booking confirmations, reminders and queue alerts will show up here." /> : (
        <ul className="space-y-2">
          {data.items.map((n) => (
            <li key={n._id}>
              <button onClick={() => read(n)} className={`card flex w-full items-start gap-3 p-4 text-left ${n.isRead ? 'opacity-70' : 'border-clinic-200'}`}>
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.isRead ? 'bg-transparent' : 'bg-clinic-600'}`} aria-label={n.isRead ? 'Read' : 'Unread'} />
                <span className="flex-1"><span className="block font-semibold">{n.title}</span><span className="block text-sm text-ink-soft">{n.message}</span></span>
                <span className="shrink-0 text-xs text-ink-soft">{timeAgo(n.createdAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
