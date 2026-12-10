const Alert = require('../models/Alert');
const env = require('../config/env');

/**
 * Creates an alert for a reading when its level is watch / warning / critical.
 *
 * At 2-5 frames per second a crowd that stays at "warning" would create hundreds of identical alerts,
 * so the same level is not raised again for ALERT_COOLDOWN_SECONDS. A change of level raises one at once.
 */
async function maybeCreateAlert({ sessionId, readingId, result, now = new Date() }) {
  const level = result.alert_level;
  if (!level || level === 'normal') return null;

  const last = await Alert.findOne({ sessionId }).sort({ timestamp: -1 });
  const sameLevelRecently =
    last && last.alert_level === level && now - last.timestamp < env.alertCooldownSeconds * 1000;
  if (sameLevelRecently) return null;

  return Alert.create({
    sessionId,
    readingId,
    alert_level: level,
    risk_score: result.risk_score,
    estimated_count: result.estimated_count,
    timestamp: now,
  });
}

const toPublic = (a) => ({
  id: String(a._id),
  sessionId: String(a.sessionId),
  alert_level: a.alert_level,
  risk_score: a.risk_score,
  estimated_count: a.estimated_count,
  timestamp: a.timestamp.toISOString(),
});

module.exports = { maybeCreateAlert, toPublic };
