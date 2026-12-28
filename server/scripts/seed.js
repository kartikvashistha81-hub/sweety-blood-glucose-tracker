// Creates a demo user and sample readings. Safe to run many times: existing rows are skipped.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcrypt');
const pool = require('../src/config/db');
const { todayString } = require('../src/utils/validation');

const DEMO = { name: 'Demo User', email: 'demo@sweetyapp.com', password: 'Demo@12345' };
const DAYS_OF_HISTORY = 70; // covers the current month and the whole previous month
const SLOTS = ['morning', 'after_breakfast', 'after_lunch', 'after_dinner'];
const BASE = { morning: 96, after_breakfast: 138, after_lunch: 132, after_dinner: 128 };

/** Small repeatable "random" wobble so the data looks realistic but is the same on every run. */
function wobble(dayIndex, slotIndex) {
  const x = Math.sin(dayIndex * 12.9898 + slotIndex * 78.233) * 43758.5453;
  return Math.round((x - Math.floor(x)) * 30) - 15; // -15 .. +14
}

function dateMinusDays(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return todayString(d);
}

async function seed() {
  const hash = await bcrypt.hash(DEMO.password, 10);
  await pool.query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING',
    [DEMO.name, DEMO.email, hash],
  );
  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [DEMO.email]);
  const userId = rows[0].id;

  let inserted = 0;
  for (let daysAgo = 0; daysAgo < DAYS_OF_HISTORY; daysAgo += 1) {
    const readingDate = dateMinusDays(daysAgo);
    for (let s = 0; s < SLOTS.length; s += 1) {
      // Skip some slots on some days so not every day is full (still a realistic mix).
      if ((daysAgo * 3 + s) % 7 === 0 && daysAgo > 0) continue;
      const value = Math.min(600, Math.max(40, BASE[SLOTS[s]] + wobble(daysAgo, s)));
      const result = await pool.query(
        `INSERT INTO glucose_readings (user_id, reading_date, time_slot, value)
         VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, reading_date, time_slot) DO NOTHING`,
        [userId, readingDate, SLOTS[s], value],
      );
      inserted += result.rowCount;
    }
  }
  return inserted;
}

seed()
  .then((n) => console.log(`Seed complete. Demo user: ${DEMO.email} / ${DEMO.password}. New readings added: ${n}.`))
  .catch((err) => { console.error('Seed failed:', err.message); process.exitCode = 1; })
  .finally(() => pool.end());
