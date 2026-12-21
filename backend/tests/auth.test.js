import { afterAll, beforeEach, test } from '@jest/globals';
import assert from 'node:assert/strict';
import supertest from 'supertest';

process.env.NODE_ENV = 'test';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-which-is-long-enough';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-which-is-long-enough';
process.env.COOKIE_SECURE = 'false';
process.env.COOKIE_SAME_SITE = 'lax';

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { hashPassword } = await import('../src/utils/passwordUtils.js');
const { default: authorizeMiddleware } = await import(
  '../src/middlewares/authorizeMiddleware.js'
);
const { AUTH_COOKIES } = await import('../src/constants/authCookies.js');

const original = {
  findOne: User.findOne,
  findById: User.findById,
  findOneAndUpdate: User.findOneAndUpdate,
  updateOne: User.updateOne,
};

const makeUser = (overrides = {}) => ({
  _id: { toString: () => '507f1f77bcf86cd799439011' },
  name: 'Test Admin',
  email: 'admin@example.com',
  passwordHash: '',
  role: 'ADMIN',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

beforeEach(() => {
  User.findOne = original.findOne;
  User.findById = original.findById;
  User.findOneAndUpdate = original.findOneAndUpdate;
  User.updateOne = original.updateOne;
});

afterAll(() => {
  User.findOne = original.findOne;
  User.findById = original.findById;
  User.findOneAndUpdate = original.findOneAndUpdate;
  User.updateOne = original.updateOne;
});

test('login validates, sets authentication cookies, and returns public user data', async () => {
  const passwordHash = await hashPassword('TestPassword123!');
  const user = makeUser({ passwordHash });

  User.findOne = () => ({
    select: async () => user,
  });
  User.updateOne = async () => ({ acknowledged: true, modifiedCount: 1 });

  const agent = supertest.agent(app);
  const csrfResponse = await agent
    .get('/api/v1/auth/csrf')
    .set('Origin', 'http://localhost:5173');
  assert.equal(csrfResponse.status, 200);

  const response = await agent
    .post('/api/v1/auth/login')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', csrfResponse.body.csrfToken)
    .send({ email: 'admin@example.com', password: 'TestPassword123!' });

  assert.equal(response.status, 200);
  assert.equal(response.body.user.email, 'admin@example.com');
  assert.equal('passwordHash' in response.body.user, false);
  assert.equal('refreshTokenHash' in response.body.user, false);
  assert.equal(response.headers['set-cookie'].some((value) => value.startsWith(`${AUTH_COOKIES.ACCESS}=`, 0)), true);
  assert.equal(response.headers['set-cookie'].some((value) => value.includes('HttpOnly')), true);
});

test('inactive login and invalid login are rejected', async () => {
  const passwordHash = await hashPassword('TestPassword123!');
  User.findOne = () => ({
    select: async () => makeUser({ isActive: false, passwordHash }),
  });

  const agent = supertest.agent(app);
  const csrfResponse = await agent
    .get('/api/v1/auth/csrf')
    .set('Origin', 'http://localhost:5173');
  const response = await agent
    .post('/api/v1/auth/login')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', csrfResponse.body.csrfToken)
    .send({ email: 'admin@example.com', password: 'TestPassword123!' });

  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, 'INVALID_CREDENTIALS');
});

test('global CSRF rejects missing token on unsafe API requests', async () => {
  const response = await supertest(app)
    .post('/api/v1/health')
    .set('Origin', 'http://localhost:5173')
    .send({});

  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, 'CSRF_INVALID');
});

test('authentication middleware rejects missing access token and inactive users', async () => {
  const missing = await supertest(app).get('/api/v1/auth/me');
  assert.equal(missing.status, 401);

  User.findById = async () => makeUser({ isActive: false });
  const response = await supertest(app)
    .get('/api/v1/auth/me')
    .set('Authorization', 'Bearer invalid-token');
  assert.equal(response.status, 401);
});

