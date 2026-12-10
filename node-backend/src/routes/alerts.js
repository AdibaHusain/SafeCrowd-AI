const router = require('express').Router();
const mongoose = require('mongoose');
const Alert = require('../models/Alert');
const { AppError, wrap } = require('../middleware/errors');
const { toPublic } = require('../services/alertService');

const LEVELS = ['watch', 'warning', 'critical'];

// GET /api/alerts?level=&sessionId=&from=&to=&limit=   ->  { alerts: [...] }  newest first
router.get('/', wrap(async (req, res) => {
  const { level, sessionId, from, to } = req.query;
  const filter = {};

  if (level) {
    if (!LEVELS.includes(level)) throw new AppError(400, `level must be one of: ${LEVELS.join(', ')}.`);
    filter.alert_level = level;
  }
  if (sessionId) {
    if (!mongoose.isValidObjectId(sessionId)) throw new AppError(400, 'Invalid sessionId.');
    filter.sessionId = sessionId;
  }
  if (from || to) {
    filter.timestamp = {};
    if (from) {
      const d = new Date(from);
      if (Number.isNaN(d.getTime())) throw new AppError(400, "'from' must be an ISO 8601 date.");
      filter.timestamp.$gte = d;
    }
    if (to) {
      const d = new Date(to);
      if (Number.isNaN(d.getTime())) throw new AppError(400, "'to' must be an ISO 8601 date.");
      filter.timestamp.$lte = d;
    }
  }

  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const alerts = await Alert.find(filter).sort({ timestamp: -1 }).limit(limit);
  res.json({ alerts: alerts.map(toPublic) });
}));

module.exports = router;
