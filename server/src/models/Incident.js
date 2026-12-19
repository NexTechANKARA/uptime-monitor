const mongoose = require('mongoose');

const incidentSchema = new mongoose.Schema({
  monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
  startedAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null }, // null = still open
  reason: String,
});

incidentSchema.index({ monitor: 1, startedAt: -1 });

module.exports = mongoose.model('Incident', incidentSchema);
