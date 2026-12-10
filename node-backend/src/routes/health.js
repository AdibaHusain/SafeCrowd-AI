const router = require('express').Router();
const mongoose = require('mongoose');
const { wrap } = require('../middleware/errors');
const { mlHealth } = require('../services/mlClient');

// GET /api/health  (no login needed)
router.get('/', wrap(async (req, res) => {
  res.json({
    status: 'ok',
    service: 'SafeCrowdAI Backend',
    db: mongoose.connection.readyState === 1 ? 'up' : 'down',
    ml_service: await mlHealth(),
  });
}));

module.exports = router;
