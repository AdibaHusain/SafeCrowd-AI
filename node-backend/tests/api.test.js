/**
 * Integration tests. They need a MongoDB at TEST_MONGO_URI (default mongodb://127.0.0.1:27017/safecrowd_test).
 * The ML service is replaced by a tiny fake HTTP server, so the real models are NOT needed to run `npm test`.
 */
const http = require('http');
const mongoose = require('mongoose');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');

process.env.JWT_SECRET = 'test-secret';
process.env.ALERT_COOLDOWN_SECONDS = '60';
const env = require('../src/config/env');
env.jwtSecret = 'test-secret';
env.alertCooldownSeconds = 60;

const { connectDb } = require('../src/config/db');
const { createApp } = require('../src/app');
const { initSockets } = require('../src/sockets');
const User = require('../src/models/User');

const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');

let lastMlBody = '';
let fakeMl, mlMode = { level: 'critical', count: 400, fail: false };
let server, app, io, base, adminToken, opToken;

function startFakeMl() {
  return new Promise((resolve) => {
    fakeMl = http.createServer((req, res) => {
      if (req.url === '/health') { res.setHeader('content-type', 'application/json'); return res.end('{"status":"ok"}'); }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        lastMlBody = Buffer.concat(chunks).toString('latin1');
        if (mlMode.fail) { res.statusCode = 500; return res.end('{"detail":"boom"}'); }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({
          model_used: 'p2pnet', estimated_count: mlMode.count, density_map_available: true, density_map_base64: 'AAAA',
          boxes: [], risk_score: 1, alert_level: mlMode.level, audio_risk: null, inference_time_ms: 12.5,
          smoothed_count: mlMode.count, trend_per_s: 1.5, seconds_to_critical: 20, early_warning: true, zones: null,
        }));
      });
    }).listen(0, '127.0.0.1', () => resolve(fakeMl.address().port));
  });
}

