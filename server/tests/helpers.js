// Shared test setup. Tests run against a REAL PostgreSQL database named in TEST_DATABASE_URL.
// A safety check refuses to run unless the database name contains "test", because the tests
// delete all rows from the users and glucose_readings tables.
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const testUrl = process.env.TEST_DATABASE_URL || 'postgresql://postgres:password@localhost:5432/sweety_test';
const dbName = new URL(testUrl).pathname.replace('/', '');
if (!/test/i.test(dbName)) {
  throw new Error(`Refusing to run tests: database "${dbName}" does not look like a test database.`);
}

process.env.DATABASE_URL = testUrl;
process.env.JWT_SECRET = 'test-secret-for-automated-tests-only';
process.env.JWT_EXPIRES_IN = '1d';
process.env.CLIENT_URL = 'http://localhost:5173';

const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/config/db');

async function setupDatabase() {
  const schema = fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'schema.sql'), 'utf8');
  await pool.query(schema);
  await resetData();
}

async function resetData() {
  await pool.query('TRUNCATE glucose_readings, users RESTART IDENTITY CASCADE');
}

async function closeDatabase() {
  await pool.end();
}

let counter = 0;
/** Creates a user through the real signup endpoint and returns { token, user, email }. */
async function createUser(name = 'Test User') {
  counter += 1;
  const email = `user${counter}_${Date.now()}@example.com`;
  const res = await request(app).post('/api/auth/signup').send({ name, email, password: 'Passw0rd!x' });
  if (res.status !== 201) throw new Error(`Signup failed in test helper: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.data.token, user: res.body.data.user, email };
}

const authed = (token) => ({ Authorization: `Bearer ${token}` });

const addReading = (token, body) => request(app).post('/api/readings').set(authed(token)).send(body);

/** Inserts a reading straight into the database (used to build report data quickly). */
async function insertReading(userId, readingDate, timeSlot, value) {
  await pool.query(
    'INSERT INTO glucose_readings (user_id, reading_date, time_slot, value) VALUES ($1, $2, $3, $4)',
    [userId, readingDate, timeSlot, value],
  );
}

module.exports = { app, pool, request, setupDatabase, resetData, closeDatabase, createUser, authed, addReading, insertReading };
