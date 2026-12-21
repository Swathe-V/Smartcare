const mongoose = require('mongoose');

const STATUS = ['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'RESCHEDULED', 'LATE', 'NO_SHOW'];
// Statuses that still occupy the time slot. CANCELLED / RESCHEDULED / NO_SHOW release it.
const SLOT_HOLDING = ['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'COMPLETED', 'LATE'];

const appointmentSchema = new mongoose.Schema({
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
  department: { type: String, required: true },
  date: { type: String, required: true },   // YYYY-MM-DD (hospital timezone)
  time: { type: String, required: true },   // HH:mm     (hospital timezone)
  token: { type: String, required: true },
  appointmentType: { type: String, enum: ['Normal', 'Follow-up'], default: 'Normal' },
  status: { type: String, enum: STATUS, default: 'BOOKED' },
  gracePeriod: { type: Number, default: 10 }, // minutes, configurable per appointment
  checkInTime: Date,
  arrivalTime: Date,
  consultationStart: Date,
  consultationEnd: Date,
  // --- helper fields (not part of the business data model) ---
  queueKey: Number,          // ordering inside the waiting queue (slot start; pushed back for skip/rejoin)
  activeSlotKey: String,     // unique while the slot is held => atomic double-booking protection
  rescheduledFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
  rescheduledTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
  remindersSent: { type: [String], default: [] },
}, { timestamps: true });

appointmentSchema.index({ activeSlotKey: 1 }, { unique: true, sparse: true });
appointmentSchema.index({ doctorId: 1, date: 1, status: 1 });
appointmentSchema.index({ patientId: 1, date: 1 });

// Keep the unique slot key in sync with the status on every save().
appointmentSchema.pre('save', function (next) {
  this.activeSlotKey = SLOT_HOLDING.includes(this.status) ? `${this.doctorId}_${this.date}_${this.time}` : undefined;
  next();
});

module.exports = { Appointment: mongoose.model('Appointment', appointmentSchema), STATUS, SLOT_HOLDING };
