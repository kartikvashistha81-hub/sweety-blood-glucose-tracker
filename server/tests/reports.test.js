const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, setupDatabase, closeDatabase, createUser, authed, insertReading } = require('./helpers');
const { getDateRange, EMPTY_MESSAGE } = require('../src/services/reportService');

const get = (token, path) => request(app).get(path).set(authed(token));

describe('Report date ranges (pure logic)', () => {
  test('daily is only the selected date', () => {
    assert.deepEqual(getDateRange('daily', '2026-10-15'), { from: '2026-10-15', to: '2026-10-15' });
  });
  test('month-to-date is first of the month through the selected date', () => {
    assert.deepEqual(getDateRange('month-to-date', '2026-10-15'), { from: '2026-10-01', to: '2026-10-15' });
    assert.deepEqual(getDateRange('month-to-date', '2026-10-01'), { from: '2026-10-01', to: '2026-10-01' });
  });
  test('monthly is the whole previous calendar month', () => {
    assert.deepEqual(getDateRange('monthly', '2026-10-15'), { from: '2026-09-01', to: '2026-09-30' });
    assert.deepEqual(getDateRange('monthly', '2026-03-31'), { from: '2026-02-01', to: '2026-02-28' });
  });
  test('January looks back to December of the previous year', () => {
    assert.deepEqual(getDateRange('monthly', '2026-01-10'), { from: '2025-12-01', to: '2025-12-31' });
  });
  test('leap years and 30/31-day months are handled', () => {
    assert.deepEqual(getDateRange('monthly', '2024-03-05'), { from: '2024-02-01', to: '2024-02-29' });
    assert.deepEqual(getDateRange('monthly', '2026-05-20'), { from: '2026-04-01', to: '2026-04-30' });
    assert.deepEqual(getDateRange('monthly', '2026-08-02'), { from: '2026-07-01', to: '2026-07-31' });
  });
});

