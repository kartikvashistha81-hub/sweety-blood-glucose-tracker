// Applies database/schema.sql to the database in DATABASE_URL. Safe to run repeatedly.
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const pool = require('../src/config/db');

async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'schema.sql'), 'utf8');
  await pool.query(sql);
}

module.exports = { initDb };

if (require.main === module) {
  initDb()
    .then(() => console.log('Database schema is ready.'))
    .catch((err) => { console.error('Could not apply schema:', err.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
