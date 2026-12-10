const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
  readingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Reading' },
  alert_level: { type: String, enum: ['watch', 'warning', 'critical'], required: true },
  risk_score: Number,
  estimated_count: Number,
  timestamp: { type: Date, default: Date.now },
});
alertSchema.index({ timestamp: -1 });
alertSchema.index({ sessionId: 1, timestamp: -1 });

module.exports = mongoose.model('Alert', alertSchema);
