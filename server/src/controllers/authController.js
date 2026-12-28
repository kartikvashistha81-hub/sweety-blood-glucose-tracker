const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { HttpError, respond } = require('../utils/httpError');
const { validateSignupInput, validateLoginInput } = require('../utils/validation');

const SALT_ROUNDS = 10;
// Compared against when the email is unknown so both login failures take similar time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', SALT_ROUNDS);

const publicUser = (row) => ({ id: row.id, name: row.name, email: row.email });

function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

async function signup(req, res) {
  const { error, data } = validateSignupInput(req.body);
  if (error) throw new HttpError(400, error);

  const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
  try {
    const result = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
      [data.name, data.email, passwordHash],
    );
    const user = result.rows[0];
    return respond(res, 201, 'Account created successfully.', { user: publicUser(user), token: signToken(user.id) });
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'An account with this email already exists.');
    throw err;
  }
}

async function login(req, res) {
  const { error, data } = validateLoginInput(req.body);
  if (error) throw new HttpError(400, error);

  const result = await pool.query('SELECT id, name, email, password_hash FROM users WHERE email = $1', [data.email]);
  const user = result.rows[0];
  const matches = await bcrypt.compare(data.password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !matches) throw new HttpError(401, 'Invalid email or password.');

  return respond(res, 200, 'Logged in successfully.', { user: publicUser(user), token: signToken(user.id) });
}

async function me(req, res) {
  const result = await pool.query('SELECT id, name, email, created_at FROM users WHERE id = $1', [req.userId]);
  if (!result.rows[0]) throw new HttpError(401, 'Your account no longer exists. Please log in again.');
  return respond(res, 200, 'Profile loaded.', { user: result.rows[0] });
}

module.exports = { signup, login, me };
