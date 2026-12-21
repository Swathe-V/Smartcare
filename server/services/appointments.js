const { Appointment, SLOT_HOLDING } = require('../models/Appointment');
const cfg = require('../config');
const T = require('../utils/time');
const { HttpError } = require('../utils/http');

// Slot grid: working start -> end in steps of consultationDuration (the last slot must finish by "end").
const slotGrid = (doc) => {
  const out = [];
  const dur = doc.consultationDuration;
  for (let m = T.toMinutes(doc.workingHours.start); m + dur <= T.toMinutes(doc.workingHours.end); m += dur) out.push(T.fromMinutes(m));
  return out;
};
// Token = doctor letter + slot number, so token order always equals time order (A1, A2, A3 ...).
const tokenFor = (doc, time) => `${doc.tokenPrefix}${slotGrid(doc).indexOf(time) + 1}`;
const worksOn = (doc, date) => (doc.workingHours.days || []).includes(T.weekday(date));
const isFutureSlot = (date, time) => T.zonedEpoch(date, time) > Date.now() + cfg.MIN_LEAD * 60000;
const maxBookableDate = () => T.addDays(T.todayStr(), cfg.BOOKING_DAYS);

function assertBookableDate(date) {
  if (!T.isValidDate(date)) throw new HttpError(400, 'Invalid date. Use the format YYYY-MM-DD');
  const today = T.todayStr();
  if (date < today) throw new HttpError(400, 'You cannot book an appointment in the past');
  if (date > maxBookableDate()) throw new HttpError(400, `Appointments can be booked up to ${cfg.BOOKING_DAYS} days ahead (until ${T.fmtDateHuman(maxBookableDate())})`);
}

// Only genuinely bookable slots: on the doctor's working day, on the grid, not taken, not in the past.
async function availableSlots(doc, date) {
  assertBookableDate(date);
  if (!worksOn(doc, date)) return { working: false, slots: [] };
  const taken = new Set((await Appointment.find({ doctorId: doc._id, date, status: { $in: SLOT_HOLDING } }).select('time')).map((a) => a.time));
  return { working: true, slots: slotGrid(doc).filter((t) => !taken.has(t) && isFutureSlot(date, t)) };
}

async function createAppointment({ patientId, doctor, date, time, type = 'Normal', rescheduledFrom }) {
  assertBookableDate(date);
  if (!T.isValidTime(time)) throw new HttpError(400, 'Invalid time. Use the format HH:mm');
  if (!worksOn(doctor, date)) throw new HttpError(400, `${doctor.name} does not work on ${T.fmtDateHuman(date)}`);
  if (!slotGrid(doctor).includes(time)) throw new HttpError(400, `${T.fmt12(time)} is not a valid slot for ${doctor.name}`);
  if (!isFutureSlot(date, time)) throw new HttpError(400, `The ${T.fmt12(time)} slot has already passed. Please choose a later time`);
  const clash = await Appointment.findOne({ patientId, date, time, status: { $in: SLOT_HOLDING } });
  if (clash) throw new HttpError(409, 'You already have an appointment at this date and time');
  try {
    return await Appointment.create({
      patientId, doctorId: doctor._id, department: doctor.department, date, time,
      appointmentType: type, token: tokenFor(doctor, time), gracePeriod: cfg.GRACE, rescheduledFrom,
    });
  } catch (e) {
    if (e.code === 11000) throw new HttpError(409, 'This slot was just booked by someone else. Please pick another time');
    throw e;
  }
}

// Reschedule = old record kept as RESCHEDULED (slot released), new BOOKED record created.
async function moveAppointment(old, doctor, date, time) {
  const fresh = await createAppointment({ patientId: old.patientId, doctor, date, time, type: old.appointmentType, rescheduledFrom: old._id });
  old.status = 'RESCHEDULED';
  old.rescheduledTo = fresh._id;
  await old.save();
  return fresh;
}

// API shape with derived, time-correct fields.
function serialize(a) {
  const o = a.toObject ? a.toObject() : a;
  const d = o.doctorId && o.doctorId.name ? o.doctorId : null;
  const p = o.patientId && o.patientId.name ? o.patientId : null;
  const start = T.zonedEpoch(o.date, o.time);
  const now = Date.now();
  const deadline = start + o.gracePeriod * 60000;
  const inWindow = now >= start - cfg.CHECKIN_OPEN * 60000 && now <= deadline + cfg.LATE_WINDOW * 60000;
  return {
    id: o._id, token: o.token, date: o.date, time: o.time, status: o.status, appointmentType: o.appointmentType,
    department: o.department, gracePeriod: o.gracePeriod,
    doctorId: d ? d._id : o.doctorId,
    doctor: d ? { id: d._id, name: d.name, department: d.department, specialization: d.specialization, tokenPrefix: d.tokenPrefix } : undefined,
    patientId: p ? p._id : o.patientId,
    patient: p ? { id: p._id, name: p.name, email: p.email } : undefined,
    checkInOpensAt: T.fromMinutes(T.toMinutes(o.time) - cfg.CHECKIN_OPEN),
    checkInDeadline: T.fromMinutes(T.toMinutes(o.time) + o.gracePeriod),
    lateUntil: T.fromMinutes(T.toMinutes(o.time) + o.gracePeriod + cfg.LATE_WINDOW),
    canCheckIn: o.status === 'BOOKED' && o.date === T.todayStr() && inWindow,
    checkInWouldBeLate: now > deadline,
    checkInTime: o.checkInTime, arrivalTime: o.arrivalTime, consultationStart: o.consultationStart, consultationEnd: o.consultationEnd,
    rescheduledFrom: o.rescheduledFrom, rescheduledTo: o.rescheduledTo, createdAt: o.createdAt,
  };
}

module.exports = { slotGrid, tokenFor, worksOn, isFutureSlot, availableSlots, createAppointment, moveAppointment, serialize, maxBookableDate };
