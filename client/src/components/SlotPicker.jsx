import { useEffect, useState } from 'react';
import api from '../api';
import { useMeta } from '../context/AuthContext';
import { addDays, dayLabel, errMsg, fmtDate, fmtTime } from '../utils/format';
import { Spinner } from './ui';

const GROUPS = [['Morning', 0, 720], ['Afternoon', 720, 1020], ['Evening', 1020, 1440]];
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);

// Date chips + only-available slots. Dates/times come from the server (hospital timezone).
export default function SlotPicker({ doctorId, value, onChange, refreshKey = 0 }) {
  const meta = useMeta();
  const [st, setSt] = useState({ loading: true, slots: [], working: true, error: '' });
  const [tick, setTick] = useState(0);
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 30000); return () => clearInterval(id); }, []);
  useEffect(() => {
    let alive = true;
    api.get(`/doctors/${doctorId}/slots`, { params: { date: value.date } })
      .then((r) => alive && setSt({ loading: false, slots: r.data.slots, working: r.data.working, error: '' }))
      .catch((e) => alive && setSt({ loading: false, slots: [], working: true, error: errMsg(e) }));
    return () => { alive = false; };
  }, [doctorId, value.date, refreshKey, tick]);
  useEffect(() => { if (value.time && !st.loading && !st.slots.includes(value.time)) onChange({ ...value, time: '' }); }, [st]); // eslint-disable-line

  const chips = Array.from({ length: 7 }, (_, i) => addDays(meta.today, i));
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {chips.map((d) => (
          <button key={d} type="button" onClick={() => onChange({ date: d, time: '' })} aria-pressed={value.date === d}
            className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${value.date === d ? 'border-clinic-600 bg-clinic-600 text-white' : 'border-clinic-200 bg-white hover:bg-clinic-50'}`}>{dayLabel(d, meta.today)}</button>
        ))}
        <input type="date" className="input !w-auto" value={value.date} min={meta.today} max={meta.maxDate} aria-label="Pick another date"
          onChange={(e) => e.target.value && onChange({ date: e.target.value, time: '' })} />
      </div>
      <p className="mb-3 text-sm font-medium">{fmtDate(value.date)}</p>
      {st.loading ? <Spinner label="Checking availability…" /> : st.error ? <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{st.error}</p>
        : !st.working ? <p className="rounded-lg bg-clinic-50 p-4 text-sm text-ink-soft">The doctor does not work on this day. Pick another date.</p>
        : !st.slots.length ? <p className="rounded-lg bg-clinic-50 p-4 text-sm text-ink-soft">No free slots left on this day. Try another date.</p>
        : GROUPS.map(([name, lo, hi]) => {
          const list = st.slots.filter((t) => mins(t) >= lo && mins(t) < hi);
          return list.length ? (
            <div key={name} className="mb-3">
              <p className="mb-1.5 text-xs font-semibold text-ink-soft">{name}</p>
              <div className="flex flex-wrap gap-2">
                {list.map((t) => (
                  <button key={t} type="button" onClick={() => onChange({ ...value, time: t })} aria-pressed={value.time === t}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${value.time === t ? 'border-clinic-600 bg-clinic-600 text-white' : 'border-clinic-200 bg-white hover:border-clinic-600'}`}>{fmtTime(t)}</button>
                ))}
              </div>
            </div>
          ) : null;
        })}
    </div>
  );
}
