process.env.JWT_SECRET = 'test_jwt_secret_for_day3_tests_12345';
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
const Prediction = require('../src/models/Prediction');
const ChatMessage = require('../src/models/ChatMessage');
const { checkAbuse } = require('../src/utils/abuseFilter');
const {
  ensureDemoMatch,
  simulateNextBall,
} = require('../src/services/matchService');
const {
  evaluatePrediction,
  scoreCompletedOver,
  registerPredictionHooks,
} = require('../src/services/predictionService');
const { resetChatRateLimits } = require('../src/services/chatService');
const { createWsHub } = require('../src/services/wsHub');

let mongoServer;
let httpServer;
let wsHub;
let port;
let fan1;
let fan2;
let fan3;

function openAndSyncWs(query) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${query}`);
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for sync_complete on "${query}"`));
    }, 5000);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'sync_complete') {
        clearTimeout(timer);
        resolve(ws);
      }
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function closeWs(ws) {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) return resolve();
    ws.once('close', () => resolve());
    ws.close();
  });
}

function waitForType(ws, type, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for WS message type "${type}"`));
    }, timeoutMs);

    const handler = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === type) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg);
      }
    };

    ws.on('message', handler);
  });
}

async function resetMatchState() {
  await Match.deleteMany({});
  await Ball.deleteMany({});
  await Counter.deleteMany({});
  await Prediction.deleteMany({});
  await ChatMessage.deleteMany({});
  resetChatRateLimits();
  await ensureDemoMatch();
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri(), { dbName: 'krikbuzz_live_day3_test' });

  const hash = await bcrypt.hash('Password123!', 10);
  const u1 = await User.create({ name: 'Alpha Fan', email: 'alpha@test.com', passwordHash: hash, role: 'fan' });
  const u2 = await User.create({ name: 'Beta Fan', email: 'beta@test.com', passwordHash: hash, role: 'fan' });
  const u3 = await User.create({ name: 'Gamma Fan', email: 'gamma@test.com', passwordHash: hash, role: 'fan' });

  const l1 = await request(app).post('/api/auth/login').send({ email: 'alpha@test.com', password: 'Password123!' });
  const l2 = await request(app).post('/api/auth/login').send({ email: 'beta@test.com', password: 'Password123!' });
  const l3 = await request(app).post('/api/auth/login').send({ email: 'gamma@test.com', password: 'Password123!' });

  fan1 = { id: String(u1._id), name: u1.name, token: l1.body.token };
  fan2 = { id: String(u2._id), name: u2.name, token: l2.body.token };
  fan3 = { id: String(u3._id), name: u3.name, token: l3.body.token };

  registerPredictionHooks();

  httpServer = http.createServer(app);
  wsHub = createWsHub({ server: httpServer, path: '/ws', heartbeatMs: 60000 });
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  port = httpServer.address().port;
});

beforeEach(async () => {
  await resetMatchState();
});

afterAll(async () => {
  if (wsHub) await wsHub.closeAll();
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('KRIKBUZZ LIVE — Day 3 Predictions & Scoring', () => {
  test('evaluatePrediction scores exact (10), neighbour (3), and incorrect (0)', () => {
    expect(evaluatePrediction('0-5', 4)).toEqual({ points: 10, result: 'exact', actualBucket: '0-5' });
    expect(evaluatePrediction('0-5', 8)).toEqual({ points: 3, result: 'neighbour', actualBucket: '6-10' });
    expect(evaluatePrediction('11+', 8)).toEqual({ points: 3, result: 'neighbour', actualBucket: '6-10' });
    expect(evaluatePrediction('11+', 14)).toEqual({ points: 10, result: 'exact', actualBucket: '11+' });
    expect(evaluatePrediction('0-5', 14)).toEqual({ points: 0, result: 'incorrect', actualBucket: '11+' });
  });

  test('authenticated fan can submit valid prediction; unauthenticated and invalid bucket rejected', async () => {
    const unauth = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(unauth.statusCode).toBe(401);

    const badBucket = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ innings: 1, over: 1, bucket: '99+' });
    expect(badBucket.statusCode).toBe(400);

    const valid = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(valid.statusCode).toBe(201);
    expect(valid.body.prediction).toMatchObject({
      matchId: 'demo',
      innings: 1,
      over: 1,
      bucket: '6-10',
      isScored: false,
      points: 0,
    });
  });

  test('duplicate prediction for same user/match/innings/over is rejected (409)', async () => {
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });

    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ innings: 1, over: 1, bucket: '11+' });

    expect(dup.statusCode).toBe(409);
  });

  test('over locks as soon as first delivery (even a wide) starts; late prediction rejected', async () => {
    // Bowl a wide in Over 1 (legalBalls stays 0, yet Over 1 HAS started!)
    await simulateNextBall('demo', { extraType: 'wide', extras: 1 });

    const lateOver1 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(lateOver1.statusCode).toBe(409);
    expect(lateOver1.body.message).toMatch(/locked/i);

    // Next upcoming Over 2 is open!
    const statusRes = await request(app)
      .get('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1.token}`);
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.body.openOver).toBe(2);

    const over2 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ innings: 1, over: 2, bucket: '11+' });
    expect(over2.statusCode).toBe(201);
  });

  test('over completion scores exact/neighbour/incorrect including extras and never scores twice', async () => {
    // 3 fans predict Over 1:
    // fan1 -> 6-10 (exact when actual = 8)
    // fan2 -> 0-5  (neighbour when actual = 8)
    // fan3 -> 11+  (neighbour when actual = 8)
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${fan1.token}`).send({ innings: 1, over: 1, bucket: '6-10' });
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${fan2.token}`).send({ innings: 1, over: 1, bucket: '0-5' });
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${fan3.token}`).send({ innings: 1, over: 1, bucket: '11+' });

    // Deliver Over 1 with extras included:
    // 1 wide (1) + 1 bye (1) + 4 runs (4) + 1 legbye (1) + 1 run (1) + 3 dots (0) = 8 total runs!
    await simulateNextBall('demo', { extraType: 'wide', extras: 1 });
    await simulateNextBall('demo', { extraType: 'bye', extras: 1 });
    await simulateNextBall('demo', { runs: 4 });
    await simulateNextBall('demo', { extraType: 'legbye', extras: 1 });
    await simulateNextBall('demo', { runs: 1 });
    await simulateNextBall('demo', { runs: 0 });
    await simulateNextBall('demo', { runs: 0 });
    await simulateNextBall('demo', { runs: 0 });

    const preds = await Prediction.find({ matchId: 'demo', innings: 1, over: 1 }).lean();
    const byUser = Object.fromEntries(preds.map((p) => [String(p.userId), p]));

    expect(byUser[fan1.id]).toMatchObject({ actualRuns: 8, points: 10, result: 'exact', isScored: true });
    expect(byUser[fan2.id]).toMatchObject({ actualRuns: 8, points: 3, result: 'neighbour', isScored: true });
    expect(byUser[fan3.id]).toMatchObject({ actualRuns: 8, points: 3, result: 'neighbour', isScored: true });

    // Re-running scoring must NOT score twice
    const retryScore = await scoreCompletedOver({ matchId: 'demo', loopNumber: 1, innings: 1, overNumber: 0 });
    expect(retryScore.scoredCount).toBe(0);
  });

  test('different overs and innings are tracked independently', async () => {
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${fan1.token}`).send({ innings: 1, over: 1, bucket: '0-5' });
    // Finish over 1 (6 legal balls = 12 runs -> 11+ bucket -> incorrect for 0-5 = 0 pts)
    for (let i = 0; i < 6; i += 1) {
      await simulateNextBall('demo', { runs: 2 });
    }
    // Predict over 2 (6-10)
    const p2 = await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${fan1.token}`).send({ innings: 1, over: 2, bucket: '6-10' });
    expect(p2.statusCode).toBe(201);

    // Finish over 2 (6 legal balls = 6 runs -> 6-10 exact = 10 pts)
    for (let i = 0; i < 6; i += 1) {
      await simulateNextBall('demo', { runs: 1 });
    }

    const fan1Preds = await Prediction.find({ matchId: 'demo', userId: fan1.id }).sort({ over: 1 }).lean();
    expect(fan1Preds.length).toBe(2);
    expect(fan1Preds[0]).toMatchObject({ over: 1, actualRuns: 12, points: 0, result: 'incorrect' });
    expect(fan1Preds[1]).toMatchObject({ over: 2, actualRuns: 6, points: 10, result: 'exact' });
  });
});

describe('KRIKBUZZ LIVE — Day 3 Leaderboard', () => {
  test('returns empty leaderboard when no predictions exist', async () => {
    const res = await request(app).get('/api/matches/demo/leaderboard');
    expect(res.statusCode).toBe(200);
    expect(res.body.leaderboard).toEqual([]);
  });

  test('ranks users descending by points, handles ties consistently, hides sensitive fields', async () => {
    await Prediction.create([
      { matchId: 'demo', userId: fan1.id, loopNumber: 1, innings: 1, over: 1, bucket: '6-10', actualRuns: 8, points: 10, result: 'exact', isScored: true },
      { matchId: 'demo', userId: fan2.id, loopNumber: 1, innings: 1, over: 1, bucket: '0-5', actualRuns: 4, points: 10, result: 'exact', isScored: true },
      { matchId: 'demo', userId: fan3.id, loopNumber: 1, innings: 1, over: 1, bucket: '0-5', actualRuns: 8, points: 3, result: 'neighbour', isScored: true },
    ]);

    const res = await request(app).get('/api/matches/demo/leaderboard');
    expect(res.statusCode).toBe(200);

    const lb = res.body.leaderboard;
    expect(lb.length).toBe(3);
    // Alpha & Beta tied at 10 pts, 1 exact -> both rank 1, Alpha before Beta alphabetically
    expect(lb[0]).toMatchObject({ name: 'Alpha Fan', points: 10, correctPredictions: 1, totalPredictions: 1, rank: 1 });
    expect(lb[1]).toMatchObject({ name: 'Beta Fan', points: 10, correctPredictions: 1, totalPredictions: 1, rank: 1 });
    expect(lb[2]).toMatchObject({ name: 'Gamma Fan', points: 3, correctPredictions: 0, totalPredictions: 1, rank: 3 });

    // Never expose email, passwordHash, or tokens
    for (const row of lb) {
      expect(row.email).toBeUndefined();
      expect(row.passwordHash).toBeUndefined();
      expect(row.password).toBeUndefined();
    }
  });
});

describe('KRIKBUZZ LIVE — Day 3 Live Fan Chat, Rate Limit & Abuse Filter', () => {
  test('abuse filter handles case differences and avoids substring false positives', () => {
    expect(checkAbuse('What a CLASSIC cover drive!').isBlocked).toBe(false);
    expect(checkAbuse('Top class bowling').isBlocked).toBe(false);
    expect(checkAbuse('You are an IDIOT!').isBlocked).toBe(true);
  });

  test('valid chat saves to DB and broadcasts via WebSocket only to matching match', async () => {
    await Match.create({
      matchId: 'other-match',
      name: 'Other Match',
      teamA: 'A',
      teamB: 'B',
      battingTeam: 'A',
      bowlingTeam: 'B',
      innings: 1,
      totalOvers: 5,
    });

    const [demoWs, otherWs] = await Promise.all([
      openAndSyncWs('matchId=demo'),
      openAndSyncWs('matchId=other-match'),
    ]);

    let otherReceivedChat = false;
    otherWs.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === 'chat') otherReceivedChat = true;
    });

    const waitChat = waitForType(demoWs, 'chat');
    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ text: 'What a fantastic six!' });

    expect(res.statusCode).toBe(201);
    const chatEvent = await waitChat;
    expect(chatEvent.matchId).toBe('demo');
    expect(chatEvent.message).toMatchObject({
      userId: fan1.id,
      name: fan1.name,
      text: 'What a fantastic six!',
    });

    // Stored in MongoDB
    const saved = await ChatMessage.find({ matchId: 'demo' }).lean();
    expect(saved.length).toBe(1);

    // Other match must NOT receive demo chat
    await new Promise((r) => setTimeout(r, 150));
    expect(otherReceivedChat).toBe(false);

    await closeWs(demoWs);
    await closeWs(otherWs);
  });

  test('rejects empty (400), too long (400), and prohibited words (422) without storing/broadcasting', async () => {
    const emptyRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ text: '   ' });
    expect(emptyRes.statusCode).toBe(400);

    const longRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ text: 'a'.repeat(301) });
    expect(longRes.statusCode).toBe(400);

    const demoWs = await openAndSyncWs('matchId=demo');
    let leaked = false;
    demoWs.on('message', (raw) => {
      if (JSON.parse(raw.toString()).type === 'chat') leaked = true;
    });

    const abuseRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ text: 'Stop being such a STUPID bowler' });
    expect(abuseRes.statusCode).toBe(422);
    expect(abuseRes.body.message).toMatch(/prohibited/i);

    await new Promise((r) => setTimeout(r, 150));
    expect(leaked).toBe(false);
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(0);
    await closeWs(demoWs);
  });

  test('rate limit enforces max 5 messages per 10s per user (6th = 429) and ignores rejected messages', async () => {
    // Rejected 422 message must NOT consume quota
    const bad = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ text: 'idiot' });
    expect(bad.statusCode).toBe(422);

    // 5 accepted messages succeed
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fan1.token}`)
        .send({ text: `Cheer #${i}` });
      expect(ok.statusCode).toBe(201);
    }

    // 6th message within 10s returns 429
    const blocked = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ text: 'Cheer #6' });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.body.message).toMatch(/too many messages/i);

    // Different user has an independent rate limit and succeeds
    const otherUserOk = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan2.token}`)
      .send({ text: 'Hello from fan 2!' });
    expect(otherUserOk.statusCode).toBe(201);
  });
});
