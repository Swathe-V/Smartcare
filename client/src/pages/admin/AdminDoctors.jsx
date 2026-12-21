import { useState } from 'react';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useToast } from '../../context/ToastContext';
import { Avatar, Empty, ErrorNote, Modal, PageHeader, Spinner, useConfirm } from '../../components/ui';
import { DAYS, daysText, errMsg, fmtTime } from '../../utils/format';

const BLANK = { name: '', email: '', password: '', department: '', newDepartment: '', specialization: '', start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5, 6], consultationDuration: 15 };

export default function AdminDoctors() {
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const docs = usePoll(() => api.get('/doctors').then((r) => r.data));
  const depts = usePoll(() => api.get('/admin/departments').then((r) => r.data));
  const [form, setForm] = useState(null); // null = closed, else form state
  const [editId, setEditId] = useState(null);
  const [ren, setRen] = useState(null);
  const [busy, setBusy] = useState(false);
  const reloadAll = () => { docs.reload(); depts.reload(); };

  const openNew = () => { setEditId(null); setForm({ ...BLANK, department: depts.data?.[0]?.name || '__new' }); };
  const openEdit = (d) => { setEditId(d.id); setForm({ ...BLANK, name: d.name, department: d.department, specialization: d.specialization, start: d.workingHours.start, end: d.workingHours.end, days: d.workingHours.days, consultationDuration: d.consultationDuration }); };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleDay = (n) => set('days', form.days.includes(n) ? form.days.filter((x) => x !== n) : [...form.days, n]);

  const save = async (e) => {
    e.preventDefault();
    const department = form.department === '__new' ? form.newDepartment.trim() : form.department;
    const body = { name: form.name, department, specialization: form.specialization, consultationDuration: +form.consultationDuration, workingHours: { start: form.start, end: form.end, days: form.days } };
    if (!editId) { body.email = form.email; body.password = form.password; } else if (form.password) body.password = form.password;
    setBusy(true);
    try { await (editId ? api.put(`/admin/doctors/${editId}`, body) : api.post('/admin/doctors', body)); toast.success(editId ? 'Doctor updated' : 'Doctor added'); setForm(null); reloadAll(); }
    catch (er) { toast.error(errMsg(er)); } finally { setBusy(false); }
  };
  const remove = async (d) => {
    if (!(await confirm({ title: `Remove ${d.name}?`, message: 'The doctor and their login are deleted. This is only allowed when they have no upcoming appointments.', confirmLabel: 'Remove doctor', danger: true }))) return;
    try { await api.delete(`/admin/doctors/${d.id}`); toast.success('Doctor removed'); reloadAll(); } catch (er) { toast.error(errMsg(er)); }
  };
  const rename = async () => {
    setBusy(true);
    try { await api.put('/admin/departments/rename', { from: ren.from, to: ren.to }); toast.success('Department renamed'); setRen(null); reloadAll(); } catch (er) { toast.error(errMsg(er)); } finally { setBusy(false); }
  };

  return (
    <div>
      {dialog}
      <PageHeader title="Doctors & departments" subtitle="Working hours and visit length define the bookable slots." actions={<button className="btn-primary" onClick={openNew}>Add doctor</button>} />
      <ErrorNote>{docs.error}</ErrorNote>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Departments:</span>
        {(depts.data || []).map((d) => <button key={d.name} className="rounded-full border border-clinic-200 bg-white px-3 py-1 text-sm hover:bg-clinic-50" onClick={() => setRen({ from: d.name, to: d.name })} title="Click to rename">{d.name} <span className="text-ink-soft">({d.doctors})</span></button>)}
        <button className="rounded-full border border-dashed border-clinic-600 px-3 py-1 text-sm font-semibold text-clinic-700 hover:bg-clinic-50" onClick={() => { setEditId(null); setForm({ ...BLANK, department: '__new' }); }}>+ New department</button>
      </div>
      {docs.loading ? <Spinner /> : !docs.data?.length ? <Empty title="No doctors yet" action={<button className="btn-primary" onClick={openNew}>Add the first doctor</button>} /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[46rem]">
            <thead className="border-b border-clinic-100"><tr><th className="th">Doctor</th><th className="th">Department</th><th className="th">Hours</th><th className="th">Days</th><th className="th">Visit</th><th className="th">Token</th><th className="th text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-clinic-100">
              {docs.data.map((d) => (
                <tr key={d.id}>
                  <td className="td"><div className="flex items-center gap-3"><Avatar name={d.name} size="h-9 w-9" /><div><p className="font-semibold">{d.name}</p><p className="text-xs text-ink-soft">{d.specialization}</p></div></div></td>
                  <td className="td">{d.department}</td><td className="td">{fmtTime(d.workingHours.start)} – {fmtTime(d.workingHours.end)}</td><td className="td">{daysText(d.workingHours.days)}</td>
                  <td className="td">{d.consultationDuration} min <span className="text-xs text-ink-soft">({d.totalSlotsPerDay}/day)</span></td><td className="td font-bold">{d.tokenPrefix}</td>
                  <td className="td text-right"><div className="flex justify-end gap-1.5"><button className="btn-outline btn-sm" onClick={() => openEdit(d)}>Edit</button><button className="btn-outline btn-sm !border-rose-200 !text-rose-700" onClick={() => remove(d)}>Remove</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={editId ? 'Edit doctor' : 'Add doctor'} wide>
        {form && (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="dn">Name</label><input id="dn" required className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Dr. Full Name" /></div>
            <div><label className="label" htmlFor="ds">Specialization</label><input id="ds" className="input" value={form.specialization} onChange={(e) => set('specialization', e.target.value)} /></div>
            <div>
              <label className="label" htmlFor="dd">Department</label>
              <select id="dd" className="input" value={form.department} onChange={(e) => set('department', e.target.value)}>{(depts.data || []).map((d) => <option key={d.name}>{d.name}</option>)}<option value="__new">+ New department…</option></select>
              {form.department === '__new' && <input required className="input mt-2" placeholder="New department name" value={form.newDepartment} onChange={(e) => set('newDepartment', e.target.value)} />}
            </div>
            <div><label className="label" htmlFor="dur">Appointment duration (minutes)</label><input id="dur" type="number" min={5} max={120} step={5} required className="input" value={form.consultationDuration} onChange={(e) => set('consultationDuration', e.target.value)} /></div>
            <div><label className="label" htmlFor="st">Working hours start</label><input id="st" type="time" required className="input" value={form.start} onChange={(e) => set('start', e.target.value)} /></div>
            <div><label className="label" htmlFor="en">Working hours end</label><input id="en" type="time" required className="input" value={form.end} onChange={(e) => set('end', e.target.value)} /></div>
            <div className="sm:col-span-2"><p className="label">Working days</p><div className="flex flex-wrap gap-2">{DAYS.map((n, i) => <button type="button" key={n} aria-pressed={form.days.includes(i)} onClick={() => toggleDay(i)} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${form.days.includes(i) ? 'border-clinic-600 bg-clinic-600 text-white' : 'border-clinic-200 bg-white'}`}>{n}</button>)}</div></div>
            {!editId && <div><label className="label" htmlFor="de">Login email</label><input id="de" type="email" required className="input" value={form.email} onChange={(e) => set('email', e.target.value)} /></div>}
            <div><label className="label" htmlFor="dp">{editId ? 'New password (optional)' : 'Login password'}</label><input id="dp" type="password" minLength={6} required={!editId} className="input" value={form.password} onChange={(e) => set('password', e.target.value)} /></div>
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-outline" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save doctor'}</button></div>
          </form>
        )}
      </Modal>
      <Modal open={!!ren} onClose={() => setRen(null)} title="Rename department">
        {ren && <>
          <label className="label" htmlFor="rn">Department name</label>
          <input id="rn" className="input" value={ren.to} onChange={(e) => setRen({ ...ren, to: e.target.value })} />
          <p className="mt-2 text-xs text-ink-soft">Updates all doctors and appointments in “{ren.from}”.</p>
          <div className="mt-5 flex justify-end gap-2"><button className="btn-outline" onClick={() => setRen(null)}>Cancel</button><button className="btn-primary" disabled={busy || !ren.to.trim() || ren.to === ren.from} onClick={rename}>Rename</button></div>
        </>}
      </Modal>
    </div>
  );
}
