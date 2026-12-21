const mongoose = require('mongoose');
const doctorSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  name: { type: String, required: true, trim: true },
  department: { type: String, required: true, trim: true },
  specialization: { type: String, default: '', trim: true },
  workingHours: {
    start: { type: String, required: true },          // "09:00"
    end: { type: String, required: true },            // "17:00"
    days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] }, // 0 = Sunday
  },
  consultationDuration: { type: Number, required: true, min: 5, max: 120 }, // minutes = slot length
  tokenPrefix: { type: String, required: true, unique: true },              // A, B, C...
}, { timestamps: true });
module.exports = mongoose.model('Doctor', doctorSchema);
