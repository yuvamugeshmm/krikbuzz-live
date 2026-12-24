process.env.JWT_SECRET = 'test_jwt_secret_for_day4_tests_12345';
process.env.GEMINI_API_KEY = 'mock_test_key_never_used_externally';
process.env.NODE_ENV = 'test';

// Mock geminiService BEFORE requiring services that depend on it.
jest.mock('../src/services/geminiService', () => {
  const actual = jest.requireActual('../src/services/geminiService');
  return {
    ...actual,
    isGeminiConfigured: jest.fn(() => true),
    generateText: jest.fn(),
  };
});

const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const WebSocket = require('ws');
const { MongoMemoryServer } = require('mongodb-memory-server');

const geminiService = require('../src/services/geminiService');
const app = require('../src/app');
const User = require('../src/models/User');
const Match = require('../src/models/Match');
const Ball = require('../src/models/Ball');
const Counter = require('../src/models/Counter');
const ChatMessage = require('../src/models/ChatMessage');
const { ensureDemoMatch, simulateNextBall } = require('../src/services/matchService');
const { resetChatRateLimits } = require('../src/services/chatService');
const {
  generateCommentaryForBall,
  validateCommentary,
} = require('../src/services/commentaryService');
const { verifyAnswerNumbers } = require('../src/services/askMatchService');
const { createWsHub } = require('../src/services/wsHub');

let mongoServer;
let httpServer;
let wsHub;
let port;
let fanToken;

function openAndSyncWs(query) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${query}`);
    const timer = setTimeout(() => reject(new Error('WS sync timeout')), 5000);
    ws.on('message', (raw) => {
      if (JSON.parse(raw.toString()).type === 'sync_complete') {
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
    const timer = setTimeout(
      () => reject(new Error(`Timed out waiting for WS type "${type}"`)),
      timeoutMs
    );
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

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri(), { dbName: 'krikbuzz_live_day4_test' });

  const hash = await bcrypt.hash('FanPass123!', 10);
  await User.create({
    name: 'AI Test Fan',
    email: 'aifan@test.com',
    passwordHash: hash,
    role: 'fan',
  });

  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'aifan@test.com',
    password: 'FanPass123!',
  });
  fanToken = loginRes.body.token;

  httpServer = http.createServer(app);
  wsHub = createWsHub({ server: httpServer, path: '/ws', heartbeatMs: 60000 });
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  port = httpServer.address().port;
});

beforeEach(async () => {
  jest.clearAllMocks();
  geminiService.isGeminiConfigured.mockReturnValue(true);
  await Match.deleteMany({});
  await Ball.deleteMany({});
  await Counter.deleteMany({});
  await ChatMessage.deleteMany({});
  resetChatRateLimits();
  await ensureDemoMatch();
});

afterAll(async () => {
  if (wsHub) await wsHub.closeAll();
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('KRIKBUZZ LIVE — Day 4 AI Chat Moderation (Mocked Gemini)', () => {
  test('accepts safe message classified by Gemini', async () => {
    geminiService.generateText.mockResolvedValue('{"abusive": false}');

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Brilliant yorker by Bumrah!' });

    expect(res.statusCode).toBe(201);
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(1);
    expect(geminiService.generateText).toHaveBeenCalledTimes(1);
  });

  test('rejects abusive message flagged by Gemini (422) without storing or broadcasting', async () => {
    geminiService.generateText.mockResolvedValue('{"abusive": true}');
    const ws = await openAndSyncWs('matchId=demo');
    let leaked = false;
    ws.on('message', (raw) => {
      if (JSON.parse(raw.toString()).type === 'chat') leaked = true;
    });

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'I hope you get hurt badly' });

    expect(res.statusCode).toBe(422);
    expect(res.body.message).toMatch(/prohibited/i);
    await new Promise((r) => setTimeout(r, 100));
    expect(leaked).toBe(false);
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(0);
    await closeWs(ws);
  });

  test('Gemini timeout and API error fall back to existing word filter', async () => {
    geminiService.generateText.mockRejectedValueOnce(
      new geminiService.GeminiError('Timed out', 'AI_TIMEOUT')
    );

    const safeOnTimeout = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Nice boundary!' });
    expect(safeOnTimeout.statusCode).toBe(201);

    geminiService.generateText.mockRejectedValueOnce(
      new geminiService.GeminiError('API down', 'AI_ERROR')
    );
    const blockedWord = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You are an idiot!' });
    expect(blockedWord.statusCode).toBe(422);
    // Word filter catches blocked word immediately even before Gemini is called.
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(1);
  });

  test('rate limiting still enforces 5 messages per 10s with AI moderation enabled', async () => {
    geminiService.generateText.mockResolvedValue('{"abusive": false}');

    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Go team ${i}` });
      expect(ok.statusCode).toBe(201);
    }

    const sixth = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Go team 6' });
    expect(sixth.statusCode).toBe(429);
  });
});