beforeAll(async () => {
  const mlPort = await startFakeMl();
  env.mlServiceUrl = `http://127.0.0.1:${mlPort}`;
  await connectDb(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/safecrowd_test');
  await mongoose.connection.dropDatabase();
  await User.create({ name: 'A', email: 'a@x.com', passwordHash: await User.hash('pass1234'), role: 'admin' });
  await User.create({ name: 'O', email: 'o@x.com', passwordHash: await User.hash('pass1234'), role: 'operator' });

  server = http.createServer();
  io = initSockets(server);
  app = createApp({ io });
  server.on('request', app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;

  adminToken = (await request(app).post('/api/auth/login').send({ email: 'a@x.com', password: 'pass1234' })).body.token;
  opToken = (await request(app).post('/api/auth/login').send({ email: 'o@x.com', password: 'pass1234' })).body.token;
});

afterAll(async () => {
  io.close(); server.close(); fakeMl.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('health + auth', () => {
  test('GET /api/health works without login and reports db + ml', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: 'ok', db: 'up' });
    expect(r.body.ml_service).toBeTruthy();
  });
  test('login ok / wrong password / missing fields', async () => {
    const ok = await request(app).post('/api/auth/login').send({ email: 'a@x.com', password: 'pass1234' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.role).toBe('admin');
    expect((await request(app).post('/api/auth/login').send({ email: 'a@x.com', password: 'nope' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({})).status).toBe(400);
  });
  test('protected routes need a token', async () => {
    const r = await request(app).get('/api/sessions');
    expect(r.status).toBe(401);
    expect(r.body.detail).toBeDefined();
    expect((await request(app).get('/api/sessions').set(auth('garbage'))).status).toBe(401);
  });
  test('unknown route -> 404 with detail', async () => {
    const r = await request(app).get('/api/nope').set(auth(adminToken));
    expect(r.status).toBe(404);
    expect(r.body.detail).toBeDefined();
  });
});

describe('register', () => {
  const body = { name: 'New Person', email: 'New.Person@Example.com', password: 'longenough1' };
  test('creates an operator, logs in, and the same email cannot register twice', async () => {
    const r = await request(app).post('/api/auth/register').send(body);
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('operator');
    expect((await request(app).get('/api/sessions').set(auth(r.body.token))).status).toBe(200);
    const login = await request(app).post('/api/auth/login').send({ email: 'new.person@example.com', password: 'longenough1' });
    expect(login.status).toBe(200);
    expect((await request(app).post('/api/auth/register').send({ ...body, email: 'NEW.PERSON@example.com' })).status).toBe(409);
  });
  test('cannot ask for the admin role', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Sneaky', email: 'sneaky@example.com', password: 'longenough1', role: 'admin' });
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('operator');
  });
  test('rejects bad input', async () => {
    const bad = (o) => request(app).post('/api/auth/register').send({ ...body, email: 'x1@example.com', ...o });
    expect((await bad({ password: 'short' })).status).toBe(400);
    expect((await bad({ email: 'not-an-email' })).status).toBe(400);
    expect((await bad({ name: ' ' })).status).toBe(400);
    expect((await request(app).post('/api/auth/register').send({})).status).toBe(400);
  });
  test('can be switched off', async () => {
    const env = require('../src/config/env');
    env.allowSignup = false;
    try { expect((await request(app).post('/api/auth/register').send({ ...body, email: 'off@example.com' })).status).toBe(403); }
    finally { env.allowSignup = true; }
  });
});

describe('sessions', () => {
  test('create, list, end (twice is fine), invalid source/id', async () => {
    const c = await request(app).post('/api/sessions').set(auth(opToken)).send({ name: 'Gate 1', source: 'webcam' });
    expect(c.status).toBe(201);
    expect(c.body.sessionId).toBeDefined();
    const list = await request(app).get('/api/sessions').set(auth(opToken));
    expect(list.body.sessions.some((s) => s.id === c.body.sessionId && s.endedAt === null)).toBe(true);
    const e1 = await request(app).patch(`/api/sessions/${c.body.sessionId}/end`).set(auth(opToken));
    const e2 = await request(app).patch(`/api/sessions/${c.body.sessionId}/end`).set(auth(opToken));
    expect(e1.status).toBe(200);
    expect(e2.body.endedAt).toBe(e1.body.endedAt);
    expect((await request(app).post('/api/sessions').set(auth(opToken)).send({ source: 'tv' })).status).toBe(400);
    expect((await request(app).patch('/api/sessions/abc/end').set(auth(opToken))).status).toBe(400);
    expect((await request(app).patch(`/api/sessions/${new mongoose.Types.ObjectId()}/end`).set(auth(opToken))).status).toBe(404);
  });
});

describe('frames -> ML -> db -> alerts -> socket', () => {
  let sessionId;
  beforeAll(async () => {
    mlMode = { level: 'critical', count: 400, fail: false };
    sessionId = (await request(app).post('/api/sessions').set(auth(opToken)).send({ name: 'S', source: 'video' })).body.sessionId;
  });

  test('validation errors', async () => {
    expect((await request(app).post('/api/frames').set(auth(opToken)).field('sessionId', sessionId)).status).toBe(400);
    expect((await request(app).post('/api/frames').set(auth(opToken)).attach('frame', JPEG, 'f.jpg')).status).toBe(400);
    expect((await request(app).post('/api/frames').set(auth(opToken)).field('sessionId', String(new mongoose.Types.ObjectId())).attach('frame', JPEG, 'f.jpg')).status).toBe(404);
  });

  test('happy path returns contract JSON, emits socket events, dedupes alerts by cooldown', async () => {
    const sock = ioClient(base, { auth: { token: opToken }, transports: ['websocket'] });
    await new Promise((r) => sock.on('connect', r));
    const events = [];
    sock.on('reading:new', (d) => events.push(['reading', d]));
    sock.on('alert:new', (d) => events.push(['alert', d]));

    const post = () => request(app).post('/api/frames').set(auth(opToken)).field('sessionId', sessionId).attach('frame', JPEG, 'f.jpg');
    const r1 = await post();
    expect(r1.status).toBe(200);
    expect(r1.body).toMatchObject({ model_used: 'p2pnet', estimated_count: 400, alert_level: 'critical', audio_risk: null });
    expect(r1.body.readingId).toBeDefined();
    expect(lastMlBody).toContain('name="session_id"');                 // forwarded for the risk engine
    expect(lastMlBody).toContain(sessionId);
    expect(r1.body).toMatchObject({ early_warning: true, seconds_to_critical: 20 });
    expect(r1.body.timestamp).toBeDefined();
    await post(); // same level inside cooldown -> no 2nd alert

    // an optional audio clip is forwarded to the ML service (the fake ML ignores it, so audio_risk stays null)
    const wav = Buffer.from('UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=', 'base64');
    const withAudio = await post().attach('audio', wav, 'a.wav');
    expect(withAudio.status).toBe(200);
    expect(lastMlBody).toContain('name="audio"');

    await new Promise((r) => setTimeout(r, 300));
    sock.close();
    expect(events.filter((e) => e[0] === 'reading')).toHaveLength(3);
    expect(events.filter((e) => e[0] === 'alert')).toHaveLength(1);

    const alerts = await request(app).get(`/api/alerts?sessionId=${sessionId}`).set(auth(opToken));
    expect(alerts.body.alerts).toHaveLength(1);

    mlMode.level = 'warning'; // level change -> new alert at once
    await post();
    const a2 = await request(app).get(`/api/alerts?sessionId=${sessionId}`).set(auth(opToken));
    expect(a2.body.alerts).toHaveLength(2);
    expect((await request(app).get('/api/alerts?level=critical').set(auth(opToken))).body.alerts.every((a) => a.alert_level === 'critical')).toBe(true);
    expect((await request(app).get('/api/alerts?level=bad').set(auth(opToken))).status).toBe(400);
    expect((await request(app).get('/api/alerts?from=notadate').set(auth(opToken))).status).toBe(400);
  });

  test('normal level creates no alert; analytics summary', async () => {
    const s = (await request(app).post('/api/sessions').set(auth(opToken)).send({ name: 'N', source: 'webcam' })).body.sessionId;
    mlMode = { level: 'normal', count: 10, fail: false };
    await request(app).post('/api/frames').set(auth(opToken)).field('sessionId', s).attach('frame', JPEG, 'f.jpg');
    expect((await request(app).get(`/api/alerts?sessionId=${s}`).set(auth(opToken))).body.alerts).toHaveLength(0);
    const sum = await request(app).get(`/api/analytics/summary?sessionId=${s}`).set(auth(opToken));
    expect(sum.body).toMatchObject({ peak_count: 10, average_count: 10, readings: 1, alerts_by_level: { watch: 0, warning: 0, critical: 0 } });
    expect((await request(app).get('/api/analytics/summary').set(auth(opToken))).body.readings).toBeGreaterThan(1);
  });

  test('ML failure -> 502 and nothing stored; ended session rejected', async () => {
    const s = (await request(app).post('/api/sessions').set(auth(opToken)).send({ name: 'F', source: 'webcam' })).body.sessionId;
    mlMode = { level: 'normal', count: 1, fail: true };
    const r = await request(app).post('/api/frames').set(auth(opToken)).field('sessionId', s).attach('frame', JPEG, 'f.jpg');
    expect(r.status).toBe(502);
    expect((await request(app).get(`/api/analytics/summary?sessionId=${s}`).set(auth(opToken))).body.readings).toBe(0);
    mlMode.fail = false;
    await request(app).patch(`/api/sessions/${s}/end`).set(auth(opToken));
    expect((await request(app).post('/api/frames').set(auth(opToken)).field('sessionId', s).attach('frame', JPEG, 'f.jpg')).status).toBe(400);
  });
});

describe('socket auth', () => {
  test('connection without a token is rejected', async () => {
    const sock = ioClient(base, { transports: ['websocket'], reconnection: false });
    const err = await new Promise((r) => sock.on('connect_error', r));
    expect(err.message).toMatch(/auth/i);
    sock.close();
  });
});
