const mongoose = require('mongoose');

const monitorSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  url: { type: String, required: true, trim: true },
  intervalMinutes: { type: Number, default: 1, min: 1, max: 60 },
  isActive: { type: Boolean, default: true },
  status: { type: String, enum: ['PENDING', 'UP', 'DOWN'], default: 'PENDING' },
  lastCheckedAt: Date,
  lastResponseTimeMs: Number,
  nextCheckAt: { type: Date, default: Date.now },
}, { timestamps: true });

// The scheduler asks: which active monitors are due now?
monitorSchema.index({ isActive: 1, nextCheckAt: 1 });

module.exports = mongoose.model('Monitor', monitorSchema);
