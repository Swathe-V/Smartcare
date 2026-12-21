const { Appointment } = require('../models/Appointment');
const T = require('../utils/time');
const { notify } = require('../utils/notify');

const key = (a) => (a.queueKey != null ? a.queueKey : T.zonedEpoch(a.date, a.time));
const byQueue = (a, b) => key(a) - key(b) || a.time.localeCompare(b.time);

// Average consultation: real average of today's completed consultations (>=3 samples), else the doctor's slot length.
function avgConsultation(appts, doctor) {
  const mins = appts
    .filter((a) => a.status === 'COMPLETED' && a.consultationStart && a.consultationEnd)
    .map((a) => (a.consultationEnd - a.consultationStart) / 60000)
    .filter((m) => m > 0.5 && m < 180);
  return mins.length >= 3 ? Math.max(1, Math.round(mins.reduce((s, x) => s + x, 0) / mins.length)) : doctor.consultationDuration;
}

// Queue model:
//   IN_CONSULTATION / WAITING(called by doctor)  => the "active" patient (now serving)
//   CHECKED_IN                                   => patients in the waiting line
// Estimated wait = patients ahead x average consultation, where "ahead" = people waiting in front + the active patient.
async function buildQueue(doctor, { names = false, date = T.todayStr() } = {}) {
  const appts = await Appointment.find({ doctorId: doctor._id, date }).populate('patientId', 'name').sort({ time: 1 });
  const active = appts.find((a) => a.status === 'IN_CONSULTATION') || appts.find((a) => a.status === 'WAITING') || null;
  const waiting = appts.filter((a) => a.status === 'CHECKED_IN').sort(byQueue);
  const avg = avgConsultation(appts, doctor);
  const lead = active ? 1 : 0;
  const item = (a, extra = {}) => ({
    id: a._id, token: a.token, time: a.time, status: a.status,
    ...(names ? { patientName: a.patientId ? a.patientId.name : 'Unknown', appointmentType: a.appointmentType, checkInTime: a.checkInTime } : {}),
    ...extra,
  });
  const count = (s) => appts.filter((a) => a.status === s).length;
  return {
    doctor: { id: doctor._id, name: doctor.name, department: doctor.department, tokenPrefix: doctor.tokenPrefix, consultationDuration: doctor.consultationDuration },
    date, now: T.nowInfo(), avgConsultation: avg,
    nowServing: active ? active.token : null,
    activeStatus: active ? active.status : null,
    active: active ? item(active) : null,
    queue: waiting.map((a, i) => item(a, { position: i + 1, patientsAhead: i + lead, estimatedWait: (i + lead) * avg })),
    upcoming: appts.filter((a) => a.status === 'BOOKED').map((a) => item(a)),
    late: appts.filter((a) => a.status === 'LATE').map((a) => item(a)),
    counts: {
      total: appts.filter((a) => a.status !== 'RESCHEDULED').length, booked: count('BOOKED'), waiting: waiting.length + (active && active.status === 'WAITING' ? 1 : 0),
      inConsultation: count('IN_CONSULTATION'), completed: count('COMPLETED'), late: count('LATE'), noShow: count('NO_SHOW'), cancelled: count('CANCELLED'),
    },
    appointments: names ? appts.filter((a) => a.status !== 'RESCHEDULED').map((a) => item(a)) : undefined,
  };
}

// Doctor is ready => next patient in line becomes WAITING (called). No-op if someone is already active.
async function callNext(doctor, date = T.todayStr(), excludeId = null) {
  const busy = await Appointment.exists({ doctorId: doctor._id, date, status: { $in: ['IN_CONSULTATION', 'WAITING'] } });
  if (busy) return null;
  const list = (await Appointment.find({ doctorId: doctor._id, date, status: 'CHECKED_IN' }))
    .filter((a) => !excludeId || String(a._id) !== String(excludeId)).sort(byQueue);
  const next = list[0];
  if (!next) return null;
  next.status = 'WAITING';
  await next.save();
  await notify(next.patientId, 'Doctor ready', `${doctor.name} is ready to see you now (token ${next.token}). Please proceed to the consultation room.`);
  return next;
}

// Push to the back of the current waiting line.
async function pushToBack(appt) {
  const others = await Appointment.find({ doctorId: appt.doctorId, date: appt.date, status: 'CHECKED_IN', _id: { $ne: appt._id } });
  appt.queueKey = Math.max(key(appt), ...others.map(key)) + 1;
}

module.exports = { buildQueue, callNext, pushToBack, avgConsultation, queueKey: key };
