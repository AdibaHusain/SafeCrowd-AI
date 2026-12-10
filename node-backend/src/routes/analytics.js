const router = require('express').Router();
const mongoose = require('mongoose');
const Reading = require('../models/Reading');
const Alert = require('../models/Alert');
const { AppError, wrap } = require('../middleware/errors');

// GET /api/analytics/summary?sessionId=   (all sessions when sessionId is left out)
router.get('/summary', wrap(async (req, res) => {
  const match = {};
  if (req.query.sessionId) {
    if (!mongoose.isValidObjectId(req.query.sessionId)) throw new AppError(400, 'Invalid sessionId.');
    match.sessionId = new mongoose.Types.ObjectId(req.query.sessionId);
  }

  // peak = highest reading (sort + limit 1); average = sum / n. Only basic operators are used,
  // so this runs on real MongoDB and on lightweight Mongo-compatible servers.
  const [peakDoc, n, agg] = await Promise.all([
    Reading.findOne(match).sort({ estimated_count: -1 }).select('estimated_count'),
    Reading.countDocuments(match),
    Reading.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: '$estimated_count' } } }]),
  ]);
  const stats = n > 0 ? { peak: peakDoc.estimated_count, avg: agg[0].total / n, n } : null;
  const levels = ['watch', 'warning', 'critical'];
  const counts = await Promise.all(levels.map((l) => Alert.countDocuments({ ...match, alert_level: l })));
  const alerts_by_level = Object.fromEntries(levels.map((l, i) => [l, counts[i]]));

  res.json({
    peak_count: stats ? Math.round(stats.peak * 10) / 10 : 0,
    average_count: stats ? Math.round(stats.avg * 10) / 10 : 0,
    alerts_by_level,
    readings: stats ? stats.n : 0,
  });
}));

module.exports = router;