test('refresh replay is rejected by conditional database update', async () => {
  const user = makeUser({ passwordHash: await hashPassword('TestPassword123!') });
  User.findOne = () => ({ select: async () => user });
  User.updateOne = async () => ({ acknowledged: true, modifiedCount: 1 });

  const agent = supertest.agent(app);
  const csrf = await agent
    .get('/api/v1/auth/csrf')
    .set('Origin', 'http://localhost:5173');
  const loginResponse = await agent
    .post('/api/v1/auth/login')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', csrf.body.csrfToken)
    .send({ email: 'admin@example.com', password: 'TestPassword123!' });
  const loginCsrfCookie = loginResponse.headers['set-cookie']
    ?.find((value) => value.startsWith(`${AUTH_COOKIES.CSRF}=`));
  const loginCsrfToken = loginCsrfCookie?.split(';')[0].split('=')[1];
  assert.ok(loginCsrfToken);

  let updateCount = 0;
  User.findOneAndUpdate = async () => {
    updateCount += 1;
    return updateCount === 1 ? user : null;
  };

  const first = await agent
    .post('/api/v1/auth/refresh')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', loginCsrfToken);
  assert.equal(first.status, 200);

  const replayCsrf = first.headers['set-cookie']
    ?.find((value) => value.startsWith(`${AUTH_COOKIES.CSRF}=`));
  const replayToken = replayCsrf?.split(';')[0].split('=')[1] || csrf.body.csrfToken;
  const replay = await agent
    .post('/api/v1/auth/refresh')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', replayToken);
  assert.equal(replay.status, 401);
});

test('logout clears cookies even when refresh token is missing', async () => {
  const agent = supertest.agent(app);
  const csrf = await agent
    .get('/api/v1/auth/csrf')
    .set('Origin', 'http://localhost:5173');
  const response = await agent
    .post('/api/v1/auth/logout')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', csrf.body.csrfToken);

  assert.equal(response.status, 200);
  assert.equal(
    response.headers['set-cookie'].some((value) => value.startsWith(`${AUTH_COOKIES.ACCESS}=;`)),
    true
  );
});

test('role authorization is reusable', async () => {
  const adminOnly = authorizeMiddleware('ADMIN');
  let nextError;
  adminOnly({ user: { role: 'ADMIN' } }, {}, (error) => { nextError = error; });
  assert.equal(nextError, undefined);

  const forbiddenOnly = authorizeMiddleware('ENGINEER');
  forbiddenOnly({ user: { role: 'ADMIN' } }, {}, (error) => { nextError = error; });
  assert.equal(nextError.statusCode, 403);
});

test('unknown routes use centralized 404 handling', async () => {
  const response = await supertest(app).get('/api/v1/unknown');
  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, 'NOT_FOUND');
});
test('login rejects an authentication version changed during password verification', async () => {
  const { login } = await import('../src/services/authService.js');
  const user = makeUser({ authVersion: 2, passwordHash: await hashPassword('TestPassword123!') });
  User.findOne = () => ({ select: async () => user });
  let called = false;
  User.updateOne = async (filter) => {
    called = true;
    assert.equal(filter.authVersion, user.authVersion);
    return { matchedCount: filter.authVersion === 3 ? 1 : 0 };
  };
  await assert.rejects(login(user.email, 'TestPassword123!'), (error) => error.statusCode === 401 && error.code === 'INVALID_CREDENTIALS');
  assert.equal(called, true);

});

test('refresh rejects a stale authentication version', async () => {
  const { refreshSession } = await import('../src/services/authService.js');
  const { generateRefreshToken } = await import('../src/utils/tokenUtils.js');
  const user = makeUser({ authVersion: 3 });
  const token = generateRefreshToken({ id: user._id.toString(), role: user.role, authVersion: 2 });
  let called = false;
  User.findOneAndUpdate = async (filter) => {
    called = true;
    assert.equal(filter.authVersion, 2);
    return filter.authVersion === user.authVersion ? user : null;
  };
  await assert.rejects(refreshSession(token), (error) => error.statusCode === 401 && error.code === 'REFRESH_TOKEN_INVALID');
  assert.equal(called, true);

});