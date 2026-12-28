const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { app, pool, request, setupDatabase, closeDatabase, createUser, authed } = require('./helpers');

describe('Auth API', () => {
  before(setupDatabase);
  after(closeDatabase);

  test('signup succeeds, hashes the password and never returns the hash', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Asha', email: 'Asha@Example.com', password: 'Secret123' });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, 'asha@example.com'); // lower-cased
    assert.ok(res.body.data.token);
    assert.equal(JSON.stringify(res.body).includes('password'), false);

    const row = (await pool.query('SELECT password_hash FROM users WHERE email = $1', ['asha@example.com'])).rows[0];
    assert.match(row.password_hash, /^\$2[aby]\$10\$/); // bcrypt hash, cost 10
    assert.notEqual(row.password_hash, 'Secret123');
  });

  test('duplicate email registration is rejected with 409 (even with different letter case)', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Other', email: 'ASHA@example.com', password: 'Another123' });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, 'An account with this email already exists.');
  });

  test('signup validates name, email and password strength', async () => {
    const cases = [
      [{ email: 'a@b.com', password: 'Secret123' }, 'Name is required.'],
      [{ name: 'A', email: 'not-an-email', password: 'Secret123' }, 'Please enter a valid email address.'],
      [{ name: 'A', email: 'a@b.com', password: 'short1' }, 'Password must be at least 8 characters.'],
      [{ name: 'A', email: 'a@b.com', password: 'onlyletters' }, 'Password must contain at least one letter and one number.'],
    ];
    for (const [body, message] of cases) {
      const res = await request(app).post('/api/auth/signup').send(body);
      assert.equal(res.status, 400);
      assert.equal(res.body.message, message);
    }
  });

  test('login succeeds with the right password and returns a signed JWT', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'Secret123' });
    assert.equal(res.status, 200);
    const payload = jwt.verify(res.body.data.token, process.env.JWT_SECRET);
    assert.equal(Number(payload.sub), res.body.data.user.id);
    assert.ok(payload.exp > payload.iat);
  });

  test('login with an invalid password or unknown email gives the same 401 message', async () => {
    const wrongPassword = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'WrongPass1' });
    const unknownEmail = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Secret123' });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.body.message, 'Invalid email or password.');
    assert.equal(unknownEmail.body.message, 'Invalid email or password.');
  });

  test('protected route without a token returns 401', async () => {
    for (const url of ['/api/auth/me', '/api/readings', '/api/reports/daily']) {
      const res = await request(app).get(url);
      assert.equal(res.status, 401, url);
      assert.equal(res.body.success, false);
    }
  });

  test('invalid, tampered and expired tokens are rejected', async () => {
    const { token, user } = await createUser();
    const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');
    assert.equal((await request(app).get('/api/auth/me').set(authed('not.a.jwt'))).status, 401);
    assert.equal((await request(app).get('/api/auth/me').set(authed(tampered))).status, 401);

    const expired = jwt.sign({ sub: String(user.id) }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set(authed(expired));
    assert.equal(res.status, 401);
    assert.match(res.body.message, /expired/i);

    const wrongSecret = jwt.sign({ sub: String(user.id) }, 'some-other-secret-value');
    assert.equal((await request(app).get('/api/auth/me').set(authed(wrongSecret))).status, 401);
  });

  test('GET /api/auth/me returns the current user without the password hash', async () => {
    const { token, user } = await createUser('Meera');
    const res = await request(app).get('/api/auth/me').set(authed(token));
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.id, user.id);
    assert.equal(res.body.data.user.name, 'Meera');
    assert.equal('password_hash' in res.body.data.user, false);
  });

  test('health endpoint is public and unknown routes return a JSON 404', async () => {
    assert.equal((await request(app).get('/api/health')).status, 200);
    const res = await request(app).get('/api/nope');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  test('malformed JSON returns 400 without leaking internals', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Request body is not valid JSON.');
  });
});
