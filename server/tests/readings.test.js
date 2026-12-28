const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, pool, request, setupDatabase, closeDatabase, createUser, authed, addReading } = require('./helpers');
const { todayString, validateReadingInput } = require('../src/utils/validation');

const DAY = '2026-10-15';
const valid = (overrides = {}) => ({ readingDate: DAY, timeSlot: 'morning', value: 95, ...overrides });

describe('Readings API', () => {
  let alice;
  let bob;

  before(async () => {
    await setupDatabase();
    alice = await createUser('Alice');
    bob = await createUser('Bob');
  });
  after(closeDatabase);

  test('adds a valid reading', async () => {
    const res = await addReading(alice.token, valid());
    assert.equal(res.status, 201);
    assert.equal(res.body.message, 'Reading added successfully.');
    assert.deepEqual(
      { d: res.body.data.reading.readingDate, s: res.body.data.reading.timeSlot, v: res.body.data.reading.value },
      { d: DAY, s: 'morning', v: 95 },
    );
  });

  test('rejects a missing value', async () => {
    for (const body of [{ readingDate: DAY, timeSlot: 'after_lunch' }, valid({ timeSlot: 'after_lunch', value: '' }), valid({ timeSlot: 'after_lunch', value: null })]) {
      const res = await addReading(alice.token, body);
      assert.equal(res.status, 400);
      assert.equal(res.body.message, 'Please enter a glucose value.');
    }
  });

  test('rejects values below 40, above 600, decimals and non-numbers', async () => {
    for (const value of [39, 601, 0, -50, 95.5, '95.5', 'abc', true, [100]]) {
      const res = await addReading(alice.token, valid({ timeSlot: 'after_lunch', value }));
      assert.equal(res.status, 400, `value ${JSON.stringify(value)}`);
      assert.equal(res.body.message, 'Value must be between 40 and 600 mg/dl.');
    }
    assert.equal((await addReading(alice.token, valid({ timeSlot: 'after_lunch', value: 40 }))).status, 201); // boundary ok
    assert.equal((await addReading(alice.token, valid({ timeSlot: 'after_dinner', value: 600 }))).status, 201); // boundary ok
    await pool.query("DELETE FROM glucose_readings WHERE user_id = $1 AND reading_date = $2 AND time_slot IN ('after_lunch','after_dinner')", [alice.user.id, DAY]);
  });

  test('rejects a future date, an impossible date and an invalid time slot', async () => {
    const future = new Date();
    future.setDate(future.getDate() + 1);
    const tomorrow = todayString(future);
    let res = await addReading(alice.token, valid({ readingDate: tomorrow, timeSlot: 'after_breakfast' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Date cannot be in the future.');

    assert.equal((await addReading(alice.token, valid({ readingDate: '2026-02-31', timeSlot: 'after_breakfast' }))).status, 400);
    assert.equal((await addReading(alice.token, valid({ readingDate: 'yesterday', timeSlot: 'after_breakfast' }))).status, 400);
    res = await addReading(alice.token, valid({ timeSlot: 'midnight' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Please choose a valid time slot.');
  });

  test('today is accepted (not treated as the future)', async () => {
    const res = await addReading(bob.token, valid({ readingDate: todayString(), timeSlot: 'morning' }));
    assert.equal(res.status, 201);
  });

  test('rejects a duplicate slot on the same date with a friendly message', async () => {
    const res = await addReading(alice.token, valid({ value: 120 }));
    assert.equal(res.status, 409);
    assert.equal(res.body.message, 'You already have an Morning (fasting) reading for this date.');
    // Another user may use the same slot/date.
    assert.equal((await addReading(bob.token, valid())).status, 201);
  });

  test('rejects a fifth reading on the same day', async () => {
    const date = '2026-09-01';
    for (const slot of ['morning', 'after_breakfast', 'after_lunch', 'after_dinner']) {
      assert.equal((await addReading(alice.token, valid({ readingDate: date, timeSlot: slot }))).status, 201);
    }
    const res = await addReading(alice.token, valid({ readingDate: date, timeSlot: 'morning' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'You can add only 4 readings per day.');
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM glucose_readings WHERE user_id = $1 AND reading_date = $2', [alice.user.id, date]);
    assert.equal(count.rows[0].n, 4);
  });

  test('simultaneous requests cannot create duplicates or exceed four per day', async () => {
    const carol = await createUser('Carol');
    const date = '2026-08-10';
    const slots = ['morning', 'after_breakfast', 'after_lunch', 'after_dinner'];
    // 12 requests at the same moment: every slot three times.
    const responses = await Promise.all(
      [...slots, ...slots, ...slots].map((slot, i) => addReading(carol.token, valid({ readingDate: date, timeSlot: slot, value: 90 + i }))),
    );
    const created = responses.filter((r) => r.status === 201).length;
    assert.equal(created, 4);
    assert.ok(responses.every((r) => [201, 400, 409].includes(r.status)), 'only expected statuses');
    const rows = await pool.query('SELECT time_slot FROM glucose_readings WHERE user_id = $1 AND reading_date = $2', [carol.user.id, date]);
    assert.equal(rows.rows.length, 4);
    assert.equal(new Set(rows.rows.map((r) => r.time_slot)).size, 4);
  });

  test('the database itself rejects duplicates and out-of-range values', async () => {
    const dave = await createUser('Dave');
    await pool.query("INSERT INTO glucose_readings (user_id, reading_date, time_slot, value) VALUES ($1, '2026-07-01', 'morning', 100)", [dave.user.id]);
    await assert.rejects(
      pool.query("INSERT INTO glucose_readings (user_id, reading_date, time_slot, value) VALUES ($1, '2026-07-01', 'morning', 101)", [dave.user.id]),
      (err) => err.code === '23505',
    );
    await assert.rejects(
      pool.query("INSERT INTO glucose_readings (user_id, reading_date, time_slot, value) VALUES ($1, '2026-07-02', 'morning', 39)", [dave.user.id]),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      pool.query("INSERT INTO glucose_readings (user_id, reading_date, time_slot, value) VALUES ($1, '2026-07-02', 'brunch', 100)", [dave.user.id]),
      (err) => err.code === '23514',
    );
  });

  test('lists only the user\'s own readings, newest date first', async () => {
    const res = await request(app).get('/api/readings').set(authed(bob.token));
    assert.equal(res.status, 200);
    const list = res.body.data.readings;
    assert.equal(list.length, 2); // bob: today + DAY
    const dates = list.map((r) => r.readingDate);
    assert.deepEqual(dates, [...dates].sort().reverse());
    assert.equal(res.body.data.pagination.total, 2);

    const empty = await createUser('Empty');
    const none = await request(app).get('/api/readings').set(authed(empty.token));
    assert.deepEqual(none.body.data.readings, []);
  });

  test('pagination returns the requested page and the right totals', async () => {
    const total = (await pool.query('SELECT COUNT(*)::int AS n FROM glucose_readings WHERE user_id = $1', [alice.user.id])).rows[0].n;
    assert.ok(total >= 5);
    const page1 = (await request(app).get('/api/readings?page=1&limit=3').set(authed(alice.token))).body.data;
    const page2 = (await request(app).get('/api/readings?page=2&limit=3').set(authed(alice.token))).body.data;
    assert.equal(page1.readings.length, 3);
    assert.equal(page2.readings.length, Math.min(3, total - 3));
    assert.equal(page2.pagination.total, total);
    assert.equal(page2.pagination.totalPages, Math.ceil(total / 3));
    const ids = new Set([...page1.readings, ...page2.readings].map((r) => r.id));
    assert.equal(ids.size, page1.readings.length + page2.readings.length); // no overlap between pages
  });

  test('user cannot read, edit or delete another user\'s reading', async () => {
    const created = await addReading(alice.token, valid({ readingDate: '2026-06-01', timeSlot: 'after_dinner', value: 150 }));
    const id = created.body.data.reading.id;

    assert.equal((await request(app).get(`/api/readings/${id}`).set(authed(bob.token))).status, 404);
    const put = await request(app).put(`/api/readings/${id}`).set(authed(bob.token)).send(valid({ readingDate: '2026-06-01', timeSlot: 'after_dinner', value: 10 }));
    assert.equal(put.status, 400); // invalid value is caught first
    const put2 = await request(app).put(`/api/readings/${id}`).set(authed(bob.token)).send(valid({ readingDate: '2026-06-01', timeSlot: 'after_dinner', value: 99 }));
    assert.equal(put2.status, 404);
    assert.equal((await request(app).delete(`/api/readings/${id}`).set(authed(bob.token))).status, 404);

    const stillThere = await pool.query('SELECT value FROM glucose_readings WHERE id = $1', [id]);
    assert.equal(stillThere.rows[0].value, 150); // untouched
    assert.equal((await request(app).get(`/api/readings/${id}`).set(authed(alice.token))).status, 200);
  });

  test('a user_id sent in the body is ignored (the token decides the owner)', async () => {
    const res = await addReading(bob.token, { ...valid({ readingDate: '2026-05-05', timeSlot: 'morning' }), user_id: alice.user.id, userId: alice.user.id });
    assert.equal(res.status, 201);
    const row = await pool.query('SELECT user_id FROM glucose_readings WHERE id = $1', [res.body.data.reading.id]);
    assert.equal(row.rows[0].user_id, bob.user.id);
  });

  test('updates a reading and refreshes updated_at', async () => {
    const created = await addReading(alice.token, valid({ readingDate: '2026-04-01', timeSlot: 'morning', value: 100 }));
    const id = created.body.data.reading.id;
    await new Promise((r) => setTimeout(r, 15));
    const res = await request(app).put(`/api/readings/${id}`).set(authed(alice.token)).send({ readingDate: '2026-04-01', timeSlot: 'after_lunch', value: 133 });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.reading.value, 133);
    assert.equal(res.body.data.reading.timeSlot, 'after_lunch');
    assert.ok(new Date(res.body.data.reading.updatedAt) > new Date(res.body.data.reading.createdAt));
  });

  test('update can keep its own slot, but cannot take a slot that is already used', async () => {
    const a = await addReading(alice.token, valid({ readingDate: '2026-03-01', timeSlot: 'morning', value: 90 }));
    await addReading(alice.token, valid({ readingDate: '2026-03-01', timeSlot: 'after_lunch', value: 140 }));
    const id = a.body.data.reading.id;

    const same = await request(app).put(`/api/readings/${id}`).set(authed(alice.token)).send({ readingDate: '2026-03-01', timeSlot: 'morning', value: 92 });
    assert.equal(same.status, 200);
    const clash = await request(app).put(`/api/readings/${id}`).set(authed(alice.token)).send({ readingDate: '2026-03-01', timeSlot: 'after_lunch', value: 92 });
    assert.equal(clash.status, 409);
  });

  test('update cannot move a reading onto a day that already has four', async () => {
    const created = await addReading(alice.token, valid({ readingDate: '2026-02-01', timeSlot: 'morning', value: 90 }));
    // 2026-09-01 already has four readings (see the fifth-reading test).
    const res = await request(app).put(`/api/readings/${created.body.data.reading.id}`).set(authed(alice.token)).send({ readingDate: '2026-09-01', timeSlot: 'morning', value: 90 });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'You can add only 4 readings per day.');
  });

  test('update validates input again and returns 404 for unknown ids', async () => {
    const created = await addReading(alice.token, valid({ readingDate: '2026-01-05', timeSlot: 'morning', value: 90 }));
    const id = created.body.data.reading.id;
    const bad = await request(app).put(`/api/readings/${id}`).set(authed(alice.token)).send({ readingDate: '2026-01-05', timeSlot: 'morning', value: 700 });
    assert.equal(bad.status, 400);
    assert.equal((await request(app).put('/api/readings/999999').set(authed(alice.token)).send(valid())).status, 404);
  });

  test('deletes a reading', async () => {
    const created = await addReading(alice.token, valid({ readingDate: '2025-12-24', timeSlot: 'morning', value: 90 }));
    const id = created.body.data.reading.id;
    const res = await request(app).delete(`/api/readings/${id}`).set(authed(alice.token));
    assert.equal(res.status, 200);
    assert.equal(res.body.message, 'Reading deleted successfully.');
    assert.equal((await request(app).get(`/api/readings/${id}`).set(authed(alice.token))).status, 404);
    assert.equal((await request(app).delete(`/api/readings/${id}`).set(authed(alice.token))).status, 404);
  });

  test('malformed ids are rejected and SQL injection text is harmless', async () => {
    assert.equal((await request(app).get('/api/readings/abc').set(authed(alice.token))).status, 400);
    assert.equal((await request(app).get("/api/readings/1%20OR%201=1").set(authed(alice.token))).status, 400);
    const res = await addReading(alice.token, { readingDate: "2026-01-01'; DROP TABLE users;--", timeSlot: 'morning', value: 100 });
    assert.equal(res.status, 400);
    const stillThere = await pool.query('SELECT COUNT(*)::int AS n FROM users');
    assert.ok(stillThere.rows[0].n > 0);
  });

  test('validateReadingInput unit checks', () => {
    assert.deepEqual(validateReadingInput({ value: '120', timeSlot: 'morning', readingDate: '2026-01-01' }, '2026-01-02').data.value, 120);
    assert.equal(validateReadingInput({ value: 100, timeSlot: 'morning', readingDate: '2026-01-03' }, '2026-01-02').error, 'Date cannot be in the future.');
    assert.equal(validateReadingInput(undefined).error, 'Please enter a glucose value.');
  });
});
