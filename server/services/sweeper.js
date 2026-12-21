const { Appointment } = require('../models/Appointment');
const cfg = require('../config');
const T = require('../utils/time');
const { notify, notifyAdmins } = require('../utils/notify');

// BOOKED --(check-in reminder)--> grace period --> late window --> NO_SHOW (record kept, slot released)
async function sweep() {
  const today = T.todayStr();
  const now = Date.now();
  const booked = await Appointment.find({ status: 'BOOKED', date: { $lte: today } }).populate('doctorId', 'name');
  for (const a of booked) {
    const start = T.zonedEpoch(a.date, a.time);
    const cutoff = start + (a.gracePeriod + cfg.LATE_WINDOW) * 60000;
    const doc = a.doctorId ? a.doctorId.name : 'the doctor';
    if (now > cutoff) {
      a.status = 'NO_SHOW';
      await a.save();
      await notify(a.patientId, 'Marked as no-show', `You did not check in for your ${T.human(a.date, a.time)} appointment with ${doc}. The slot has been released.`);
      await notifyAdmins('No-show recorded', `Token ${a.token} (${T.human(a.date, a.time)}) did not check in. Slot released.`);
      continue;
    }
    const sent = a.remindersSent || [];
    if (a.date === today && now < start && now >= start - cfg.CHECKIN_OPEN * 60000 && !sent.includes('appointment')) {
      a.remindersSent.push('appointment');
      await a.save();
      await notify(a.patientId, 'Appointment reminder', `Your appointment with ${doc} is at ${T.fmt12(a.time)} today (token ${a.token}). Check-in is now open.`);
    }
    if (a.date === today && now >= start - 10 * 60000 && !a.remindersSent.includes('checkin')) {
      a.remindersSent.push('checkin');
      await a.save();
      await notify(a.patientId, 'Check-in reminder', `Please check in for token ${a.token} before ${T.fmt12(T.fromMinutes(T.toMinutes(a.time) + a.gracePeriod))} to keep your place in the queue.`);
    }
  }
}

function startSweeper() {
  const run = () => sweep().catch((e) => console.error('sweeper error:', e.message));
  run();
  return setInterval(run, 30000);
}
module.exports = { sweep, startSweeper };
