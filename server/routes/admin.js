const router = require('express').Router();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { Appointment, SLOT_HOLDING, STATUS } = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const { auth, requireRole } = require('../middleware/auth');
const { HttpError, wrap } = require('../utils/http');
const { slotGrid, serialize, moveAppointment, isFutureSlot } = require('../services/appointments');
const { buildQueue, pushToBack } = require('../services/queue');
const { todaySummary, analytics } = require('../services/stats');
const { notify } = require('../utils/notify');
const T = require('../utils/time');

router.use(auth, requireRole('admin'));
const POP = { path: 'doctorId', select: 'name department specialization tokenPrefix consultationDuration workingHours userId' };
const PAT = { path: 'patientId', select: 'name email' };

// ---------- released slots (cancellations / no-shows / reschedules) that can still be offered ----------
async function releasedSlots() {
  const today = T.todayStr();
  const released = await Appointment.find({ status: { $in: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] }, date: { $gte: today } }).populate('doctorId', 'name department').sort({ date: 1, time: 1 });
  const held = new Set((await Appointment.find({ status: { $in: SLOT_HOLDING }, date: { $gte: today } }).select('doctorId date time')).map((a) => `${a.doctorId}_${a.date}_${a.time}`));
  const seen = new Set();
  const out = [];
  for (const a of released) {
    if (!a.doctorId) continue;
    const k = `${a.doctorId._id}_${a.date}_${a.time}`;
    if (seen.has(k) || held.has(k) || !isFutureSlot(a.date, a.time)) continue; // still-future, still-free slots only
    seen.add(k);
    const candidates = await Appointment.find({ doctorId: a.doctorId._id, status: 'BOOKED', $or: [{ date: a.date, time: { $gt: a.time } }, { date: { $gt: a.date } }] })
      .populate('patientId', 'name').sort({ date: 1, time: 1 }).limit(5);
    out.push({
      doctorId: a.doctorId._id, doctorName: a.doctorId.name, department: a.department, date: a.date, time: a.time, reason: a.status,
      candidates: candidates.map((c) => ({ appointmentId: c._id, token: c.token, patientName: c.patientId ? c.patientId.name : 'Unknown', date: c.date, time: c.time })),
    });
    if (out.length >= 12) break;
  }
  return out;
}

router.get('/dashboard', wrap(async (req, res) => {
  const late = await Appointment.find({ status: 'LATE', date: T.todayStr() }).populate(POP).populate(PAT).sort({ time: 1 });
  res.json({
    today: await todaySummary(), now: T.nowInfo(), released: await releasedSlots(),
    lateArrivals: late.map(serialize), analytics: await analytics(7),
  });
}));
router.get('/analytics', wrap(async (req, res) => res.json(await analytics(Math.min(Math.max(+req.query.days || 7, 1), 30)))));
router.get('/released-slots', wrap(async (req, res) => res.json(await releasedSlots())));

router.get('/appointments', wrap(async (req, res) => {
  const q = {};
  if (req.query.date && req.query.date !== 'all') {
    if (!T.isValidDate(req.query.date)) throw new HttpError(400, 'Invalid date');
    q.date = req.query.date;
  }
  if (req.query.status && STATUS.includes(req.query.status)) q.status = req.query.status;
  if (req.query.doctorId && mongoose.isValidObjectId(req.query.doctorId)) q.doctorId = req.query.doctorId;
  const list = await Appointment.find(q).populate(POP).populate(PAT).sort({ date: -1, time: 1 }).limit(300);
  res.json(list.map(serialize));
}));

router.get('/queues', wrap(async (req, res) => {
  const doctors = await Doctor.find().sort({ department: 1, name: 1 });
  res.json(await Promise.all(doctors.map((d) => buildQueue(d, { names: true }))));
}));

// ---------- late arrival decision: rejoin / reschedule / cancel (a human decides, never the AI) ----------
router.put('/late/:id/resolve', wrap(async (req, res) => {
  const a = await Appointment.findById(req.params.id).populate(POP);
  if (!a) throw new HttpError(404, 'Appointment not found');
  if (a.status !== 'LATE') throw new HttpError(400, 'Only late arrivals can be resolved here');
  const { action, date, time } = req.body;
  if (action === 'rejoin') {
    await pushToBack(a); // behind everyone currently waiting
    a.status = 'CHECKED_IN';
    await a.save();
    await notify(a.patientId, 'Back in the queue', `You have rejoined the queue for ${a.doctorId.name} (token ${a.token}) behind the patients already waiting.`);
  } else if (action === 'reschedule') {
    const fresh = await moveAppointment(a, a.doctorId, date, time);
    await notify(a.patientId, 'Appointment rescheduled', `Your late appointment was moved to ${T.human(date, time)} (token ${fresh.token}).`);
  } else if (action === 'cancel') {
    a.status = 'CANCELLED';
    await a.save();
    await notify(a.patientId, 'Appointment cancelled', `Your appointment on ${T.human(a.date, a.time)} was cancelled after your late arrival.`);
  } else throw new HttpError(400, 'Action must be rejoin, reschedule or cancel');
  res.json({ ok: true });
}));

