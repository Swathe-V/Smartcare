const router = require('express').Router();
const mongoose = require('mongoose');
const { Appointment } = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const { auth, requireRole } = require('../middleware/auth');
const { HttpError, wrap } = require('../utils/http');
const { buildQueue, callNext, pushToBack } = require('../services/queue');
const { notify, notifyAdmins } = require('../utils/notify');
const T = require('../utils/time');

const staff = requireRole('doctor', 'admin');
const ownsDoctor = (user, doctor) => user.role === 'admin' || String(doctor.userId) === String(user._id);
const getDoctor = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
  const d = await Doctor.findById(id);
  if (!d) throw new HttpError(404, 'Doctor not found');
  return d;
};
const loadAppt = async (req) => {
  if (!mongoose.isValidObjectId(req.params.appointmentId)) throw new HttpError(400, 'Invalid id');
  const a = await Appointment.findById(req.params.appointmentId);
  if (!a) throw new HttpError(404, 'Appointment not found');
  const doctor = await getDoctor(a.doctorId);
  if (!ownsDoctor(req.user, doctor)) throw new HttpError(403, 'This patient is not in your queue');
  return { a, doctor };
};
const bad = (a, action) => new HttpError(400, `Cannot ${action}: appointment is ${a.status.replace('_', ' ').toLowerCase()}`);
const reply = async (res, doctor, date) => res.json(await buildQueue(doctor, { names: true, date }));

// Live queue. Patients see tokens only; the doctor and admin also see names.
router.get('/:doctorId', auth, wrap(async (req, res) => {
  const doctor = await getDoctor(req.params.doctorId);
  const names = req.user.role === 'admin' || (req.user.role === 'doctor' && ownsDoctor(req.user, doctor));
  res.json(await buildQueue(doctor, { names }));
}));

router.put('/:doctorId/next', auth, staff, wrap(async (req, res) => {
  const doctor = await getDoctor(req.params.doctorId);
  if (!ownsDoctor(req.user, doctor)) throw new HttpError(403, 'Not your queue');
  const today = T.todayStr();
  const active = await Appointment.findOne({ doctorId: doctor._id, date: today, status: { $in: ['IN_CONSULTATION', 'WAITING'] } });
  if (active) throw new HttpError(409, active.status === 'WAITING' ? `Token ${active.token} is already called — start the consultation` : `Complete the consultation for token ${active.token} first`);
  const next = await callNext(doctor, today);
  if (!next) throw new HttpError(404, 'No checked-in patients are waiting');
  await reply(res, doctor, today);
}));

router.put('/:appointmentId/start', auth, staff, wrap(async (req, res) => {
  const { a, doctor } = await loadAppt(req);
  if (a.status !== 'WAITING') throw bad(a, 'start consultation (call the patient first)');
  a.status = 'IN_CONSULTATION';
  a.consultationStart = new Date();
  await a.save();
  await reply(res, doctor, a.date);
}));

router.put('/:appointmentId/complete', auth, staff, wrap(async (req, res) => {
  const { a, doctor } = await loadAppt(req);
  if (a.status !== 'IN_CONSULTATION') throw bad(a, 'complete');
  a.status = 'COMPLETED';
  a.consultationEnd = new Date();
  await a.save();
  await notify(a.patientId, 'Consultation completed', `Your consultation with ${doctor.name} is complete. Thank you for visiting.`);
  await callNext(doctor, a.date); // next patient becomes active automatically
  await reply(res, doctor, a.date);
}));

router.put('/:appointmentId/skip', auth, staff, wrap(async (req, res) => {
  const { a, doctor } = await loadAppt(req);
  if (!['WAITING', 'CHECKED_IN'].includes(a.status)) throw bad(a, 'skip');
  const wasCalled = a.status === 'WAITING';
  await pushToBack(a);
  a.status = 'CHECKED_IN';
  await a.save();
  await notify(a.patientId, 'Your turn was skipped', `Token ${a.token} was moved to the back of the queue. Please stay nearby.`);
  if (wasCalled) await callNext(doctor, a.date, a._id);
  await reply(res, doctor, a.date);
}));

router.put('/:appointmentId/no-show', auth, staff, wrap(async (req, res) => {
  const { a, doctor } = await loadAppt(req);
  if (!['BOOKED', 'CHECKED_IN', 'WAITING', 'LATE'].includes(a.status)) throw bad(a, 'mark as no-show');
  if (a.status === 'BOOKED' && Date.now() < T.zonedEpoch(a.date, a.time)) throw new HttpError(400, `The ${T.fmt12(a.time)} slot has not started yet, so it cannot be a no-show`);
  const wasCalled = a.status === 'WAITING';
  a.status = 'NO_SHOW'; // record is kept for analytics; slot is released
  await a.save();
  await notify(a.patientId, 'Marked as no-show', `You were marked as a no-show for ${T.human(a.date, a.time)} (token ${a.token}). You can book a new appointment any time.`);
  await notifyAdmins('No-show recorded', `Token ${a.token} with ${doctor.name} was marked as a no-show. Slot released.`);
  if (wasCalled) await callNext(doctor, a.date);
  await reply(res, doctor, a.date);
}));

router.put('/:appointmentId/late', auth, staff, wrap(async (req, res) => {
  const { a, doctor } = await loadAppt(req);
  if (a.status !== 'BOOKED') throw bad(a, 'mark as late');
  if (Date.now() < T.zonedEpoch(a.date, a.time)) throw new HttpError(400, 'The slot has not started yet, so the patient cannot be late');
  a.status = 'LATE';
  a.arrivalTime = new Date();
  await a.save();
  await notify(a.patientId, 'Marked as late', 'You arrived after your slot. Reception will help you rejoin the queue, reschedule or cancel.');
  await notifyAdmins('Late arrival', `Token ${a.token} for ${doctor.name} is late. Choose: rejoin queue, reschedule or cancel.`);
  await reply(res, doctor, a.date);
}));

module.exports = router;
