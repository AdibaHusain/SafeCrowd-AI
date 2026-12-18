require('dotenv').config();

const num = (name, def) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && process.env[name] !== undefined && process.env[name] !== '' ? v : def;
};

// A plain object on purpose: tests (and you) can change values at runtime.
const env = {
  port: num('PORT', 5000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/safecrowdai',
  mlServiceUrl: (process.env.ML_SERVICE_URL || 'http://localhost:8001').replace(/\/+$/, ''),
  // CPU inference takes 4-7 s per frame and ~15 s for the very first one, so keep this generous.
  mlTimeoutMs: num('ML_TIMEOUT_MS', 30000),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  clientOrigins: (process.env.CLIENT_ORIGIN || '*').split(',').map((s) => s.trim()).filter(Boolean),
  alertCooldownSeconds: num('ALERT_COOLDOWN_SECONDS', 10),
  maxUploadMb: num('MAX_UPLOAD_MB', 10),
  // Public sign-up creates operator accounts only. Set ALLOW_SIGNUP=false to switch it off.
  allowSignup: (process.env.ALLOW_SIGNUP || 'true').toLowerCase() !== 'false',
  signupLimitPerHour: num('SIGNUP_LIMIT_PER_HOUR', 10),
};

if (env.jwtSecret === 'dev-secret-change-me' && process.env.NODE_ENV === 'production') {
  console.warn('WARNING: JWT_SECRET is not set. Set a long random value in .env');
}

module.exports = env;
