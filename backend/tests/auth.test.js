const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { hashPassword, verifyPassword, validatePassword } = require('../src/utils/password');
const { pool } = require('../src/config/db');
const { sessionStore } = require('../src/config/session');
const { authorize, safeUser } = require('../src/middleware/auth');
after(async () => {
  sessionStore.close();
  await pool.end();
});

test('bcrypt password hashing verifies the supplied password only', async () => {
  const hash = await hashPassword('valid long passphrase');
  assert.match(hash, /^\$2[aby]\$12\$/);
  assert.equal(await verifyPassword('valid long passphrase', hash), true);
  assert.equal(await verifyPassword('another long passphrase', hash), false);
});

test('password utility rejects unsupported lengths without truncation', () => {
  assert.throws(() => validatePassword('short'));
  assert.throws(() => validatePassword('é'.repeat(37)));
  assert.doesNotThrow(() => validatePassword('a'.repeat(72)));
});

test('protected auth route rejects a request without a session', async () => {
  const app = require('../src/app');
  const response = await request(app).get('/api/v1/auth/me');
  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, 'UNAUTHENTICATED');
});

test('state changing login request requires a CSRF token', async () => {
  const app = require('../src/app');
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ username: 'x', password: 'x' });
  assert.equal(response.status, 403);
});

test('role middleware rejects a cashier from administrator routes', async () => {
  const middleware = authorize('admin');
  const req = { user: { role: 'cashier' } };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let proceeded = false;
  middleware(req, res, () => {
    proceeded = true;
  });
  assert.equal(proceeded, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error.code, 'FORBIDDEN');
});

test('safe user serializer never returns a password hash', () => {
  const user = safeUser({
    id: 4,
    first_name: 'A',
    last_name: 'B',
    username: 'ab',
    email: null,
    is_active: 1,
    role: 'admin',
    password_hash: 'secret-hash',
  });
  assert.equal(user.role, 'admin');
  assert.equal(Object.hasOwn(user, 'password_hash'), false);
  assert.equal(Object.hasOwn(user, 'passwordHash'), false);
});
