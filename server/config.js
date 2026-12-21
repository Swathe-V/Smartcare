require('dotenv').config();
const num = (v, d) => (v !== undefined && v !== '' && !isNaN(+v) ? +v : d);
const cfg = {
  PORT: num(process.env.PORT, 5000),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smartcare',
  JWT_SECRET: process.env.JWT_SECRET || 'dev_secret_change_me',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  TZ: process.env.HOSPITAL_TZ || 'Asia/Kolkata',
  GRACE: num(process.env.GRACE_PERIOD_MINUTES, 10),
  LATE_WINDOW: num(process.env.LATE_WINDOW_MINUTES, 20),
  CHECKIN_OPEN: num(process.env.CHECKIN_OPEN_MINUTES, 60),
  BOOKING_DAYS: num(process.env.BOOKING_WINDOW_DAYS, 14),
  MIN_LEAD: 5, // a slot must start at least this many minutes from now to be bookable
};
new Intl.DateTimeFormat('en-US', { timeZone: cfg.TZ }); // throws on an invalid timezone
module.exports = cfg;
