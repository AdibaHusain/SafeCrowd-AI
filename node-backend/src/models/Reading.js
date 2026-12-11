const mongoose = require('mongoose');

// One row per processed frame. Density maps and boxes are NOT stored (they are sent live only).
const readingSchema = new mongoose.Schema({
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
  timestamp: { type: Date, default: Date.now },
  model_used: String,
  estimated_count: Number,
  risk_score: Number,
  alert_level: String,
  audio_risk: { type: Number, default: null },
  inference_time_ms: Number,
  smoothed_count: { type: Number, default: null },        // risk engine (contract v0.3)
  seconds_to_critical: { type: Number, default: null },
  early_warning: { type: Boolean, default: null },
});
readingSchema.index({ sessionId: 1, timestamp: -1 });

module.exports = mongoose.model('Reading', readingSchema);
