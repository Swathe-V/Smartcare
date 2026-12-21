import { useState } from 'react';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Empty, ErrorNote, PageHeader, Spinner, StatusBadge, useConfirm } from '../../components/ui';
import { errMsg, fmtDate, fmtTime } from '../../utils/format';

export default function TodaysQueue() {
  const { user } = useAuth();
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const [busy, setBusy] = useState(false);
  const { data: q, setData, loading, error } = usePoll(() => api.get(`/queue/${user.doctorId}`).then((r) => r.data), 6000);
  if (loading) return <Spinner />;
  if (!q) return <ErrorNote>{error}</ErrorNote>;
  const act = async (a, path, title, danger) => {
    if (!(await confirm({ title, message: `${a.patientName} · token ${a.token} · slot ${fmtTime(a.time)}`, confirmLabel: title, danger }))) return;
    setBusy(true);
    try { setData((await api.put(`/queue/${a.id}/${path}`)).data); toast.success('Updated'); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div>
      {dialog}
      <PageHeader title="Today's list" subtitle={`${q.doctor.name} · ${fmtDate(q.date)} · all appointments in slot order`} />
      {q.appointments.length === 0 ? <Empty title="No appointments today" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[40rem]">
            <thead className="border-b border-clinic-100"><tr><th className="th">Token</th><th className="th">Slot</th><th className="th">Patient</th><th className="th">Type</th><th className="th">Status</th><th className="th text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-clinic-100">
              {q.appointments.map((a) => (
                <tr key={a.id}>
                  <td className="td font-extrabold">{a.token}</td><td className="td">{fmtTime(a.time)}</td><td className="td font-medium">{a.patientName}</td><td className="td text-ink-soft">{a.appointmentType}</td>
                  <td className="td"><StatusBadge status={a.status} /></td>
                  <td className="td text-right">
                    <div className="flex justify-end gap-1.5">
                      {a.status === 'CHECKED_IN' && <button className="btn-outline btn-sm" disabled={busy} onClick={() => act(a, 'skip', 'Skip patient')}>Skip</button>}
                      {a.status === 'BOOKED' && <button className="btn-outline btn-sm" disabled={busy} onClick={() => act(a, 'late', 'Mark late')}>Mark late</button>}
                      {['BOOKED', 'CHECKED_IN', 'LATE', 'WAITING'].includes(a.status) && <button className="btn-outline btn-sm !border-rose-200 !text-rose-700" disabled={busy} onClick={() => act(a, 'no-show', 'Mark no-show', true)}>No-show</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-soft">"Mark late" and "No-show" for patients who have not checked in only work once their slot has started.</p>
    </div>
  );
}
