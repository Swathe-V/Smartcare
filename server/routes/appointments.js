const router = require('express').Router();
const mongoose = require('mongoose');
const { Appointment } = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const { auth, requireRole } = require('../middleware/auth');
const { HttpError, wrap } = require('../utils/http');
const { createAppointment, moveAppointment, serialize, isFutureSlot } = require('../services/appointments');
const { callNext } = require('../services/queue');
const { notify, notifyAdmins } = require('../utils/notify');
const cfg = require('../config');
const T = require('../utils/time');

const POP = { path: 'doctorId', select: 'name department specialization tokenPrefix userId workingHours consultationDuration' };
const load = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid appointment id');
  const a = await Appointment.findById(id).populate(POP);
  if (!a) throw new HttpError(404, 'Appointment not found');
  return a;
};
const isOwnerOrAdmin = (req, a) => req.user.role === 'admin' || String(a.patientId) === String(req.user._id);
const assertOwnerOrAdmin = (req, a) => { if (!isOwnerOrAdmin(req, a)) throw new HttpError(403, 'This is not your appointment'); };

router.post('/', auth, requireRole('patient'), wrap(async (req, res) => {
  const { doctorId, date, time, appointmentType = 'Normal' } = req.body;
  if (!mongoose.isValidObjectId(doctorId)) throw new HttpError(400, 'Select a doctor');
  if (!['Normal', 'Follow-up'].includes(appointmentType)) throw new HttpError(400, 'Appointment type must be Normal or Follow-up');
  const doctor = await Doctor.findById(doctorId);
  if (!doctor) throw new HttpError(404, 'Doctor not found');
  const appt = await createAppointment({ patientId: req.user._id, doctor, date, time, type: appointmentType });
  await notify(req.user._id, 'Appointment booked', `Your appointment with ${doctor.name} is confirmed for ${T.human(date, time)}. Your token is ${appt.token}.`);
  res.status(201).json(serialize(await Appointment.findById(appt._id).populate(POP)));
}));

router.get('/my', auth, requireRole('patient'), wrap(async (req, res) => {
  const list = await Appointment.find({ patientId: req.user._id }).populate(POP).sort({ date: -1, time: -1 });
  res.json(list.map(serialize));
}));

router.get('/:id', auth, wrap(async (req, res) => {
  const a = await load(req.params.id);
  const isDoctor = req.user.role === 'doctor' && a.doctorId && String(a.doctorId.userId) === String(req.user._id);
  if (!isOwnerOrAdmin(req, a) && !isDoctor) throw new HttpError(403, 'You do not have access to this appointment');
  res.json(serialize(a));
}));

router.put('/:id/cancel', auth, requireRole('patient', 'admin'), wrap(async (req, res) => {
  const a = await load(req.params.id);
  assertOwnerOrAdmin(req, a);
  if (!['BOOKED', 'CHECKED_IN', 'WAITING', 'LATE'].includes(a.status)) throw new HttpError(400, `An appointment that is ${a.status.replace('_', ' ').toLowerCase()} cannot be cancelled`);
  const wasCalled = a.status === 'WAITING';
  a.status = 'CANCELLED';
  await a.save();
  await notify(a.patientId, 'Appointment cancelled', `Your appointment on ${T.human(a.date, a.time)} (token ${a.token}) was cancelled.`);
  if (isFutureSlot(a.date, a.time)) await notifyAdmins('Slot available', `${T.fmt12(a.time)} on ${T.fmtDateHuman(a.date)} with ${a.doctorId.name} is free after a cancellation.`);
  if (wasCalled) await callNext(a.doctorId, a.date);
  res.json(serialize(a));
}));

router.put('/:id/reschedule', auth, requireRole('patient', 'admin'), wrap(async (req, res) => {
  const a = await load(req.params.id);
  assertOwnerOrAdmin(req, a);
  if (!['BOOKED', 'CHECKED_IN', 'LATE'].includes(a.status)) throw new HttpError(400, `An appointment that is ${a.status.replace('_', ' ').toLowerCase()} cannot be rescheduled`);
  const { date, time } = req.body;
  if (date === a.date && time === a.time) throw new HttpError(400, 'Choose a different date or time');
  const doctor = a.doctorId;
  const fresh = await moveAppointment(a, doctor, date, time);
  await notify(a.patientId, 'Appointment rescheduled', `Your appointment moved from ${T.human(a.date, a.time)} to ${T.human(date, time)} with ${doctor.name}. New token: ${fresh.token}.`);
  if (isFutureSlot(a.date, a.time)) await notifyAdmins('Slot available', `${T.fmt12(a.time)} on ${T.fmtDateHuman(a.date)} with ${doctor.name} is free after a reschedule.`);
  res.json(serialize(await Appointment.findById(fresh._id).populate(POP)));
}));

router.put('/:id/check-in', auth, requireRole('patient'), wrap(async (req, res) => {
  const a = await load(req.params.id);
  assertOwnerOrAdmin(req, a);
  if (a.status !== 'BOOKED') throw new HttpError(400, `You cannot check in — this appointment is ${a.status.replace('_', ' ').toLowerCase()}`);
  if (a.date !== T.todayStr()) throw new HttpError(400, `Check-in is only possible on the day of the appointment (${T.fmtDateHuman(a.date)})`);
  const start = T.zonedEpoch(a.date, a.time);
  const now = Date.now();
  const deadline = start + a.gracePeriod * 60000;
  if (now < start - cfg.CHECKIN_OPEN * 60000) throw new HttpError(400, `Check-in opens at ${T.fmt12(T.fromMinutes(T.toMinutes(a.time) - cfg.CHECKIN_OPEN))}`);
  if (now > deadline + cfg.LATE_WINDOW * 60000) {
    a.status = 'NO_SHOW';
    await a.save();
    throw new HttpError(400, 'The check-in window has closed and this appointment was marked as a no-show');
  }
  a.arrivalTime = new Date(now);
  a.checkInTime = new Date(now);
  if (now <= deadline) {
    a.status = 'CHECKED_IN';
    a.queueKey = start;
    await a.save();
    await notify(a.patientId, 'Checked in', `You are in the queue for ${a.doctorId.name} (token ${a.token}). Track your position under Live Queue.`);
  } else {
    a.status = 'LATE';
    await a.save();
    await notify(a.patientId, 'Marked as late', `You arrived after the ${a.gracePeriod}-minute grace period. Reception will decide whether to rejoin the queue, reschedule or cancel.`);
    await notifyAdmins('Late arrival', `Token ${a.token} arrived late for ${T.fmt12(a.time)} with ${a.doctorId.name}. Choose: rejoin queue, reschedule or cancel.`);
  }
  res.json(serialize(await Appointment.findById(a._id).populate(POP)));
}));

module.exports = router;