describe('Reports API', () => {
  let alice;
  let bob;

  before(async () => {
    await setupDatabase();
    alice = await createUser('Alice');
    bob = await createUser('Bob');

    // Alice, 15 Oct 2026 (the selected day): 90, 150, 121, 100
    await insertReading(alice.user.id, '2026-10-15', 'morning', 90);
    await insertReading(alice.user.id, '2026-10-15', 'after_breakfast', 150);
    await insertReading(alice.user.id, '2026-10-15', 'after_lunch', 121);
    await insertReading(alice.user.id, '2026-10-15', 'after_dinner', 100);
    // Earlier in October (inside month-to-date)
    await insertReading(alice.user.id, '2026-10-01', 'morning', 200);
    await insertReading(alice.user.id, '2026-10-10', 'morning', 70);
    // After the selected date (must be excluded from month-to-date)
    await insertReading(alice.user.id, '2026-10-16', 'morning', 500);
    // September (previous month): 30 Sep and 1 Sep are both included, 31 Aug and 1 Oct are not
    await insertReading(alice.user.id, '2026-09-01', 'morning', 110);
    await insertReading(alice.user.id, '2026-09-30', 'morning', 130);
    await insertReading(alice.user.id, '2026-09-15', 'after_lunch', 121);
    await insertReading(alice.user.id, '2026-08-31', 'morning', 55);
    // December 2025 for the January boundary
    await insertReading(alice.user.id, '2025-12-31', 'morning', 140);
    await insertReading(alice.user.id, '2025-12-01', 'morning', 100);
    await insertReading(alice.user.id, '2026-01-01', 'morning', 300);
    // Bob has readings on the same dates; they must never leak into Alice's numbers.
    await insertReading(bob.user.id, '2026-10-15', 'morning', 600);
    await insertReading(bob.user.id, '2026-09-10', 'morning', 40);
  });
  after(closeDatabase);

  test('daily report: highest, lowest, average (1 decimal), count and the individual readings', async () => {
    const res = await get(alice.token, '/api/reports/daily?date=2026-10-15');
    assert.equal(res.status, 200);
    const r = res.body.data.report;
    assert.equal(r.highest, 150);
    assert.equal(r.lowest, 90);
    assert.equal(r.average, 115.3); // (90+150+121+100)/4 = 115.25 -> 115.3
    assert.equal(r.count, 4);
    assert.deepEqual(r.range, { from: '2026-10-15', to: '2026-10-15' });
    assert.deepEqual(r.readings.map((x) => x.timeSlot), ['morning', 'after_breakfast', 'after_lunch', 'after_dinner']);
    assert.deepEqual(r.readings.map((x) => x.value), [90, 150, 121, 100]);
    assert.equal(r.empty, false);
  });

  test('average is rounded to one decimal place', async () => {
    const carol = await createUser('Carol');
    await insertReading(carol.user.id, '2026-10-15', 'morning', 120);
    await insertReading(carol.user.id, '2026-10-15', 'after_lunch', 121);
    await insertReading(carol.user.id, '2026-10-15', 'after_dinner', 121);
    const r = (await get(carol.token, '/api/reports/daily?date=2026-10-15')).body.data.report;
    assert.equal(r.average, 120.7); // 120.666...
  });

  test('month-to-date covers 1 Oct to 15 Oct inclusive only', async () => {
    const r = (await get(alice.token, '/api/reports/month-to-date?date=2026-10-15')).body.data.report;
    assert.deepEqual(r.range, { from: '2026-10-01', to: '2026-10-15' });
    assert.equal(r.count, 6); // 4 on the 15th + 1st + 10th; the 16th is excluded
    assert.equal(r.highest, 200);
    assert.equal(r.lowest, 70);
    assert.equal(r.average, 121.8); // 731 / 6 = 121.83
  });

  test('previous-month report covers the whole of September when the date is in October', async () => {
    const r = (await get(alice.token, '/api/reports/monthly?date=2026-10-15')).body.data.report;
    assert.deepEqual(r.range, { from: '2026-09-01', to: '2026-09-30' });
    assert.equal(r.count, 3);
    assert.equal(r.highest, 130);
    assert.equal(r.lowest, 110);
    assert.equal(r.average, 120.3); // 361 / 3 = 120.33
  });

  test('previous-month report for a January date uses December of the previous year', async () => {
    const r = (await get(alice.token, '/api/reports/monthly?date=2026-01-10')).body.data.report;
    assert.deepEqual(r.range, { from: '2025-12-01', to: '2025-12-31' });
    assert.equal(r.count, 2);
    assert.equal(r.highest, 140);
    assert.equal(r.lowest, 100);
    assert.equal(r.average, 120);
  });

  test('empty period returns a safe empty report with the friendly message', async () => {
    for (const type of ['daily', 'month-to-date', 'monthly']) {
      const res = await get(alice.token, `/api/reports/${type}?date=2024-05-20`);
      assert.equal(res.status, 200, type);
      const r = res.body.data.report;
      assert.equal(r.empty, true);
      assert.equal(r.count, 0);
      assert.equal(r.highest, null);
      assert.equal(r.lowest, null);
      assert.equal(r.average, null);
      assert.equal(r.message, EMPTY_MESSAGE);
      assert.equal(res.body.message, 'No readings found for this period. Add your first reading to get started.');
    }
  });

  test('reports only include the authenticated user\'s data', async () => {
    const daily = (await get(bob.token, '/api/reports/daily?date=2026-10-15')).body.data.report;
    assert.equal(daily.count, 1);
    assert.equal(daily.highest, 600);
    const monthly = (await get(bob.token, '/api/reports/monthly?date=2026-10-15')).body.data.report;
    assert.equal(monthly.count, 1);
    assert.equal(monthly.lowest, 40);

    const newcomer = await createUser('New');
    const none = (await get(newcomer.token, '/api/reports/daily?date=2026-10-15')).body.data.report;
    assert.equal(none.count, 0);
  });

  test('invalid or impossible dates return 400; missing date defaults to today', async () => {
    for (const bad of ['2026-13-01', '2026-02-30', 'abc', '15-10-2026', '']) {
      const res = await get(alice.token, `/api/reports/daily?date=${bad}`);
      assert.equal(res.status, 400, bad);
      assert.equal(res.body.message, 'Please provide a valid date in YYYY-MM-DD format.');
    }
    assert.equal((await get(alice.token, '/api/reports/monthly')).status, 200);
  });

  test('reports require authentication', async () => {
    for (const type of ['daily', 'month-to-date', 'monthly']) {
      assert.equal((await request(app).get(`/api/reports/${type}?date=2026-10-15`)).status, 401);
    }
  });
});
