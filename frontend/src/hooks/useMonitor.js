import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../lib/api.js';
import { RiskEngineJS } from '../lib/engine.js';
import { DemoScene, SCENE_H, SCENE_W } from '../lib/demo.js';
import { levelIndex } from '../lib/levels.js';
import { AudioTap } from '../lib/mic.js';

const MAX_POINTS = 600;
const AUDIO_EVERY_MS = 4000;      // the audio model is slow on a CPU, so a clip goes out every few seconds, not with every frame

/**
 * Runs one monitoring session.
 *  - live mode: grabs frames from a webcam or a video file, posts them to POST /api/frames, shows the answer.
 *  - demo mode: a simulated crowd + a browser copy of the risk engine, no backend needed.
 * Returned `readings` always have the same shape, so the UI does not care where they came from.
 */
export function useMonitor({ mode, token, pushAlert }) {
  const [readings, setReadings] = useState([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [sessionId, setSessionId] = useState(null);
  const [frameSize, setFrameSize] = useState({ w: 1280, h: 720 });
  const [stats, setStats] = useState({ sent: 0, errors: 0 });
  const [audio, setAudio] = useState({ on: false, sent: 0, scored: 0 });

  const videoRef = useRef(null);
  const sceneRef = useRef(null);       // demo scene canvas
  const heatRef = useRef(null);        // demo heat canvas
  const overlay = useRef({ boxes: true, color: '#2dd4a3' });   // set by LiveView, read by the demo draw loop
  const timer = useRef(null);
  const raf = useRef(null);
  const state = useRef({ busy: false, stream: null, scene: null, engine: null, simT: 0, lastLevel: 'normal', speed: 1, tap: null, lastAudioAt: 0 });
  const sidRef = useRef(null);

  const addReading = useCallback((r) => setReadings((prev) => [...prev, r].slice(-MAX_POINTS)), []);

  const stop = useCallback(async () => {
    clearInterval(timer.current); cancelAnimationFrame(raf.current);
    const s = state.current;
    if (s.stream) { s.stream.getTracks().forEach((t) => t.stop()); s.stream = null; }
    if (s.tap) { s.tap.close(); s.tap = null; }
    const v = videoRef.current;
    if (v) { v.pause(); v.srcObject = null; if (v.src.startsWith('blob:')) URL.revokeObjectURL(v.src); v.removeAttribute('src'); }
    if (mode === 'live' && sidRef.current) {
      try { await request(`/sessions/${sidRef.current}/end`, { token, method: 'PATCH' }); } catch { /* ignore */ }
    }
    sidRef.current = null; setSessionId(null); setRunning(false);
  }, [mode, token]);

  // leaving the page: stop timers and the camera, and close the backend session
  const live = useRef({ mode, token });
  live.current = { mode, token };
  useEffect(() => () => {
    clearInterval(timer.current); cancelAnimationFrame(raf.current);
    const s = state.current;
    if (s.stream) s.stream.getTracks().forEach((t) => t.stop());
    if (s.tap) s.tap.close();
    const { mode: m, token: tk } = live.current;
    if (m === 'live' && sidRef.current) request(`/sessions/${sidRef.current}/end`, { token: tk, method: 'PATCH' }).catch(() => {});
    sidRef.current = null;
  }, []);

  // ---------- demo ----------
  const startDemo = useCallback(({ speed = 1 }) => {
    const s = state.current;
    s.scene = new DemoScene(); s.engine = new RiskEngineJS(); s.simT = 0; s.lastLevel = 'normal'; s.speed = speed;
    for (let i = 0; i < 20; i++) s.scene.step(0.5, s.simT);          // pre-populate
    setReadings([]); setFrameSize({ w: SCENE_W, h: SCENE_H }); setSessionId('demo'); setRunning(true);
    setAudio({ on: true, sent: 0, scored: 0 });

    let last = performance.now();
    const draw = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      s.simT += dt * s.speed;
      s.scene.step(dt * s.speed, s.simT);
      const c = sceneRef.current;
      if (c) s.scene.draw(c.getContext('2d'), overlay.current);
      const h = heatRef.current;
      if (h) s.scene.drawHeat(h.getContext('2d'));
      raf.current = requestAnimationFrame(draw);
    };
    raf.current = requestAnimationFrame(draw);

    const tick = () => {
      const snap = s.scene.snapshot();
      const e = s.engine.update(snap.count, s.simT);
      const r = {
        t: Math.round(s.simT * 1000), count: snap.count, smoothed: e.smoothed, level: e.level, risk: e.risk,
        ttc: e.ttc, trend: e.trend, early: e.early, model: snap.model, ms: snap.ms,
        boxes: snap.boxes, zones: snap.zones, density: null,
        audio: simAudio(snap.count, s.simT),
      };
      addReading(r);
      if (levelIndex(e.level) > levelIndex(s.lastLevel) && e.level !== 'normal') {
        pushAlert({ sessionId: 'demo', alert_level: e.level, risk_score: e.risk, estimated_count: snap.count, timestamp: new Date().toISOString(), id: `demo-${Math.round(s.simT * 1000)}-${e.level}` });
      }
      s.lastLevel = e.level;
    };
    tick();
    timer.current = setInterval(tick, 1000 / s.speed);
  }, [addReading, pushAlert]);

  // ---------- live ----------
  const startLive = useCallback(async ({ source, file, fps, name, audioSource = 'off' }) => {
    const v = videoRef.current;
    if (source === 'webcam') {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Webcam needs http://localhost or https. Open the dashboard from localhost.');
      state.current.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
      v.srcObject = state.current.stream;
    } else {
      if (!file) throw new Error('Choose a video file first.');
      v.srcObject = null; v.src = URL.createObjectURL(file); v.muted = true;
    }
    if (audioSource === 'video' && source === 'video') v.muted = false;
    await v.play();
    if (!v.videoWidth) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true }));
    const scale = Math.min(1, 1280 / v.videoWidth);
    const w = Math.round(v.videoWidth * scale), h = Math.round(v.videoHeight * scale);
    setFrameSize({ w, h });

    const sess = await request('/sessions', { token, method: 'POST', json: { name: name || 'Dashboard session', source } });
    sidRef.current = sess.sessionId; setSessionId(sess.sessionId);
    setReadings([]); setStats({ sent: 0, errors: 0 }); setRunning(true);

    // optional sound: the microphone, or the sound track of the video file
    state.current.tap = null; state.current.lastAudioAt = 0; setAudio({ on: false, sent: 0, scored: 0 });
    if (audioSource === 'mic' || (audioSource === 'video' && source === 'video')) {
      const tap = new AudioTap(10);
      try {
        if (audioSource === 'mic') await tap.fromMic(); else await tap.fromElement(v);
        state.current.tap = tap; setAudio({ on: true, sent: 0, scored: 0 });
      } catch (e) { tap.close(); setError(`Audio is off: ${e.message}`); }
    }

    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const tick = async () => {
      const s = state.current;
      if (s.busy) return;                            // never queue frames: a slow ML service must not pile them up
      if (v.ended) { stop(); return; }
      s.busy = true;
      try {
        canvas.getContext('2d').drawImage(v, 0, 0, w, h);
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.8));
        const form = new FormData();
        form.append('sessionId', sidRef.current); form.append('frame', blob, 'frame.jpg');
        let withAudio = false;
        if (s.tap && Date.now() - s.lastAudioAt >= AUDIO_EVERY_MS) {
          const wav = s.tap.snapshot(1.5);
          if (wav) { form.append('audio', wav, 'audio.wav'); s.lastAudioAt = Date.now(); withAudio = true; }
        }
        const r = await request('/frames', { token, method: 'POST', form });
        addReading({
          t: Date.parse(r.timestamp) || Date.now(), count: r.estimated_count, smoothed: r.smoothed_count ?? r.estimated_count,
          level: r.alert_level, risk: r.risk_score, ttc: r.seconds_to_critical ?? null, trend: r.trend_per_s ?? null,
          early: !!r.early_warning, model: r.model_used, ms: r.inference_time_ms, boxes: r.boxes || [],
          zones: r.zones || null, density: r.density_map_base64 || null, audio: r.audio_risk ?? null,
        });
        if (withAudio) setAudio((a) => ({ ...a, sent: a.sent + 1, scored: a.scored + (r.audio_risk != null ? 1 : 0) }));
        setStats((x) => ({ ...x, sent: x.sent + 1 })); setError('');
      } catch (e) {
        setStats((x) => ({ ...x, errors: x.errors + 1 })); setError(e.message);
        if (e.status === 400 || e.status === 404) stop();    // session ended or invalid
      } finally { s.busy = false; }
    };
    timer.current = setInterval(tick, 1000 / fps);
    tick();
  }, [addReading, stop, token]);

  const start = useCallback(async (opts) => {
    setError('');
    try {
      if (mode === 'demo') startDemo(opts); else await startLive(opts);
    } catch (e) { setError(e.message); await stop(); }
  }, [mode, startDemo, startLive, stop]);

  return { audio, readings, latest: readings[readings.length - 1] || null, running, error, sessionId, frameSize, stats, start, stop, videoRef, sceneRef, heatRef, overlay, clear: () => setReadings([]) };
}

// Demo only: a made-up sound level that follows the crowd, so the meter has something to show.
function simAudio(count, t) {
  const base = 0.03 + 0.03 * Math.abs(Math.sin(t * 0.7));
  const rise = Math.max(0, Math.min(1, (count - 220) / 160));
  return Math.min(1, base + rise * (0.45 + 0.3 * Math.abs(Math.sin(t * 1.9))));
}
