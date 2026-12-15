// Collects the last few seconds of sound (microphone or the video's own sound) and turns them into a 16 kHz mono WAV,
// the format the ML audio branch expects. Echo cancelling and noise suppression are switched off on purpose:
// they would remove exactly the loud shouts and background noise the model has to hear.
const TARGET_SR = 16000;

export class AudioTap {
  constructor(seconds = 10) { this.seconds = seconds; this.ctx = null; this.stream = null; this.nodes = []; this.ring = null; this.pos = 0; this.filled = 0; }

  async _open() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('This browser cannot capture audio.');
    this.ctx = new AC();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.ring = new Float32Array(Math.round(this.ctx.sampleRate * this.seconds));
  }

  _listen(source) {
    const proc = this.ctx.createScriptProcessor(4096, 1, 1);
    const mute = this.ctx.createGain(); mute.gain.value = 0;      // the processor needs an output to keep running; keep it silent
    proc.onaudioprocess = (e) => this._push(e.inputBuffer.getChannelData(0));
    source.connect(proc); proc.connect(mute); mute.connect(this.ctx.destination);
    this.nodes.push(source, proc, mute);
  }

  async fromMic() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('The microphone needs http://localhost or https.');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await this._open();
    this._listen(this.ctx.createMediaStreamSource(this.stream));
  }

  async fromElement(el) {          // the sound of a video file that is playing in a <video>
    await this._open();
    this._listen(this.ctx.createMediaElementSource(el));
  }

  _push(chunk) {
    const n = this.ring.length;
    for (let i = 0; i < chunk.length; i++) { this.ring[this.pos] = chunk[i]; this.pos = (this.pos + 1) % n; }
    this.filled = Math.min(n, this.filled + chunk.length);
  }

  get seconds_ready() { return this.ctx ? this.filled / this.ctx.sampleRate : 0; }

  /** The last `seconds` of sound as a WAV Blob, or null if less than `minSeconds` has been collected. */
  snapshot(minSeconds = 1.5) {
    if (!this.ctx || this.seconds_ready < minSeconds) return null;
    const n = this.ring.length, len = this.filled;
    const out = new Float32Array(len);
    const start = (this.pos - len + n) % n;
    for (let i = 0; i < len; i++) out[i] = this.ring[(start + i) % n];
    return encodeWav(downsample(out, this.ctx.sampleRate, TARGET_SR), TARGET_SR);
  }

  close() {
    this.nodes.forEach((n) => { try { n.disconnect(); } catch { /* ignore */ } });
    this.nodes = [];
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; }
  }
}

export function downsample(x, from, to) {
  if (from === to) return x;
  const ratio = from / to, n = Math.floor(x.length / ratio), y = new Float32Array(n);
  for (let i = 0; i < n; i++) {                       // average each block: a cheap low-pass that limits aliasing
    const a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio));
    let s = 0; for (let k = a; k < b && k < x.length; k++) s += x[k];
    y[i] = s / (b - a);
  }
  return y;
}

export function encodeWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([buf], { type: 'audio/wav' });
}
