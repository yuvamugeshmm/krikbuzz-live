process.env.JWT_SECRET = 'test_jwt_secret_for_jest_only_12345';
process.env.NODE_ENV = 'test';

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri(), { dbName: 'krikbuzz_live_test' });
});

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('KRIKBUZZ LIVE — Day 1 API & Auth Tests', () => {
  test('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('POST /api/auth/signup creates a fan account and never returns password hash', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Test Fan',
        email: 'fan@example.com',
        password: 'StrongPassword123',
        role: 'admin', // Must be ignored — public signup is always "fan"
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      name: 'Test Fan',
      email: 'fan@example.com',
      role: 'fan',
    });
    expect(res.body.user.id).toBeTruthy();
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();

    // Confirm password is stored hashed in MongoDB
    const dbUser = await User.findOne({ email: 'fan@example.com' }).select('+passwordHash');
    expect(dbUser).not.toBeNull();
    expect(dbUser.role).toBe('fan');
    expect(dbUser.passwordHash).not.toBe('StrongPassword123');
    expect(await bcrypt.compare('StrongPassword123', dbUser.passwordHash)).toBe(true);
  });

  test('POST /api/auth/signup rejects duplicate email', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'First Fan',
      email: 'duplicate@example.com',
      password: 'StrongPassword123',
    });

    const res = await request(app).post('/api/auth/signup').send({
      name: 'Second Fan',
      email: 'DUPLICATE@example.com',
      password: 'AnotherPassword123',
    });

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });

  test('POST /api/auth/login succeeds with valid credentials', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Login Fan',
      email: 'login@example.com',
      password: 'StrongPassword123',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'StrongPassword123',
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      name: 'Login Fan',
      email: 'login@example.com',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('POST /api/auth/login rejects invalid password', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Secure Fan',
      email: 'secure@example.com',
      password: 'StrongPassword123',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'secure@example.com',
      password: 'WrongPassword999',
    });

    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/invalid/i);
  });

  test('JWT auth middleware rejects missing/invalid tokens and accepts valid token', async () => {
    const noTokenRes = await request(app).get('/api/auth/me');
    expect(noTokenRes.statusCode).toBe(401);

    const badTokenRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-jwt');
    expect(badTokenRes.statusCode).toBe(401);

    const signupRes = await request(app).post('/api/auth/signup').send({
      name: 'Auth Fan',
      email: 'auth@example.com',
      password: 'StrongPassword123',
    });

    const validRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${signupRes.body.token}`);

    expect(validRes.statusCode).toBe(200);
    expect(validRes.body.user.email).toBe('auth@example.com');
  });

  test('Fan cannot access admin-only route (403)', async () => {
    const signupRes = await request(app).post('/api/auth/signup').send({
      name: 'Regular Fan',
      email: 'regularfan@example.com',
      password: 'StrongPassword123',
    });

    const res = await request(app)
      .get('/api/admin/status')
      .set('Authorization', `Bearer ${signupRes.body.token}`);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/forbidden/i);
  });

  test('Admin can access admin-only route (200)', async () => {
    const passwordHash = await bcrypt.hash('AdminPassword123!', 10);
    await User.create({
      name: 'Site Admin',
      email: 'admin@example.com',
      passwordHash,
      role: 'admin',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'AdminPassword123!',
    });

    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.user.role).toBe('admin');

    const res = await request(app)
      .get('/api/admin/status')
      .set('Authorization', `Bearer ${loginRes.body.token}`);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', role: 'admin' });
  });

  test('POST /api/auth/admin/login blocks fan accounts (403) and allows admin (200)', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Fan Trying Admin',
      email: 'fantry@example.com',
      password: 'StrongPassword123',
    });

    const fanAttempt = await request(app).post('/api/auth/admin/login').send({
      email: 'fantry@example.com',
      password: 'StrongPassword123',
    });
    expect(fanAttempt.statusCode).toBe(403);
    expect(fanAttempt.body.message).toMatch(/admin privileges/i);

    const adminHash = await bcrypt.hash('AdminPassword123!', 10);
    await User.create({
      name: 'Portal Admin',
      email: 'portaladmin@example.com',
      passwordHash: adminHash,
      role: 'admin',
    });

    const adminAttempt = await request(app).post('/api/auth/admin/login').send({
      email: 'portaladmin@example.com',
      password: 'AdminPassword123!',
    });
    expect(adminAttempt.statusCode).toBe(200);
    expect(adminAttempt.body.token).toBeTruthy();
    expect(adminAttempt.body.user.role).toBe('admin');
  });
});
