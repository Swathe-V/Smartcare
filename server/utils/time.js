// All dates are "YYYY-MM-DD" strings and all times "HH:mm" strings, expressed in the HOSPITAL timezone.
// We never use the server's local timezone, so results are identical on any machine.
const cfg = require('../config');
const pad = (n) => String(n).padStart(2, '0');

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: cfg.TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function partsAt(ms = Date.now()) {
  const p = {};
  for (const { type, value } of fmt.formatToParts(new Date(ms))) p[type] = value;
  return { date: `${p.year}-${p.month}-${p.day}`, y: +p.year, mo: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute, ss: +p.second };
}

const todayStr = () => partsAt().date;
const nowInfo = () => {
  const p = partsAt();
  return { date: p.date, time: `${pad(p.hh)}:${pad(p.mm)}`, minutes: p.hh * 60 + p.mm };
};

const isValidDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
const isValidTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const toMinutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMinutes = (n) => { const x = ((n % 1440) + 1440) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
const addDays = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const weekday = (s) => new Date(`${s}T00:00:00Z`).getUTCDay(); // 0 = Sunday

// Real instant (epoch ms) of a wall-clock date+time in the hospital timezone (DST-safe).
function zonedEpoch(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let ms = guess;
  for (let i = 0; i < 2; i++) {
    const p = partsAt(ms);
    ms -= Date.UTC(p.y, p.mo - 1, p.d, p.hh, p.mm, p.ss) - guess;
  }
  return ms;
}

const fmt12 = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`; };
const fmtDateHuman = (s) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(`${s}T00:00:00Z`));
const human = (date, time) => `${fmtDateHuman(date)} at ${fmt12(time)}`;

module.exports = { pad, partsAt, todayStr, nowInfo, isValidDate, isValidTime, toMinutes, fromMinutes, addDays, weekday, zonedEpoch, fmt12, fmtDateHuman, human };
