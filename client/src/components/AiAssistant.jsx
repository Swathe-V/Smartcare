import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { useMeta } from '../context/AuthContext';
import { dayLabel, errMsg, fmtDate, fmtTime } from '../utils/format';

const EXAMPLES = ['I need a doctor for fever tomorrow morning', 'Skin rash, any afternoon this week', 'My child needs a check-up on Monday'];

// Extracts department / date / time preference from free text, then shows real available slots. No diagnosis.
export default function AiAssistant() {
  const nav = useNavigate();
  const meta = useMeta();
  const [text, setText] = useState('');
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = async (msg = text) => {
    if (!msg.trim()) return;
    setBusy(true); setErr(''); setRes(null);
    try { setRes((await api.post('/ai/appointment-assistant', { message: msg })).data); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="card p-5">
      <h2 className="text-lg font-bold">Find a slot by describing it</h2>
      <p className="mt-1 text-sm text-ink-soft">Tell us who you need and when. The assistant only picks a department, day and time of day. It does not give medical advice.</p>
      <div className="mt-3 flex gap-2">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} maxLength={300} placeholder="e.g. I need a doctor for fever tomorrow morning" aria-label="Describe the appointment you need" />
        <button className="btn-primary shrink-0" onClick={() => ask()} disabled={busy || !text.trim()}>{busy ? 'Searching…' : 'Find slots'}</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {EXAMPLES.map((x) => <button key={x} className="rounded-full bg-clinic-50 px-3 py-1 text-xs font-medium text-clinic-800 hover:bg-clinic-100" onClick={() => { setText(x); ask(x); }}>{x}</button>)}
      </div>
      {err && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      {res && (
        <div className="mt-4 border-t border-clinic-100 pt-4">
          <p className="text-sm"><span className="font-semibold">We understood:</span> {res.understood.department || 'department unclear'} · {dayLabel(res.understood.date, meta.today)} · {res.understood.preferredTime === 'any' ? 'any time' : res.understood.preferredTime}
            <span className="ml-2 rounded bg-clinic-50 px-1.5 py-0.5 text-[11px] text-ink-soft">{res.source === 'ai' ? 'AI-assisted' : 'keyword match'}</span></p>
          {res.note && <p className="mt-1 text-sm text-amber-800">{res.note}</p>}
          <div className="mt-3 space-y-3">
            {res.suggestions.map((s) => (
              <div key={`${s.doctorId}${s.date}`} className="rounded-lg border border-clinic-100 p-3">
                <p className="font-semibold">{s.doctorName} <span className="font-normal text-ink-soft">· {s.specialization}</span></p>
                <p className="mb-2 text-xs text-ink-soft">{fmtDate(s.date)}</p>
                <div className="flex flex-wrap gap-2">{s.slots.map((t) => <button key={t} className="btn-outline btn-sm" onClick={() => nav(`/book/${s.doctorId}?date=${s.date}&time=${t}`)}>{fmtTime(t)}</button>)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
