const env = require('../config/env');
const { AppError } = require('../middleware/errors');

/**
 * Sends one frame to the ML service (POST /infer/pipeline) and returns its JSON.
 * Node 18+ has fetch / FormData / Blob built in, so no extra packages are needed.
 */
async function inferFrame(buffer, filename = 'frame.jpg', mimetype = 'image/jpeg', sessionId = null, audio = null) {
  const form = new FormData();
  // session_id lets the ML service's risk engine smooth the count and compute the trend per session (contract v0.3)
  if (sessionId) form.append('session_id', String(sessionId));
  form.append('frame', new Blob([buffer], { type: mimetype }), filename);
  // optional audio clip (WAV): the ML service turns it into audio_risk; if it cannot, it just leaves audio_risk null
  if (audio && audio.buffer && audio.buffer.length) {
    form.append('audio', new Blob([audio.buffer], { type: audio.mimetype || 'audio/wav' }), audio.originalname || 'audio.wav');
  }

  let res;
  try {
    res = await fetch(`${env.mlServiceUrl}/infer/pipeline`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(env.mlTimeoutMs),
    });
  } catch (e) {
    const timedOut = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw new AppError(502, timedOut ? `ML service timed out after ${env.mlTimeoutMs} ms.` : 'ML service is unavailable.');
  }

  if (!res.ok) {
    let detail = `ML service returned HTTP ${res.status}.`;
    try {
      const body = await res.json();
      if (body && body.detail) detail = String(body.detail);
    } catch (e) { /* keep the default message */ }
    // 400 from the ML service means "that is not an image": the caller's fault, not a gateway problem.
    throw new AppError(res.status === 400 ? 400 : 502, detail);
  }
  return res.json();
}

async function mlHealth() {
  try {
    const res = await fetch(`${env.mlServiceUrl}/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok ? 'up' : 'down';
  } catch (e) {
    return 'down';
  }
}

// Tell the ML service to forget a finished session's risk state. Best effort: errors are ignored.
async function resetRisk(sessionId) {
  try {
    await fetch(`${env.mlServiceUrl}/risk/${encodeURIComponent(String(sessionId))}`, { method: 'DELETE', signal: AbortSignal.timeout(2000) });
  } catch (e) { /* the ML service also expires idle sessions by itself */ }
}

module.exports = { inferFrame, mlHealth, resetRisk };
