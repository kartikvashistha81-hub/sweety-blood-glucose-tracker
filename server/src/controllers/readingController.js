const pool = require('../config/db');
const { HttpError, respond } = require('../utils/httpError');
const { validateReadingInput, TIME_SLOT_LABELS, MAX_READINGS_PER_DAY } = require('../utils/validation');

const LIMIT_MESSAGE = `You can add only ${MAX_READINGS_PER_DAY} readings per day.`;
const duplicateMessage = (slot) => `You already have an ${TIME_SLOT_LABELS[slot]} reading for this date.`;

const COLUMNS = `id, reading_date AS "readingDate", time_slot AS "timeSlot", value,
                 created_at AS "createdAt", updated_at AS "updatedAt"`;

// Display order of slots inside one day.
const SLOT_ORDER = `CASE time_slot WHEN 'morning' THEN 1 WHEN 'after_breakfast' THEN 2
                    WHEN 'after_lunch' THEN 3 ELSE 4 END`;

function parseId(raw) {
  if (!/^\d{1,9}$/.test(raw)) throw new HttpError(400, 'Invalid reading id.');
  return Number(raw);
}

/**
 * Runs `work(client)` inside a transaction. The user's row is locked first, so two requests
 * from the same user are handled one after the other. That is what makes the
 * "max 4 per day" count check safe against simultaneous requests.
 */
async function withUserLock(userId, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lock = await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!lock.rows[0]) throw new HttpError(401, 'Your account no longer exists. Please log in again.');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Throws a friendly error if saving this reading would break the daily limit or the slot rule. */
async function assertSlotAndLimit(client, userId, { readingDate, timeSlot }, excludeId = 0) {
  const count = await client.query(
    'SELECT COUNT(*)::int AS total FROM glucose_readings WHERE user_id = $1 AND reading_date = $2 AND id <> $3',
    [userId, readingDate, excludeId],
  );
  if (count.rows[0].total >= MAX_READINGS_PER_DAY) throw new HttpError(400, LIMIT_MESSAGE);

  const duplicate = await client.query(
    `SELECT 1 FROM glucose_readings
     WHERE user_id = $1 AND reading_date = $2 AND time_slot = $3 AND id <> $4`,
    [userId, readingDate, timeSlot, excludeId],
  );
  if (duplicate.rows[0]) throw new HttpError(409, duplicateMessage(timeSlot));
}

// Safety net: if the database unique constraint fires, give the same friendly answer.
function translateConstraintError(err, timeSlot) {
  if (err.code === '23505') return new HttpError(409, duplicateMessage(timeSlot));
  if (err.code === '23514') return new HttpError(400, 'Reading values are outside the allowed limits.');
  return err;
}

async function createReading(req, res) {
  const { error, data } = validateReadingInput(req.body);
  if (error) throw new HttpError(400, error);

  try {
    const reading = await withUserLock(req.userId, async (client) => {
      await assertSlotAndLimit(client, req.userId, data);
      const inserted = await client.query(
        `INSERT INTO glucose_readings (user_id, reading_date, time_slot, value)
         VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
        [req.userId, data.readingDate, data.timeSlot, data.value],
      );
      return inserted.rows[0];
    });
    return respond(res, 201, 'Reading added successfully.', { reading });
  } catch (err) {
    throw translateConstraintError(err, data.timeSlot);
  }
}

async function listReadings(req, res) {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  const total = await pool.query('SELECT COUNT(*)::int AS total FROM glucose_readings WHERE user_id = $1', [req.userId]);
  const rows = await pool.query(
    `SELECT ${COLUMNS} FROM glucose_readings WHERE user_id = $1
     ORDER BY reading_date DESC, ${SLOT_ORDER} LIMIT $2 OFFSET $3`,
    [req.userId, limit, (page - 1) * limit],
  );
  const totalCount = total.rows[0].total;
  return respond(res, 200, 'Readings loaded.', {
    readings: rows.rows,
    pagination: { page, limit, total: totalCount, totalPages: Math.max(Math.ceil(totalCount / limit), 1) },
  });
}

async function getReading(req, res) {
  const id = parseId(req.params.id);
  // user_id in the WHERE clause means other users' readings simply do not exist for this user.
  const result = await pool.query(`SELECT ${COLUMNS} FROM glucose_readings WHERE id = $1 AND user_id = $2`, [id, req.userId]);
  if (!result.rows[0]) throw new HttpError(404, 'Reading not found.');
  return respond(res, 200, 'Reading loaded.', { reading: result.rows[0] });
}

async function updateReading(req, res) {
  const id = parseId(req.params.id);
  const { error, data } = validateReadingInput(req.body);
  if (error) throw new HttpError(400, error);

  try {
    const reading = await withUserLock(req.userId, async (client) => {
      const existing = await client.query('SELECT id FROM glucose_readings WHERE id = $1 AND user_id = $2', [id, req.userId]);
      if (!existing.rows[0]) throw new HttpError(404, 'Reading not found.');
      await assertSlotAndLimit(client, req.userId, data, id);
      const updated = await client.query(
        `UPDATE glucose_readings
         SET reading_date = $1, time_slot = $2, value = $3, updated_at = CURRENT_TIMESTAMP
         WHERE id = $4 AND user_id = $5 RETURNING ${COLUMNS}`,
        [data.readingDate, data.timeSlot, data.value, id, req.userId],
      );
      return updated.rows[0];
    });
    return respond(res, 200, 'Reading updated successfully.', { reading });
  } catch (err) {
    throw translateConstraintError(err, data.timeSlot);
  }
}

async function deleteReading(req, res) {
  const id = parseId(req.params.id);
  const result = await pool.query('DELETE FROM glucose_readings WHERE id = $1 AND user_id = $2', [id, req.userId]);
  if (result.rowCount === 0) throw new HttpError(404, 'Reading not found.');
  return respond(res, 200, 'Reading deleted successfully.');
}

module.exports = { createReading, listReadings, getReading, updateReading, deleteReading };
