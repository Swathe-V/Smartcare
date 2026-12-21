import { useState } from 'react';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useMeta } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Empty, ErrorNote, PageHeader, Spinner, STATUS, StatusBadge, useConfirm } from '../../components/ui';
import { ACTIVE, errMsg, fmtDate, fmtTime } from '../../utils/format';

export default function AdminAppointments() {
  const meta = useMeta();
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const [f, setF] = useState({ date: meta.today, all: false, status: '', doctorId: '' });
  const [busy, setBusy] = useState(false);
  const docs = usePoll(() => api.get('/doctors').then((r) => r.data));
  const { data, loading, error, reload } = usePoll(() => api.get('/admin/appointments', { params: { date: f.all ? 'all' : f.date, status: f.status || undefined, doctorId: f.doctorId || undefined } }).then((r) => r.data), 10000, [f.date, f.all, f.status, f.doctorId]);
  const act = async (a, method, path, title, danger) => {
    if (!(await confirm({ title, message: `${a.patient?.name} · token ${a.token} · ${a.doctor?.name} · ${fmtDate(a.date)} ${fmtTime(a.time)}`, confirmLabel: title, danger }))) return;
    setBusy(true);
    try { await api[method](path); toast.success('Updated'); await reload(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div>
      {dialog}
      <PageHeader title="Appointments" subtitle="All appointments across doctors." />
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div><label className="label" htmlFor="fd">Date</label><input id="fd" type="date" className="input" value={f.date} disabled={f.all} onChange={(e) => e.target.value && setF({ ...f, date: e.target.value })} /></div>
        <label className="mb-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.all} onChange={(e) => setF({ ...f, all: e.target.checked })} />All dates</label>
        <div><label className="label" htmlFor="fs">Status</label><select id="fs" className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">All statuses</option>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div><label className="label" htmlFor="fdoc">Doctor</label><select id="fdoc" className="input" value={f.doctorId} onChange={(e) => setF({ ...f, doctorId: e.target.value })}><option value="">All doctors</option>{(docs.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {loading && !data ? <Spinner /> : !data?.length ? <Empty title="No appointments match" hint="Change the date or filters." /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[52rem]">
            <thead className="border-b border-clinic-100"><tr><th className="th">Token</th><th className="th">Date & time</th><th className="th">Patient</th><th className="th">Doctor</th><th className="th">Type</th><th className="th">Status</th><th className="th text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-clinic-100">
              {data.map((a) => (
                <tr key={a.id}>
                  <td className="td font-extrabold">{a.token}</td><td className="td">{fmtDate(a.date, { year: undefined })} · {fmtTime(a.time)}</td><td className="td font-medium">{a.patient?.name}</td>
                  <td className="td text-ink-soft">{a.doctor?.name}</td><td className="td text-ink-soft">{a.appointmentType}</td><td className="td"><StatusBadge status={a.status} /></td>
                  <td className="td text-right"><div className="flex justify-end gap-1.5">
                    {a.status === 'BOOKED' && a.date === meta.today && <button className="btn-outline btn-sm" disabled={busy} onClick={() => act(a, 'put', `/queue/${a.id}/late`, 'Mark late')}>Late</button>}
                    {['BOOKED', 'CHECKED_IN', 'LATE', 'WAITING'].includes(a.status) && <button className="btn-outline btn-sm !border-rose-200 !text-rose-700" disabled={busy} onClick={() => act(a, 'put', `/queue/${a.id}/no-show`, 'Mark no-show', true)}>No-show</button>}
                    {['BOOKED', 'CHECKED_IN', 'LATE', 'WAITING'].includes(a.status) && <button className="btn-outline btn-sm" disabled={busy} onClick={() => act(a, 'put', `/appointments/${a.id}/cancel`, 'Cancel appointment', true)}>Cancel</button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
