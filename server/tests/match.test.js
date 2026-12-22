process.env.JWT_SECRET = 'test_jwt_secret_for_match_tests_12345';
process.env.NODE_ENV = 'test';

const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const WebSocket = require('ws');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const User = require('../src/models/User');
const Match = require('../src/models/Match');
const Ball = require('../src/models/Ball');
const Counter = require('../src/models/Counter');
const {
  DEMO_MATCH_ID,
  ensureDemoMatch,
  simulateNextBall,
} = require('../src/services/matchService');
const {
  startSimulator,
  stopSimulator,
  getSimulatorStatus,
} = require('../src/services/simulatorService');
const { createWsHub } = require('../src/services/wsHub');

let mongoServer;
let httpServer;
let wsHub;
let port;
let fanToken;
let adminToken;

function waitForWsMessages(ws, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for WS messages. Got: ${JSON.stringify(messages.map((m) => ({ type: m.type, seq: m.seq })))}`));
    }, timeoutMs);

    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString());
      messages.push(parsed);
      if (predicate(messages, parsed)) {
        clearTimeout(timer);
        resolve(messages);
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function openWs(query) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${query}`);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function closeWs(ws) {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) return resolve();
    ws.once('close', () => resolve());
    ws.close();
  });
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri(), { dbName: 'krikbuzz_live_day2_test' });

  // Create fan and admin users
  const fanHash = await bcrypt.hash('FanPassword123', 10);
  const adminHash = await bcrypt.hash('AdminPassword123', 10);

  await User.create({
    name: 'Test Fan',
    email: 'matchfan@example.com',
    passwordHash: fanHash,
    role: 'fan',
  });
  await User.create({
    name: 'Test Admin',
    email: 'matchadmin@example.com',
    passwordHash: adminHash,
    role: 'admin',
  });

  const fanLogin = await request(app).post('/api/auth/login').send({
    email: 'matchfan@example.com',
    password: 'FanPassword123',
  });
  fanToken = fanLogin.body.token;

  const adminLogin = await request(app).post('/api/auth/login').send({
    email: 'matchadmin@example.com',
    password: 'AdminPassword123',
  });
  adminToken = adminLogin.body.token;

  httpServer = http.createServer(app);
  wsHub = createWsHub({ server: httpServer, path: '/ws', heartbeatMs: 60000 });

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  port = httpServer.address().port;
});

afterEach(async () => {
  await stopSimulator();
});