// ---------- slot reallocation: move a later-booked patient into a released slot ----------
router.put('/reallocate-slot', wrap(async (req, res) => {
  const { doctorId, date, time, appointmentId } = req.body;
  const doctor = mongoose.isValidObjectId(doctorId) && (await Doctor.findById(doctorId));
  const appt = mongoose.isValidObjectId(appointmentId) && (await Appointment.findById(appointmentId));
  if (!doctor || !appt) throw new HttpError(404, 'Doctor or appointment not found');
  if (String(appt.doctorId) !== String(doctor._id)) throw new HttpError(400, 'The patient must be booked with the same doctor');
  if (appt.status !== 'BOOKED') throw new HttpError(400, 'Only patients with a booked appointment can be moved');
  if (`${date} ${time}` >= `${appt.date} ${appt.time}`) throw new HttpError(400, 'Choose a patient who is booked later than this slot');
  const old = { date: appt.date, time: appt.time };
  const fresh = await moveAppointment(appt, doctor, date, time); // validates: future, on grid, free, no clash
  await notify(appt.patientId, 'Slot available', `An earlier slot opened up! You have been moved from ${T.human(old.date, old.time)} to ${T.human(date, time)} with ${doctor.name}. New token: ${fresh.token}.`);
  res.json({ ok: true, appointment: serialize(await Appointment.findById(fresh._id).populate(POP).populate(PAT)) });
}));

// ---------- doctor management ----------
const activeFuture = (doctorId) => Appointment.countDocuments({ doctorId, date: { $gte: T.todayStr() }, status: { $in: ['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'LATE'] } });

function readDoctor(b, partial = false) {
  const out = {};
  const need = (k, msg) => { if (!partial && !b[k]) throw new HttpError(400, msg); };
  need('name', 'Doctor name is required'); need('department', 'Department is required');
  if (b.name) out.name = String(b.name).trim();
  if (b.department) out.department = String(b.department).trim();
  if (b.specialization !== undefined) out.specialization = String(b.specialization).trim();
  const h = b.workingHours;
  if (!partial && !h) throw new HttpError(400, 'Working hours are required');
  if (h) {
    if (!T.isValidTime(h.start) || !T.isValidTime(h.end) || T.toMinutes(h.start) >= T.toMinutes(h.end)) throw new HttpError(400, 'Working hours must be valid, and the start time must be before the end time');
    const days = [...new Set((h.days || []).map(Number))].filter((d) => d >= 0 && d <= 6);
    if (!days.length) throw new HttpError(400, 'Select at least one working day');
    out.workingHours = { start: h.start, end: h.end, days };
  }
  if (b.consultationDuration !== undefined || !partial) {
    const d = Number(b.consultationDuration);
    if (!Number.isInteger(d) || d < 5 || d > 120) throw new HttpError(400, 'Appointment duration must be between 5 and 120 minutes');
    out.consultationDuration = d;
  }
  return out;
}
const hasSlots = (d) => slotGrid(d).length > 0;

router.post('/doctors', wrap(async (req, res) => {
  const data = readDoctor(req.body);
  const { email, password } = req.body;
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'A valid login email is required');
  if (!password || String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  if (await User.findOne({ email: email.toLowerCase() })) throw new HttpError(409, 'That email is already registered');
  if (!hasSlots(data)) throw new HttpError(400, 'Working hours are too short for this appointment duration');
  const used = new Set((await Doctor.find().select('tokenPrefix')).map((d) => d.tokenPrefix));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const tokenPrefix = letters.find((l) => !used.has(l)) || `X${used.size}`;
  const user = await User.create({ name: data.name, email, password: await bcrypt.hash(password, 10), role: 'doctor' });
  const doctor = await Doctor.create({ ...data, userId: user._id, tokenPrefix });
  res.status(201).json(doctor);
}));

router.put('/doctors/:id', wrap(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new HttpError(404, 'Doctor not found');
  const data = readDoctor(req.body, true);
  const scheduleChanged = (data.workingHours && JSON.stringify(data.workingHours) !== JSON.stringify(doctor.workingHours.toObject())) ||
    (data.consultationDuration && data.consultationDuration !== doctor.consultationDuration);
  if (scheduleChanged && (await activeFuture(doctor._id))) throw new HttpError(409, 'This doctor has upcoming appointments. Move or cancel them before changing working hours or duration.');
  Object.assign(doctor, data);
  if (!hasSlots(doctor)) throw new HttpError(400, 'Working hours are too short for this appointment duration');
  await doctor.save();
  const userUpdate = { name: doctor.name };
  if (req.body.password) userUpdate.password = await bcrypt.hash(String(req.body.password), 10);
  await User.updateOne({ _id: doctor.userId }, userUpdate);
  if (data.department || data.name) await Appointment.updateMany({ doctorId: doctor._id }, { department: doctor.department });
  res.json(doctor);
}));

router.delete('/doctors/:id', wrap(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new HttpError(404, 'Doctor not found');
  if (await activeFuture(doctor._id)) throw new HttpError(409, 'This doctor has upcoming appointments. Move or cancel them first.');
  await User.deleteOne({ _id: doctor.userId });
  await doctor.deleteOne();
  res.json({ ok: true });
}));

// ---------- departments (derived from doctors — no extra collection) ----------
router.get('/departments', wrap(async (req, res) => {
  const rows = await Doctor.aggregate([{ $group: { _id: '$department', doctors: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
  res.json(rows.map((r) => ({ name: r._id, doctors: r.doctors })));
}));
router.put('/departments/rename', wrap(async (req, res) => {
  const from = String(req.body.from || '').trim();
  const to = String(req.body.to || '').trim();
  if (!from || !to) throw new HttpError(400, 'Both the current and the new department name are required');
  if (from !== to && (await Doctor.exists({ department: to }))) throw new HttpError(409, 'A department with that name already exists');
  await Doctor.updateMany({ department: from }, { department: to });
  await Appointment.updateMany({ department: from }, { department: to });
  res.json({ ok: true });
}));

module.exports = router;
