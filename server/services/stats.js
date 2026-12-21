const { Appointment } = require('../models/Appointment');
const T = require('../utils/time');

const waitMinutes = (a) => (a.checkInTime && a.consultationStart ? Math.max(0, (a.consultationStart - a.checkInTime) / 60000) : null);
const avg = (arr) => (arr.length ? Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10 : 0);
const counted = (list) => list.filter((a) => a.status !== 'RESCHEDULED'); // rescheduled records are superseded by a new booking

async function todaySummary() {
  const date = T.todayStr();
  const list = counted(await Appointment.find({ date }));
  const c = (...s) => list.filter((a) => s.includes(a.status)).length;
  return {
    date, total: list.length, waiting: c('CHECKED_IN', 'WAITING'), inConsultation: c('IN_CONSULTATION'), completed: c('COMPLETED'),
    cancelled: c('CANCELLED'), noShows: c('NO_SHOW'), late: c('LATE'), booked: c('BOOKED'),
    avgWaitingTime: avg(list.map(waitMinutes).filter((x) => x !== null)),
  };
}

async function analytics(days = 7) {
  const to = T.todayStr();
  const from = T.addDays(to, -(days - 1));
  const list = counted(await Appointment.find({ date: { $gte: from, $lte: to } }));
  const dates = Array.from({ length: days }, (_, i) => T.addDays(from, i));
  const waits = (l) => l.map(waitMinutes).filter((x) => x !== null);

  const daily = dates.map((d) => {
    const l = list.filter((a) => a.date === d);
    return {
      date: d, label: T.fmtDateHuman(d).replace(/,? \d{4}$/, '').replace(/^\w+,? /, ''), total: l.length,
      completed: l.filter((a) => a.status === 'COMPLETED').length, cancelled: l.filter((a) => a.status === 'CANCELLED').length,
      noShow: l.filter((a) => a.status === 'NO_SHOW').length, avgWait: avg(waits(l)),
    };
  });
  const depts = [...new Set(list.map((a) => a.department))];
  const byDepartment = depts.map((department) => {
    const l = list.filter((a) => a.department === department);
    return { department, count: l.length, noShow: l.filter((a) => a.status === 'NO_SHOW').length, avgWait: avg(waits(l)) };
  }).sort((a, b) => b.count - a.count);
  const hourly = {};
  list.filter((a) => a.status !== 'CANCELLED').forEach((a) => { const h = a.time.slice(0, 2); hourly[h] = (hourly[h] || 0) + 1; });
  const totals = {
    appointments: list.length, completed: list.filter((a) => a.status === 'COMPLETED').length,
    noShow: list.filter((a) => a.status === 'NO_SHOW').length, cancelled: list.filter((a) => a.status === 'CANCELLED').length,
    late: list.filter((a) => a.status === 'LATE').length, avgWait: avg(waits(list)),
  };
  totals.noShowRate = totals.appointments ? Math.round((totals.noShow / totals.appointments) * 100) : 0;
  return { range: { from, to, days }, totals, daily, byDepartment, hourly: Object.entries(hourly).sort().map(([hour, count]) => ({ hour: `${hour}:00`, count })) };
}

module.exports = { todaySummary, analytics, waitMinutes };
