const router = require('express').Router();
const User = require('../models/User');
const { AppError, wrap } = require('../middleware/errors');
const { signToken } = require('../middleware/auth');

// POST /api/auth/login   { email, password }  ->  { token, user }
router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new AppError(400, 'email and password are required.');
  }
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user || !(await user.checkPassword(password))) throw new AppError(401, 'Invalid email or password.');
  res.json({ token: signToken(user), user: { id: String(user._id), name: user.name, role: user.role } });
}));

module.exports = router;
