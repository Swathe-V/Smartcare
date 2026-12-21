const router = require('express').Router();
const Doctor = require('../models/Doctor');
const { auth, requireRole } = require('../middleware/auth');
const { HttpError, wrap } = require('../utils/http');
const { availableSlots, maxBookableDate } = require('../services/appointments');
const { interpretRequest, queueInsight } = require('../services/ai');
const { todaySummary, analytics } = require('../services/stats');
const T = require('../utils/time');

const WINDOWS = { morning: [0, 720], afternoon: [720, 1020], evening: [1020, 1440], any: [0, 1440] };

// AI extracts department/date/time preference; slot search is done by the server on real availability.
router.post('/appointment-assistant', auth, requireRole('patient'), wrap(async (req, res) => {
  const message = String(req.body.message || '').trim().slice(0, 500);
  if (!message) throw new HttpError(400, 'Tell us what kind of appointment you need');
  const departments = await Doctor.distinct('department');
  const { source, intent } = await interpretRequest(message, departments);
  const today = T.todayStr();
  const max = maxBookableDate();
  let date = intent.date < today ? today : intent.date;
  const notes = [];
  if (date > max) { notes.push(`Bookings open up to ${T.fmtDateHuman(max)}, so we searched from then.`); date = max; }
  const understood = { department: intent.department, date, preferredTime: intent.preferredTime };
  if (!intent.department) return res.json({ source, understood, suggestions: [], note: 'We could not tell which department you need. Please choose one from Find a doctor.' });

  const [lo, hi] = WINDOWS[intent.preferredTime];
  const doctors = await Doctor.find({ department: intent.department });
  let suggestions = [];
  let foundDate = null;
  for (let i = 0; i < 8 && !suggestions.length; i++) {
    const day = T.addDays(date, i);
    if (day > max) break;
    for (const d of doctors) {
      const { slots } = await availableSlots(d, day);
      const fit = slots.filter((t) => T.toMinutes(t) >= lo && T.toMinutes(t) < hi);
      if (fit.length) suggestions.push({ doctorId: d._id, doctorName: d.name, specialization: d.specialization, department: d.department, date: day, slots: fit.slice(0, 8) });
    }
    if (suggestions.length) foundDate = day;
  }
  if (foundDate && foundDate !== date) notes.push(`No ${intent.preferredTime === 'any' ? '' : intent.preferredTime + ' '}slots were free on ${T.fmtDateHuman(date)}. The next availability is ${T.fmtDateHuman(foundDate)}.`);
  if (!suggestions.length) notes.push('No matching slots were found in the next few days. Try another department or date.');
  res.json({ source, understood, suggestions, note: notes.join(' ') });
}));

router.post('/queue-insight', auth, requireRole('admin'), wrap(async (req, res) => {
  const week = await analytics(7);
  const today = await todaySummary();
  res.json({ ...(await queueInsight({ week, today }, T.todayStr())), generatedAt: new Date() });
}));

module.exports = router;
