// npm run seed  — wipes the database and loads demo data (times are generated relative to "now" in the hospital timezone)
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const cfg = require('./config');
const T = require('./utils/time');
const User = require('./models/User');
const Doctor = require('./models/Doctor');
const Notification = require('./models/Notification');
const { Appointment, SLOT_HOLDING } = require('./models/Appointment');
const { slotGrid, tokenFor, worksOn } = require('./services/appointments');

const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = mulberry(2026);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const ALL = [0, 1, 2, 3, 4, 5, 6];

const DOCTORS = [
  { name: 'Dr. Priya Sharma', email: 'priya@smartcare.com', department: 'General Medicine', specialization: 'Family Physician', workingHours: { start: '08:00', end: '20:00', days: ALL }, consultationDuration: 10, tokenPrefix: 'A',
    pattern: ['NO_SHOW', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'IN_CONSULTATION', 'CHECKED_IN', 'CHECKED_IN', 'CHECKED_IN', 'LATE', 'BOOKED', 'CANCELLED', 'BOOKED', 'BOOKED', 'BOOKED'] },
  { name: 'Dr. Arjun Menon', email: 'arjun@smartcare.com', department: 'Cardiology', specialization: 'Interventional Cardiologist', workingHours: { start: '09:00', end: '18:00', days: ALL }, consultationDuration: 20, tokenPrefix: 'B',
    pattern: ['COMPLETED', 'COMPLETED', 'IN_CONSULTATION', 'CHECKED_IN', 'CHECKED_IN', 'BOOKED', 'CANCELLED', 'BOOKED', 'BOOKED'] },
  { name: 'Dr. Meera Iyer', email: 'meera@smartcare.com', department: 'Pediatrics', specialization: 'Child Health Specialist', workingHours: { start: '09:00', end: '18:00', days: ALL }, consultationDuration: 15, tokenPrefix: 'C',
    pattern: ['COMPLETED', 'COMPLETED', 'COMPLETED', 'IN_CONSULTATION', 'CHECKED_IN', 'CHECKED_IN', 'BOOKED', 'BOOKED'] },
  { name: 'Dr. Rahul Verma', email: 'rahul@smartcare.com', department: 'Orthopedics', specialization: 'Joint & Bone Specialist', workingHours: { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5, 6] }, consultationDuration: 20, tokenPrefix: 'D',
    pattern: ['COMPLETED', 'IN_CONSULTATION', 'CHECKED_IN', 'BOOKED', 'BOOKED', 'CANCELLED', 'BOOKED'] },
  { name: 'Dr. Anita Desai', email: 'anita@smartcare.com', department: 'Dermatology', specialization: 'Skin & Hair Specialist', workingHours: { start: '10:00', end: '18:00', days: ALL }, consultationDuration: 15, tokenPrefix: 'E',
    pattern: ['COMPLETED', 'COMPLETED', 'COMPLETED', 'IN_CONSULTATION', 'CHECKED_IN', 'BOOKED', 'BOOKED', 'BOOKED'] },
];
const NAMES = ['Arun Kumar', 'Lakshmi Narayanan', 'Karthik Raja', 'Divya Bharathi', 'Suresh Babu', 'Meenakshi Sundaram', 'Vignesh Pandian', 'Anjali Nair', 'Mohamed Faizal', 'Revathi Krishnan',
  'Senthil Murugan', 'Pooja Reddy', 'Harish Chandra', 'Nithya Devi', 'Prakash Selvam', 'Kavitha Rani', 'Ganesh Iyer', 'Sangeetha Balan'];

