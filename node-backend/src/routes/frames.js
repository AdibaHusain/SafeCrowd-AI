const router = require('express').Router();
const mongoose = require('mongoose');
const upload = require('../middleware/upload');
const Session = require('../models/Session');
const Reading = require('../models/Reading');
const { AppError, wrap } = require('../middleware/errors');
const { inferFrame } = require('../services/mlClient');
const { maybeCreateAlert, toPublic: alertToPublic } = require('../services/alertService');

/**
 * POST /api/frames   multipart: frame (image, required), sessionId (required), audio (optional WAV clip, forwarded to the ML service)
 *
 * 1. check the session  2. send the frame to the ML service  3. store the reading
 * 4. raise an alert if needed  5. push live events  6. return the ML result + readingId + timestamp
 */
router.post('/', upload.fields([{ name: 'frame', maxCount: 1 }, { name: 'audio', maxCount: 1 }]), wrap(async (req, res) => {
  const frame = req.files && req.files.frame && req.files.frame[0];
  const audio = req.files && req.files.audio && req.files.audio[0];
  const { sessionId } = req.body || {};

  if (!frame) throw new AppError(400, "Field 'frame' (an image file) is required.");
  if (!sessionId || !mongoose.isValidObjectId(sessionId)) throw new AppError(400, "A valid 'sessionId' is required.");

  const session = await Session.findById(sessionId);
  if (!session) throw new AppError(404, 'Session not found.');
  if (session.endedAt) throw new AppError(400, 'Session has already ended.');

  const result = await inferFrame(frame.buffer, frame.originalname || 'frame.jpg', frame.mimetype || 'image/jpeg', session._id, audio);

  const reading = await Reading.create({
    sessionId: session._id,
    model_used: result.model_used,
    estimated_count: result.estimated_count,
    risk_score: result.risk_score,
    alert_level: result.alert_level,
    audio_risk: result.audio_risk ?? null,
    inference_time_ms: result.inference_time_ms,
    smoothed_count: result.smoothed_count ?? null,
    seconds_to_critical: result.seconds_to_critical ?? null,
    early_warning: result.early_warning ?? null,
  });

  const alert = await maybeCreateAlert({ sessionId: session._id, readingId: reading._id, result });

  const payload = { ...result, readingId: String(reading._id), timestamp: reading.timestamp.toISOString() };

  const io = req.app.get('io');
  if (io) {
    io.emit('reading:new', { ...payload, sessionId: String(session._id) });
    if (alert) io.emit('alert:new', alertToPublic(alert));
  }

  res.json(payload);
}));

module.exports = router;
