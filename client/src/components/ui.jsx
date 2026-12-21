import { useEffect, useState } from 'react';

export const STATUS = {
  BOOKED: ['Booked', 'bg-sky-50 text-sky-800 ring-sky-200'],
  CHECKED_IN: ['Checked in', 'bg-teal-50 text-teal-800 ring-teal-200'],
  WAITING: ['Called', 'bg-amber-50 text-amber-800 ring-amber-300'],
  IN_CONSULTATION: ['In consultation', 'bg-indigo-50 text-indigo-800 ring-indigo-200'],
  COMPLETED: ['Completed', 'bg-emerald-50 text-emerald-800 ring-emerald-200'],
  CANCELLED: ['Cancelled', 'bg-slate-100 text-slate-600 ring-slate-200'],
  RESCHEDULED: ['Rescheduled', 'bg-slate-100 text-slate-600 ring-slate-200'],
  LATE: ['Late', 'bg-orange-50 text-orange-800 ring-orange-300'],
  NO_SHOW: ['No-show', 'bg-rose-50 text-rose-700 ring-rose-200'],
};
export const StatusBadge = ({ status }) => {
  const [label, cls] = STATUS[status] || [status, 'bg-slate-100 text-slate-600 ring-slate-200'];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}>{label}</span>;
};

export const Spinner = ({ label = 'Loading…' }) => (
  <div className="flex items-center justify-center gap-3 py-14 text-sm text-ink-soft" role="status">
    <span className="h-5 w-5 animate-spin rounded-full border-2 border-clinic-200 border-t-clinic-600" />{label}
  </div>
);

export const Empty = ({ title, hint, action }) => (
  <div className="rounded-xl border border-dashed border-clinic-200 bg-white/60 px-6 py-10 text-center">
    <p className="font-semibold">{title}</p>
    {hint && <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">{hint}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorNote = ({ children }) => children ? <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{children}</div> : null;

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>{subtitle && <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>}</div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const Stat = ({ label, value, tone = 'text-ink', sub }) => (
  <div className="card px-4 py-3.5">
    <p className="text-xs font-medium text-ink-soft">{label}</p>
    <p className={`mt-1 text-2xl font-extrabold ${tone}`}>{value}</p>
    {sub && <p className="text-xs text-ink-soft">{sub}</p>}
  </div>
);

export function Modal({ open, title, onClose, children, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="rounded p-1 text-ink-soft hover:bg-clinic-50" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// const [confirm, dialog] = useConfirm();  if (await confirm({title, message, confirmLabel, danger})) ...
export function useConfirm() {
  const [s, setS] = useState(null);
  const confirm = (opts) => new Promise((res) => setS({ ...opts, res }));
  const close = (v) => { s.res(v); setS(null); };
  const dialog = s && (
    <Modal open title={s.title} onClose={() => close(false)}>
      <p className="text-sm text-ink-soft">{s.message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-outline" onClick={() => close(false)}>{s.cancelLabel || 'Keep it'}</button>
        <button className={s.danger ? 'btn-danger' : 'btn-primary'} onClick={() => close(true)}>{s.confirmLabel || 'Confirm'}</button>
      </div>
    </Modal>
  );
  return [confirm, dialog];
}

export const Avatar = ({ name, size = 'h-11 w-11' }) => {
  const t = name.replace(/^Dr\.?\s*/i, '').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return <span className={`grid ${size} shrink-0 place-items-center rounded-full bg-clinic-100 text-sm font-bold text-clinic-800`}>{t}</span>;
};
