// SafeCrowd capture client: grabs frames from the webcam or a video file and sends them to POST /api/frames.
// Plain JavaScript, no build step. Served by the backend at http://localhost:5000/capture/
const $ = (id) => document.getElementById(id);
const state = { token: null, sessionId: null, timer: null, stream: null, busy: false, sent: 0, errs: 0 };

// default backend = same origin when served by the backend, else localhost:5000
$('apiUrl').value = location.protocol.startsWith('http') && location.port === '5000' ? location.origin : 'http://localhost:5000';
const api = (path) => `${$('apiUrl').value.replace(/\/$/, '')}/api${path}`;
const setMsg = (el, text, cls = '') => { el.textContent = text; el.className = `msg ${cls}`; };

async function call(path, opts = {}) {
  const res = await fetch(api(path), { ...opts, headers: { ...(opts.headers || {}), ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.detail || `HTTP ${res.status}`);
  return body;
}

$('loginBtn').onclick = async () => {
  try {
    const r = await call('/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: $('email').value, password: $('password').value }),
    });
    state.token = r.token;
    $('who').textContent = `${r.user.name} (${r.user.role})`;
    $('loginCard').classList.add('hidden');
    $('captureCard').classList.remove('hidden');
  } catch (e) { setMsg($('loginMsg'), `Login failed: ${e.message}`, 'err'); }
};

$('source').onchange = () => $('fileLabel').classList.toggle('hidden', $('source').value !== 'video');

async function prepareSource() {
  const v = $('video');
  if ($('source').value === 'webcam') {
    state.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
    v.srcObject = state.stream;
  } else {
    const f = $('file').files[0];
    if (!f) throw new Error('Choose a video file first.');
    v.srcObject = null;
    v.src = URL.createObjectURL(f);
    v.muted = true;
  }
  await v.play();
  await new Promise((r) => (v.videoWidth ? r() : v.addEventListener('loadedmetadata', r, { once: true })));
}

function grabFrame() {
  const v = $('video'), c = $('canvas');
  const scale = Math.min(1, 1280 / v.videoWidth);              // keep frames small; the ML service resizes anyway
  c.width = Math.round(v.videoWidth * scale);
  c.height = Math.round(v.videoHeight * scale);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
}

async function tick() {
  if (state.busy) return;                                      // never queue frames: slow ML (CPU) would pile up
  const v = $('video');
  if (v.ended) return stop('Video finished.');
  state.busy = true;
  try {
    const blob = await grabFrame();
    const fd = new FormData();
    fd.append('sessionId', state.sessionId);
    fd.append('frame', blob, 'frame.jpg');
    const r = await call('/frames', { method: 'POST', body: fd });
    state.sent++;
    $('count').textContent = Math.round(r.estimated_count);
    $('level').textContent = r.alert_level;
    $('level').className = `badge ${r.alert_level}`;
    $('model').textContent = r.model_used;
    $('risk').textContent = Number(r.risk_score).toFixed(2);
    $('ms').textContent = `${Math.round(r.inference_time_ms)} ms`;
    $('sent').textContent = state.sent;
  } catch (e) {
    state.errs++;
    $('errs').textContent = state.errs;
    setMsg($('status'), `Frame error: ${e.message}`, 'err');
  } finally { state.busy = false; }
}

$('startBtn').onclick = async () => {
  try {
    setMsg($('status'), 'Starting...');
    await prepareSource();
    const s = await call('/sessions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: $('sessName').value, source: $('source').value }),
    });
    state.sessionId = s.sessionId; state.sent = 0; state.errs = 0;
    $('startBtn').disabled = true; $('stopBtn').disabled = false;
    setMsg($('status'), `Session ${s.sessionId} running.`, 'ok');
    state.timer = setInterval(tick, 1000 / Number($('fps').value));
    tick();
  } catch (e) { setMsg($('status'), `Could not start: ${e.message}`, 'err'); }
};

async function stop(msg = 'Stopped.') {
  clearInterval(state.timer);
  if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
  if (state.sessionId) { try { await call(`/sessions/${state.sessionId}/end`, { method: 'PATCH' }); } catch (_) { /* ignore */ } }
  state.sessionId = null;
  $('startBtn').disabled = false; $('stopBtn').disabled = true;
  setMsg($('status'), msg);
}
$('stopBtn').onclick = () => stop();