describe('KRIKBUZZ LIVE — Day 4 Async AI Commentary (Mocked Gemini)', () => {
  test('ball broadcasts immediately without waiting for slow Gemini, then emits commentary update', async () => {
    let resolveGemini;
    let markGeminiCalled;
    const geminiCalled = new Promise((resolve) => {
      markGeminiCalled = resolve;
    });

    geminiService.generateText.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveGemini = resolve;
          markGeminiCalled();
        })
    );

    const ws = await openAndSyncWs('matchId=demo&since=0');
    const ballPromise = waitForType(ws, 'ball');

    const start = Date.now();
    const simResult = await simulateNextBall('demo', { runs: 4 });
    const ballEvent = await ballPromise;
    const elapsedMs = Date.now() - start;

    // Original ball broadcast must NOT wait for Gemini!
    expect(elapsedMs).toBeLessThan(1000);
    expect(ballEvent.seq).toBe(simResult.ball.seq);

    await geminiCalled;
    const commentaryPromise = waitForType(ws, 'commentary');
    resolveGemini('Cracked cleanly through the covers for four runs!');
    const commentaryEvent = await commentaryPromise;

    expect(commentaryEvent).toMatchObject({
      type: 'commentary',
      matchId: 'demo',
      seq: simResult.ball.seq,
      source: 'gemini',
      commentary: 'Cracked cleanly through the covers for four runs!',
    });

    // Original ball count stays 1 (no extra ball created), scoring intact
    expect(await Ball.countDocuments({ matchId: 'demo' })).toBe(1);
    const saved = await Ball.findOne({ matchId: 'demo', seq: simResult.ball.seq }).lean();
    expect(saved.runs).toBe(4);
    expect(saved.totalRuns).toBe(4);
    expect(saved.commentarySource).toBe('gemini');

    // Re-running commentary for same ball is a no-op (no duplicate commentary)
    const dup = await generateCommentaryForBall(simResult.ball);
    expect(dup).toBeNull();

    await closeWs(ws);
  });

  test('validateCommentary rejects hallucinated wickets/sixes and triggers template fallback', async () => {
    const dotBall = { runs: 0, isWicket: false };
    expect(validateCommentary('WICKET! Bowled out middle stump!', dotBall)).toBeNull();
    expect(validateCommentary('Huge six into the crowd!', dotBall)).toBeNull();

    geminiService.generateText.mockResolvedValue('WICKET! Clean bowled!');
    const simResult = await simulateNextBall('demo', { runs: 1 });
    await new Promise((r) => setTimeout(r, 150));

    const saved = await Ball.findOne({ matchId: 'demo', seq: simResult.ball.seq }).lean();
    expect(saved.commentarySource).toBe('template');
    expect(saved.commentary).toMatch(/one run/i);
  });

  test('Gemini timeout/error triggers immediate template commentary fallback', async () => {
    geminiService.generateText.mockRejectedValue(
      new geminiService.GeminiError('Quota hit', 'AI_QUOTA_EXCEEDED')
    );

    const simResult = await simulateNextBall('demo', { runs: 6 });
    await new Promise((r) => setTimeout(r, 150));

    const saved = await Ball.findOne({ matchId: 'demo', seq: simResult.ball.seq }).lean();
    expect(saved.commentarySource).toBe('template');
    expect(saved.commentary).toMatch(/six/i);
  });
});

describe('KRIKBUZZ LIVE — Day 4 Ask the Match & Numeric Verification', () => {
  test('answers valid question using grounded DB stats and never exposes API key', async () => {
    await simulateNextBall('demo', { runs: 4 });
    await simulateNextBall('demo', { runs: 6 });

    geminiService.generateText.mockResolvedValue(
      JSON.stringify({
        answer: 'Mumbai Mavericks have scored 10 runs without losing a wicket.',
        status: 'answered',
        citedNumbers: [10],
      })
    );

    const res = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'What is the current score?' });

    expect(res.statusCode).toBe(200);
    expect(res.body.answer).toContain('10');
    expect(res.body.source).toBe('gemini');
    expect(JSON.stringify(res.body)).not.toContain('mock_test_key_never_used_externally');

    // Confirm MongoDB stats were actually supplied in the Ask the Match prompt
    const askCall = geminiService.generateText.mock.calls.find((call) =>
      String(call[0]?.prompt || '').includes('<MATCH_DATA>')
    );
    expect(askCall).toBeTruthy();
    expect(askCall[0].prompt).toContain('"totalRuns":10');
  });

  test('rejects hallucinated numeric claims and falls back to verified DB answer', async () => {
    await simulateNextBall('demo', { runs: 4 }); // actual score = 4

    expect(verifyAnswerNumbers('They scored 99 runs.', [99], new Set([0, 1, 2, 4, 6])).valid).toBe(false);

    geminiService.generateText.mockResolvedValue(
      JSON.stringify({
        answer: 'Mumbai Mavericks have scored 99 runs.',
        status: 'answered',
        citedNumbers: [99],
      })
    );

    const res = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'What is the current score?' });

    expect(res.statusCode).toBe(200);
    expect(res.body.source).toBe('db_fallback_numeric_guard');
    expect(res.body.answer).toContain('4/0');
    expect(res.body.answer).not.toContain('99');
  });

  test('handles empty question (400), invalid match (404), unavailable/timeout/API errors safely', async () => {
    const empty = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: '   ' });
    expect(empty.statusCode).toBe(400);

    const missingMatch = await request(app)
      .post('/api/matches/no-such-match/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'What is the score?' });
    expect(missingMatch.statusCode).toBe(404);

    geminiService.generateText.mockResolvedValue(
      JSON.stringify({
        answer: 'I can only answer questions about the current match.',
        status: 'refused',
        citedNumbers: [],
      })
    );
    const unrelated = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'Give me a pasta recipe' });
    expect(unrelated.statusCode).toBe(200);
    expect(unrelated.body.status).toBe('refused');

    geminiService.generateText.mockRejectedValue(
      new geminiService.GeminiError('Timed out', 'AI_TIMEOUT')
    );
    await simulateNextBall('demo', { runs: 2 });
    const timeoutRes = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'What is the current score?' });
    expect(timeoutRes.statusCode).toBe(200);
    expect(timeoutRes.body.source).toBe('db_fallback');
    expect(timeoutRes.body.answer).toContain('2/0');
  });
});