(async () => {
  await mongoose.connect(cfg.MONGO_URI);
  await Promise.all([User.deleteMany({}), Doctor.deleteMany({}), Appointment.deleteMany({}), Notification.deleteMany({})]);
  await Appointment.init();
  const nowMs = Date.now();
  const today = T.todayStr();
  const ago = (min) => new Date(nowMs - min * 60000);
  const hash = (p) => bcrypt.hashSync(p, 10);
  const [hAdmin, hDoc, hPat] = [hash('admin123'), hash('doctor123'), hash('patient123')];

  const admin = await User.create({ name: 'Front Desk Admin', email: 'admin@smartcare.com', password: hAdmin, role: 'admin' });
  const doctors = [];
  for (const d of DOCTORS) {
    const u = await User.create({ name: d.name, email: d.email, password: hDoc, role: 'doctor' });
    doctors.push(await Doctor.create({ userId: u._id, name: d.name, department: d.department, specialization: d.specialization, workingHours: d.workingHours, consultationDuration: d.consultationDuration, tokenPrefix: d.tokenPrefix }));
  }
  const patients = await User.insertMany(NAMES.map((name, i) => ({ name, email: `patient${i + 1}@smartcare.com`, password: hPat, role: 'patient' })));

  const rows = [];
  const usedPatientSlot = new Set();
  const usedDoctorSlot = new Set();
  let rotor = 0;
  const pick = (date, time) => {
    for (let i = 0; i < 17; i++) {
      const p = patients[1 + (rotor++ % 17)]; // patients[0] is the demo patient
      if (!usedPatientSlot.has(`${p._id}_${date}_${time}`)) { usedPatientSlot.add(`${p._id}_${date}_${time}`); return p; }
    }
    throw new Error('no free patient');
  };
  const row = (doc, p, date, time, status, extra = {}) => {
    usedDoctorSlot.add(`${doc._id}_${date}_${time}`);
    usedPatientSlot.add(`${p._id}_${date}_${time}`);
    rows.push({
      patientId: p._id, doctorId: doc._id, department: doc.department, date, time, token: tokenFor(doc, time),
      appointmentType: rnd() < 0.2 ? 'Follow-up' : 'Normal', status, gracePeriod: cfg.GRACE,
      activeSlotKey: SLOT_HOLDING.includes(status) ? `${doc._id}_${date}_${time}` : undefined, ...extra,
    });
  };

  // ---------- TODAY: a live queue for every doctor who works today ----------
  doctors.forEach((doc, di) => {
    if (!worksOn(doc, today)) return;
    const grid = slotGrid(doc);
    const pattern = DOCTORS[di].pattern;
    const a = pattern.indexOf('IN_CONSULTATION');
    const c = grid.filter((t) => T.zonedEpoch(today, t) <= nowMs).length; // slots already started
    const start = Math.min(Math.max(c - (a + 1), 0), Math.max(grid.length - pattern.length, 0));
    pattern.forEach((status, j) => {
      const time = grid[start + j];
      if (!time) return;
      const p = di === 0 && j === 7 ? patients[0] : pick(today, time); // demo patient is 3rd in Dr. Priya's line
      const dur = doc.consultationDuration;
      let extra = {};
      if (status === 'COMPLETED') {
        const end = (a - j) * dur + 2;
        const st = end + ri(-1, 2) + dur;
        extra = { consultationEnd: ago(end), consultationStart: ago(st), checkInTime: ago(st + ri(6, 18)), arrivalTime: ago(st + ri(6, 18)) };
      } else if (status === 'IN_CONSULTATION') extra = { consultationStart: ago(3), checkInTime: ago(14), arrivalTime: ago(14) };
      else if (status === 'CHECKED_IN') { const m = ri(3, 16); extra = { checkInTime: ago(m), arrivalTime: ago(m), queueKey: T.zonedEpoch(today, time) }; }
      else if (status === 'LATE') extra = { checkInTime: ago(4), arrivalTime: ago(4) };
      row(doc, p, today, time, status, extra);
    });
  });

  // ---------- UPCOMING: a few future bookings ----------
  const inDays = (n) => T.addDays(today, n);
  doctors.forEach((doc, di) => {
    [1, 2].forEach((n) => {
      const date = inDays(n);
      if (!worksOn(doc, date)) return;
      const grid = slotGrid(doc);
      [3, 6, 9].forEach((idx) => {
        const time = grid[Math.min(idx, grid.length - 1)];
        if (usedDoctorSlot.has(`${doc._id}_${date}_${time}`)) return;
        const p = di === 2 && n === 1 && idx === 3 ? patients[0] : pick(date, time); // demo patient has a booking tomorrow with Dr. Meera
        row(doc, p, date, time, 'BOOKED');
      });
    });
  });

  // ---------- HISTORY: last 6 days (drives the charts) ----------
  for (let k = 6; k >= 1; k--) {
    const date = inDays(-k);
    doctors.forEach((doc) => {
      if (!worksOn(doc, date)) return;
      const grid = slotGrid(doc);
      const n = Math.min(grid.length, ri(5, 8));
      const chosen = new Set();
      while (chosen.size < n) chosen.add(Math.floor(Math.pow(rnd(), 1.4) * grid.length)); // skewed towards morning
      [...chosen].sort((x, y) => x - y).forEach((idx) => {
        const time = grid[idx];
        const p = pick(date, time);
        const r = rnd();
        if (r < 0.1) return row(doc, p, date, time, 'NO_SHOW');
        if (r < 0.17) return row(doc, p, date, time, 'CANCELLED');
        const slot = T.zonedEpoch(date, time);
        const morning = T.toMinutes(time) < 12 * 60;
        const wait = ri(morning ? 14 : 6, morning ? 34 : 20);
        const st = slot + wait * 60000;
        row(doc, p, date, time, 'COMPLETED', {
          checkInTime: new Date(slot - ri(4, 10) * 60000), arrivalTime: new Date(slot - ri(4, 10) * 60000),
          consultationStart: new Date(st), consultationEnd: new Date(st + (doc.consultationDuration + ri(-3, 3)) * 60000),
        });
      });
    });
  }
  // demo patient history
  [[-2, 0], [-5, 2]].forEach(([d, di]) => {
    const doc = doctors[di]; const date = inDays(d); if (!worksOn(doc, date)) return;
    const grid = slotGrid(doc);
    const time = grid.slice(Math.floor(grid.length / 2)).find((t) => !usedDoctorSlot.has(`${doc._id}_${date}_${t}`));
    if (!time) return;
    const slot = T.zonedEpoch(date, time);
    row(doc, patients[0], date, time, 'COMPLETED', { checkInTime: new Date(slot - 6 * 60000), arrivalTime: new Date(slot - 6 * 60000), consultationStart: new Date(slot + 12 * 60000), consultationEnd: new Date(slot + (12 + doc.consultationDuration) * 60000) });
  });

  await Appointment.insertMany(rows);

  const demoTokens = rows.filter((r) => String(r.patientId) === String(patients[0]._id) && r.date === today).map((r) => r.token);
  await Notification.insertMany([
    { userId: patients[0]._id, title: 'Appointment booked', message: 'Your appointment with Dr. Meera Iyer is confirmed for tomorrow.' },
    { userId: patients[0]._id, title: 'Checked in', message: `You are in the queue for Dr. Priya Sharma (token ${demoTokens[0] || ''}).` },
    { userId: admin._id, title: 'Late arrival', message: 'A patient arrived late for Dr. Priya Sharma. Choose: rejoin queue, reschedule or cancel.' },
    { userId: admin._id, title: 'Slot available', message: 'A slot with Dr. Priya Sharma is free after a cancellation.' },
  ]);

  const counts = rows.reduce((m, r) => ((m[r.status] = (m[r.status] || 0) + 1), m), {});
  console.log(`Seeded ${rows.length} appointments (hospital time now: ${today} ${T.nowInfo().time} ${cfg.TZ})`, counts);
  console.log('\nLogins  admin@smartcare.com / admin123  |  priya@smartcare.com (any doctor) / doctor123  |  patient1@smartcare.com (demo patient) / patient123');
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
