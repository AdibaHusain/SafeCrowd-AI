const router = require('express').Router();
const mongoose = require('mongoose');
const Session = require('../models/Session');
const { AppError, wrap } = require('../middleware/errors');
const { resetRisk } = require('../services/mlClient');

const SOURCES = ['webcam', 'video', 'rtsp'];
const toPublic = (s) => ({
  id: String(s._id),
  name: s.name,
  source: s.source,
  startedAt: s.startedAt.toISOString(),
  endedAt: s.endedAt ? s.endedAt.toISOString() : null,
});

// POST /api/sessions   { name, source }  ->  201 { sessionId, startedAt }
router.post('/', wrap(async (req, res) => {
  const { name, source } = req.body || {};
  if (!SOURCES.includes(source)) throw new AppError(400, `source must be one of: ${SOURCES.join(', ')}.`);
  const session = await Session.create({
    name: (typeof name === 'string' && name.trim()) || `Session ${new Date().toISOString()}`,
    source,
    createdBy: req.user.id,
  });
  res.status(201).json({ sessionId: String(session._id), startedAt: session.startedAt.toISOString() });
}));

// PATCH /api/sessions/:id/end   (safe to call twice)
router.patch('/:id/end', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, 'Invalid session id.');
  const session = await Session.findById(req.params.id);
  if (!session) throw new AppError(404, 'Session not found.');
  if (!session.endedAt) {
    session.endedAt = new Date();
    await session.save();
    resetRisk(session._id);
  }
  res.json(toPublic(session));
}));

// GET /api/sessions   ->  { sessions: [...] }   newest first
router.get('/', wrap(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const sessions = await Session.find().sort({ startedAt: -1 }).limit(limit);
  res.json({ sessions: sessions.map(toPublic) });
}));

module.exports = router;
