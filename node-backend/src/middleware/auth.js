const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { AppError } = require('./errors');

const signToken = (user) =>
  jwt.sign({ id: String(user._id), name: user.name, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

const verifyToken = (token) => jwt.verify(token, env.jwtSecret);

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new AppError(401, 'Missing or invalid Authorization header.'));
  try {
    const p = verifyToken(token);
    req.user = { id: p.id, name: p.name, role: p.role };
    return next();
  } catch (e) {
    return next(new AppError(401, 'Invalid or expired token.'));
  }
}

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user && req.user.role) ? next() : next(new AppError(403, 'You do not have permission for this action.'));

module.exports = { signToken, verifyToken, requireAuth, requireRole };
