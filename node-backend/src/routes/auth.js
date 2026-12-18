const router = require('express').Router();
const User = require('../models/User');
const { AppError, wrap } = require('../middleware/errors');
const { signToken } = require('../middleware/auth');
const env = require('../config/env');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const signups = new Map();                       // ip -> timestamps of recent sign-ups (in memory, resets on restart)
const tooMany = (ip) => {
  const now = Date.now(), hour = 3600 * 1000;
  const recent = (signups.get(ip) || []).filter((t) => now - t < hour);
  signups.set(ip, recent);
  return recent.length >= env.signupLimitPerHour;
};
const userJson = (u) => ({ id: String(u._id), name: u.name, role: u.role });

// POST /api/auth/register   { name, email, password }  ->  201 { token, user }
// Always creates an "operator". Admin accounts only come from `npm run seed`.
router.post('/register', wrap(async (req, res) => {
  if (!env.allowSignup) throw new AppError(403, 'Sign-up is switched off on this server.');
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    throw new AppError(400, 'name, email and password are required.');
  }
  const cleanName = name.trim(), cleanEmail = email.toLowerCase().trim();
  if (cleanName.length < 2 || cleanName.length > 60) throw new AppError(400, 'Name must be 2 to 60 characters.');
  if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 120) throw new AppError(400, 'Enter a valid email address.');
  if (password.length < 8) throw new AppError(400, 'Password must be at least 8 characters.');
  if (password.length > 72) throw new AppError(400, 'Password must be at most 72 characters.');
  if (tooMany(req.ip)) throw new AppError(429, 'Too many sign-ups from this address. Try again later.');
  if (await User.findOne({ email: cleanEmail })) throw new AppError(409, 'An account with this email already exists. Sign in instead.');

  let user;
  try {
    user = await User.create({ name: cleanName, email: cleanEmail, passwordHash: await User.hash(password), role: 'operator' });
  } catch (e) {
    if (e && e.code === 11000) throw new AppError(409, 'An account with this email already exists. Sign in instead.');
    throw e;
  }
  signups.get(req.ip).push(Date.now());
  res.status(201).json({ token: signToken(user), user: userJson(user) });
}));

// POST /api/auth/login   { email, password }  ->  { token, user }
router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new AppError(400, 'email and password are required.');
  }
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user || !(await user.checkPassword(password))) throw new AppError(401, 'Invalid email or password.');
  res.json({ token: signToken(user), user: userJson(user) });
}));

module.exports = router;
