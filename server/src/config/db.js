const { Pool, types } = require('pg');
require('dotenv').config();

// PostgreSQL DATE columns (type id 1082) are returned as plain "YYYY-MM-DD" strings.
// By default node-postgres converts them to JS Date objects in the server's time zone,
// which can shift the day. Keeping them as strings avoids every time-zone bug.
types.setTypeParser(1082, (value) => value);

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// An idle client erroring must not crash the whole server silently.
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL client error:', err.code || err.message);
});

module.exports = pool;
