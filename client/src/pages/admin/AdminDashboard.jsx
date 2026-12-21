import { useState } from 'react';
import api from '../../api';
import usePoll from '../../hooks/usePoll';
import { useMeta } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Charts from '../../components/Charts';
import AiInsight from '../../components/AiInsight';
import SlotPicker from '../../components/SlotPicker';
import { Empty, ErrorNote, Modal, PageHeader, Spinner, Stat, useConfirm } from '../../components/ui';
import { dayLabel, errMsg, fmtTime } from '../../utils/format';

export default function AdminDashboard() {
  const meta = useMeta();
  const toast = useToast();
  const [confirm, dialog] = useConfirm();
  const { data: d, loading, error, reload } = usePoll(() => api.get('/admin/dashboard').then((r) => r.data), 8000);
  const [offer, setOffer] = useState(null);     // released slot being offered
  const [chosen, setChosen] = useState('');
  const [resch, setResch] = useState(null);     // late appointment being rescheduled
  const [pick, setPick] = useState({ date: meta.today, time: '' });
  const [busy, setBusy] = useState(false);
  if (loading) return <Spinner />;
  if (!d) return <ErrorNote>{error}</ErrorNote>;
  const t = d.today;

  const resolve = async (a, body, okMsg) => { setBusy(true); try { await api.put(`/admin/late/${a.id}/resolve`, body); toast.success(okMsg); setResch(null); await reload(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); } };
  const cancelLate = async (a) => { if (await confirm({ title: 'Cancel this appointment?', message: `Token ${a.token} (${a.patient?.name}) will be cancelled and the slot released.`, confirmLabel: 'Cancel appointment', danger: true })) resolve(a, { action: 'cancel' }, 'Appointment cancelled'); };
  const doOffer = async () => {
    setBusy(true);
    try { await api.put('/admin/reallocate-slot', { doctorId: offer.doctorId, date: offer.date, time: offer.time, appointmentId: chosen }); toast.success('Slot reassigned and the patient was notified'); setOffer(null); setChosen(''); await reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-8">
      {dialog}
      <PageHeader title="Admin dashboard" subtitle={`Hospital time ${fmtTime(d.now.time)} · ${dayLabel(d.now.date, meta.today)}`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Today's appointments" value={t.total} /><Stat label="Waiting patients" value={t.waiting} tone="text-clinic-700" sub={`${t.inConsultation} in consultation`} />
        <Stat label="Completed" value={t.completed} tone="text-emerald-700" /><Stat label="Cancelled" value={t.cancelled} tone="text-slate-500" />
        <Stat label="No-shows" value={t.noShows} tone="text-rose-700" /><Stat label="Avg waiting time" value={`${t.avgWaitingTime} min`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-bold">Late arrivals {d.lateArrivals.length > 0 && <span className="ml-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-800">{d.lateArrivals.length}</span>}</h2>
          {d.lateArrivals.length === 0 ? <Empty title="No late arrivals" hint="Patients who check in after the grace period appear here for a decision." /> : (
            <div className="space-y-3">
              {d.lateArrivals.map((a) => (
                <div key={a.id} className="card border-orange-200 p-4">
                  <p className="font-semibold">Patient {a.token} arrived late <span className="font-normal text-ink-soft">— {a.patient?.name}</span></p>
                  <p className="text-sm text-ink-soft">{a.doctor?.name} · slot {fmtTime(a.time)} · grace ended {fmtTime(a.checkInDeadline)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className="btn-primary btn-sm" disabled={busy} onClick={() => resolve(a, { action: 'rejoin' }, 'Patient rejoined the queue (behind those waiting)')}>Rejoin queue</button>
                    <button className="btn-outline btn-sm" disabled={busy} onClick={() => { setResch(a); setPick({ date: meta.today, time: '' }); }}>Reschedule</button>
                    <button className="btn-outline btn-sm !border-rose-200 !text-rose-700" disabled={busy} onClick={() => cancelLate(a)}>Cancel</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-lg font-bold">Released slots</h2>
          {d.released.length === 0 ? <Empty title="No released slots" hint="Cancelled or rescheduled slots that are still in the future appear here so you can offer them to waiting patients." /> : (
            <div className="space-y-3">
              {d.released.slice(0, 5).map((s) => (
                <div key={`${s.doctorId}${s.date}${s.time}`} className="card p-4">
                  <p className="text-xs font-bold tracking-wide text-clinic-700">{fmtTime(s.time)} SLOT AVAILABLE</p>
                  <p className="text-sm text-ink-soft">{s.doctorName} · {dayLabel(s.date, meta.today)} · released by {s.reason === 'NO_SHOW' ? 'no-show' : s.reason.toLowerCase()}</p>
                  <p className="mt-2 text-sm"><span className="font-semibold">Waiting patients:</span> {s.candidates.length ? s.candidates.map((c) => c.token).join(', ') : 'none booked later — the slot is open for new bookings'}</p>
                  <button className="btn-primary btn-sm mt-3" disabled={!s.candidates.length} onClick={() => { setOffer(s); setChosen(s.candidates[0]?.appointmentId || ''); }}>Offer slot</button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <AiInsight />
      <section><h2 className="mb-3 text-lg font-bold">Last 7 days</h2><Charts data={d.analytics} /></section>

      <Modal open={!!offer} onClose={() => setOffer(null)} title="Offer released slot">
        {offer && <>
          <p className="mb-3 text-sm text-ink-soft">{offer.doctorName} · {dayLabel(offer.date, meta.today)} at {fmtTime(offer.time)}. Choose who gets this earlier slot:</p>
          <div className="space-y-2">
            {offer.candidates.map((c) => (
              <label key={c.appointmentId} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${chosen === c.appointmentId ? 'border-clinic-600 bg-clinic-50' : 'border-clinic-100'}`}>
                <input type="radio" name="cand" checked={chosen === c.appointmentId} onChange={() => setChosen(c.appointmentId)} />
                <span className="flex-1"><span className="font-semibold">{c.token} · {c.patientName}</span><span className="block text-xs text-ink-soft">currently {dayLabel(c.date, meta.today)} at {fmtTime(c.time)}</span></span>
              </label>
            ))}
          </div>
          <div className="mt-5 flex justify-end gap-2"><button className="btn-outline" onClick={() => setOffer(null)}>Close</button><button className="btn-primary" disabled={!chosen || busy} onClick={doOffer}>{busy ? 'Assigning…' : 'Assign slot'}</button></div>
        </>}
      </Modal>
      <Modal open={!!resch} onClose={() => setResch(null)} title="Reschedule late patient" wide>
        {resch && <>
          <p className="mb-4 text-sm text-ink-soft">Token {resch.token} · {resch.patient?.name} · {resch.doctor?.name}. Pick a new slot:</p>
          <SlotPicker doctorId={resch.doctorId} value={pick} onChange={setPick} />
          <div className="mt-5 flex justify-end gap-2"><button className="btn-outline" onClick={() => setResch(null)}>Close</button><button className="btn-primary" disabled={!pick.time || busy} onClick={() => resolve(resch, { action: 'reschedule', ...pick }, 'Late patient rescheduled')}>Confirm new time</button></div>
        </>}
      </Modal>
    </div>
  );
}
