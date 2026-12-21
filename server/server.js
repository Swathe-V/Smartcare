const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const cfg = require('./config');
const T = require('./utils/time');
const Doctor = require('./models/Doctor');
const { auth } = require('./middleware/auth');
const { wrap } = require('./utils/http');
const { maxBookableDate } = require('./services/appointments');
const { startSweeper } = require('./services/sweeper');

const app = express();
app.use(cors({ origin: cfg.CLIENT_ORIGIN.split(',') }));
app.use(express.json({ limit: '100kb' }));

// The client uses the SERVER clock (hospital timezone) so a wrong laptop clock can never break booking.
app.get('/api/meta', (req, res) => res.json({
  timezone: cfg.TZ, now: T.nowInfo(), today: T.todayStr(), maxDate: maxBookableDate(),
  graceMinutes: cfg.GRACE, lateWindowMinutes: cfg.LATE_WINDOW, checkInOpenMinutes: cfg.CHECKIN_OPEN, bookingWindowDays: cfg.BOOKING_DAYS,
}));
app.get('/api/departments', auth, wrap(async (req, res) => res.json((await Doctor.distinct('department')).sort())));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/doctors', require('./routes/doctors'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/queue', require('./routes/queue'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/notifications', require('./routes/notifications'));

app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));
app.use((err, req, res, next) => { // eslint-disable-line
  if (err.status) return res.status(err.status).json({ message: err.message });
  if (err.name === 'ValidationError' || err.name === 'CastError') return res.status(400).json({ message: err.message });
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server' });
});

if (require.main === module) {
  mongoose.connect(cfg.MONGO_URI).then(async () => {
    await require('./models/Appointment').Appointment.init(); // make sure the unique slot index exists
    app.listen(cfg.PORT, () => console.log(`SmartCare API on :${cfg.PORT} | hospital time ${T.todayStr()} ${T.nowInfo().time} (${cfg.TZ})`));
    startSweeper();
  }).catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
}
module.exports = app;