afterAll(async () => {
  await stopSimulator();
  if (wsHub) await wsHub.closeAll();
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('KRIKBUZZ LIVE — Day 2 Match, Simulator, API & WebSocket Tests', () => {
  test('demo match is created successfully and returned by GET /api/matches', async () => {
    const match = await ensureDemoMatch();
    expect(match.matchId).toBe(DEMO_MATCH_ID);
    expect(match.overs).toBe('0.0');

    const res = await request(app).get('/api/matches');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
    expect(res.body.matches.some((m) => m.matchId === 'demo')).toBe(true);
  });

  test('simulator starts automatically without duplicates and saves continuously increasing seq', async () => {
    await ensureDemoMatch();

    const firstStart = startSimulator({ matchId: 'demo', intervalMs: 120, immediate: true });
    const duplicateStart = startSimulator({ matchId: 'demo', intervalMs: 120, immediate: true });

    expect(firstStart).toBe(true);
    expect(duplicateStart).toBe(false);
    expect(getSimulatorStatus().isRunning).toBe(true);

    await new Promise((resolve) => setTimeout(resolve, 480));
    await stopSimulator();

    const balls = await Ball.find({ matchId: 'demo' }).sort({ seq: 1 }).lean();
    expect(balls.length).toBeGreaterThanOrEqual(2);

    for (let i = 1; i < balls.length; i += 1) {
      expect(balls[i].seq).toBe(balls[i - 1].seq + 1);
    }
  });

  test('sequence numbers survive simulated server restart', async () => {
    await ensureDemoMatch();
    const before = await simulateNextBall('demo', { runs: 1 });
    const lastSeqBeforeRestart = before.ball.seq;

    // Simulate a server restart where counter might even lag behind DB
    await Counter.updateOne({ _id: 'ball_seq:demo' }, { $set: { seq: 0 } });
    await ensureDemoMatch();

    const after = await simulateNextBall('demo', { runs: 4 });
    expect(after.ball.seq).toBe(lastSeqBeforeRestart + 1);
  });

  test('GET /api/matches/:id/balls?since=<seq> returns deliveries in ascending seq order', async () => {
    const existing = await Ball.find({ matchId: 'demo' }).sort({ seq: -1 }).limit(1).lean();
    const baseSeq = existing[0]?.seq || 0;

    await simulateNextBall('demo', { runs: 2 });
    await simulateNextBall('demo', { runs: 6 });

    const res = await request(app).get(`/api/matches/demo/balls?since=${baseSeq}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.balls.length).toBe(2);
    expect(res.body.balls[0].seq).toBe(baseSeq + 1);
    expect(res.body.balls[1].seq).toBe(baseSeq + 2);
  });

  test('POST /api/matches/:id/simulate requires admin role (401 guest, 403 fan, 201 admin)', async () => {
    const guestRes = await request(app).post('/api/matches/demo/simulate');
    expect(guestRes.statusCode).toBe(401);

    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanRes.statusCode).toBe(403);

    const adminRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.statusCode).toBe(201);
    expect(adminRes.body.ball).toBeTruthy();
    expect(adminRes.body.match.lastSeq).toBe(adminRes.body.ball.seq);
  });

  test('WebSocket broadcasts live deliveries and rejects invalid matchId/since', async () => {
    // Invalid since
    const badSinceWs = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=abc`);
    const badSinceMsgs = await waitForWsMessages(badSinceWs, (msgs) =>
      msgs.some((m) => m.type === 'error')
    );
    expect(badSinceMsgs[0].type).toBe('error');
    await closeWs(badSinceWs);

    // Invalid matchId
    const badMatchWs = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=unknown_match&since=0`);
    const badMatchMsgs = await waitForWsMessages(badMatchWs, (msgs) =>
      msgs.some((m) => m.type === 'error')
    );
    expect(badMatchMsgs[0].type).toBe('error');
    await closeWs(badMatchWs);

    // Valid live broadcast
    const latest = await Match.findOne({ matchId: 'demo' }).lean();
    const ws = await openWs(`matchId=demo&since=${latest.lastSeq}`);
    await waitForWsMessages(ws, (msgs) => msgs.some((m) => m.type === 'sync_complete'));

    const waitBall = waitForWsMessages(ws, (msgs) => msgs.some((m) => m.type === 'ball'));
    const simulated = await simulateNextBall('demo', { runs: 4 });
    const received = await waitBall;
    const ballMsg = received.find((m) => m.type === 'ball');

    expect(ballMsg.matchId).toBe('demo');
    expect(ballMsg.seq).toBe(simulated.ball.seq);
    expect(ballMsg.ball.runs).toBe(4);
    await closeWs(ws);
  });

  test('WebSocket reconnect replays missed deliveries with zero missing or duplicate seqs', async () => {
    const startMatch = await Match.findOne({ matchId: 'demo' }).lean();
    const disconnectAtSeq = startMatch.lastSeq;

    // Client is disconnected while 3 balls are persisted in MongoDB
    await simulateNextBall('demo', { runs: 1 });
    await simulateNextBall('demo', { runs: 4 });
    await simulateNextBall('demo', { runs: 6 });

    // Reconnect passing since = disconnectAtSeq while ALSO firing a live ball during sync
    const ws = await openWs(`matchId=demo&since=${disconnectAtSeq}`);
    const livePromise = simulateNextBall('demo', { runs: 2 });

    const msgs = await waitForWsMessages(
      ws,
      (all) =>
        all.some((m) => m.type === 'sync_complete') &&
        all.filter((m) => m.type === 'ball').length >= 4
    );

    const liveResult = await livePromise;
    await closeWs(ws);

    const ballSeqs = msgs.filter((m) => m.type === 'ball').map((m) => m.seq);
    const expected = [
      disconnectAtSeq + 1,
      disconnectAtSeq + 2,
      disconnectAtSeq + 3,
      liveResult.ball.seq,
    ];

    expect(ballSeqs).toEqual(expected);
    expect(new Set(ballSeqs).size).toBe(ballSeqs.length);
  });
});
