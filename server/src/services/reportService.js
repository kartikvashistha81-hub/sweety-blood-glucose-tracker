const pool = require('../config/db');
const { isValidDateString } = require('../utils/validation');

const EMPTY_MESSAGE = 'No readings found for this period. Add your first reading to get started.';

// ---- date helpers: pure "YYYY-MM-DD" string maths in UTC, so no local time zone can shift a day ----

const pad = (n) => String(n).padStart(2, '0');
const format = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;

function parts(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return { year, month, day };
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate(); // day 0 of next month = last day of this month
}

/** { from, to } (inclusive) for each report type, based on the selected date. */
function getDateRange(type, dateString) {
  const { year, month } = parts(dateString);
  if (type === 'daily') return { from: dateString, to: dateString };
  if (type === 'month-to-date') return { from: format(year, month, 1), to: dateString };
  if (type === 'monthly') {
    // Entire previous calendar month. January -> December of the previous year.
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    return { from: format(prevYear, prevMonth, 1), to: format(prevYear, prevMonth, daysInMonth(prevYear, prevMonth)) };
  }
  throw new Error(`Unknown report type: ${type}`);
}

async function buildReport(userId, type, dateString) {
  const range = getDateRange(type, dateString);

  // Aggregation is done by PostgreSQL, always filtered by the authenticated user.
  const stats = await pool.query(
    `SELECT MAX(value)::int AS highest, MIN(value)::int AS lowest,
            ROUND(AVG(value)::numeric, 1) AS average, COUNT(*)::int AS count
     FROM glucose_readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3`,
    [userId, range.from, range.to],
  );
  const row = stats.rows[0];
  const empty = row.count === 0;

  const report = {
    type,
    selectedDate: dateString,
    range,
    highest: empty ? null : row.highest,
    lowest: empty ? null : row.lowest,
    average: empty ? null : Number(row.average),
    count: row.count,
    empty,
    message: empty ? EMPTY_MESSAGE : null,
  };

  if (type === 'daily') {
    const readings = await pool.query(
      `SELECT id, reading_date AS "readingDate", time_slot AS "timeSlot", value
       FROM glucose_readings WHERE user_id = $1 AND reading_date = $2
       ORDER BY CASE time_slot WHEN 'morning' THEN 1 WHEN 'after_breakfast' THEN 2
                WHEN 'after_lunch' THEN 3 ELSE 4 END`,
      [userId, dateString],
    );
    report.readings = readings.rows;
  }
  return report;
}

module.exports = { buildReport, getDateRange, isValidDateString, EMPTY_MESSAGE };
