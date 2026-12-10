const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  source: { type: String, enum: ['webcam', 'video', 'rtsp'], required: true },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});

module.exports = mongoose.model('Session', sessionSchema);
