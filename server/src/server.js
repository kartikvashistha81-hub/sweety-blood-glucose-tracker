require('dotenv').config();

const required = ['DATABASE_URL', 'JWT_SECRET'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill them in.`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 16) {
  console.error('JWT_SECRET is too short. Use a long random string (at least 16 characters).');
  process.exit(1);
}

const app = require('./app');
const pool = require('./config/db');

const port = Number(process.env.PORT) || 5000;
const server = app.listen(port, () => console.log(`Sweety API listening on http://localhost:${port}`));

function shutdown() {
  server.close(() => pool.end().then(() => process.exit(0)));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
