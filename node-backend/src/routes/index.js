const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');

router.use('/health', require('./health'));
router.use('/auth', require('./auth'));

// everything below needs a valid JWT
router.use(requireAuth);
router.use('/sessions', require('./sessions'));
router.use('/frames', require('./frames'));
router.use('/alerts', require('./alerts'));
router.use('/analytics', require('./analytics'));

module.exports = router;
