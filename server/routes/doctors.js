const router = require('express').Router();
const mongoose = require('mongoose');
const Doctor = require('../models/Doctor');
const { auth } = require('../middleware/auth');
const { HttpError, wrap } = require('../utils/http');
const { availableSlots, slotGrid, maxBookableDate } = require('../services/appointments');
const T = require('../utils/time');

const shape = (d) => ({
  id: d._id, name: d.name, department: d.department, specialization: d.specialization, workingHours: d.workingHours,
  consultationDuration: d.consultationDuration, tokenPrefix: d.tokenPrefix, totalSlotsPerDay: slotGrid(d).length,
});
const getDoctor = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid doctor id');
  const d = await Doctor.findById(id);
  if (!d) throw new HttpError(404, 'Doctor not found');
  return d;
};

router.get('/', auth, wrap(async (req, res) => {
  const q = {};
  if (req.query.department) q.department = req.query.department;
  if (req.query.q) q.name = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  res.json((await Doctor.find(q).sort({ department: 1, name: 1 })).map(shape));
}));

router.get('/:id', auth, wrap(async (req, res) => res.json(shape(await getDoctor(req.params.id)))));

// Only slots that can really be booked (working day, not taken, not in the past)
router.get('/:id/slots', auth, wrap(async (req, res) => {
  const doctor = await getDoctor(req.params.id);
  const date = req.query.date || T.todayStr();
  const { working, slots } = await availableSlots(doctor, date);
  res.json({ doctorId: doctor._id, date, working, slots, maxDate: maxBookableDate(), now: T.nowInfo() });
}));

module.exports = router;
