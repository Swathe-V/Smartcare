export const pad = (n) => String(n).padStart(2, '0');
export const fmtTime = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`; };
export const fmtDate = (d, opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', ...opts }).format(new Date(`${d}T00:00:00Z`));
export const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
export const dayLabel = (d, today) => (d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : fmtDate(d, { year: undefined }));
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const timeAgo = (iso) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
export const errMsg = (e) => e?.response?.data?.message || e?.message || 'Something went wrong';
export const initials = (name = '') => name.replace(/^Dr\.?\s*/i, '').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const ACTIVE = ['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'LATE'];
export const apptCode = (id = '') => `SC-${String(id).slice(-6).toUpperCase()}`;
export const daysText = (days = []) => {
  const s = [...days].sort((a, b) => a - b).join('');
  if (s === '0123456') return 'Every day';
  if (s === '123456') return 'Mon – Sat';
  if (s === '12345') return 'Mon – Fri';
  return days.slice().sort((a, b) => a - b).map((d) => DAYS[d]).join(', ');
};
