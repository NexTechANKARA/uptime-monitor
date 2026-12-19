const mongoose = require('mongoose');

const checkSchema = new mongoose.Schema({
  monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
  isUp: { type: Boolean, required: true },
  statusCode: Number,
  responseTimeMs: Number,
  error: String,
  // TTL index: MongoDB deletes each check 7 days after checkedAt
  checkedAt: { type: Date, default: Date.now, expires: '7d' },
});

checkSchema.index({ monitor: 1, checkedAt: -1 });

module.exports = mongoose.model('Check', checkSchema);
