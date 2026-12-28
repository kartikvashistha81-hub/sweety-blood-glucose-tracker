const TIME_SLOTS = ['morning', 'after_breakfast', 'after_lunch', 'after_dinner'];

const TIME_SLOT_LABELS = {
  morning: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

const MIN_VALUE = 40;
const MAX_VALUE = 600;
const MAX_READINGS_PER_DAY = 4;

const VALUE_RANGE_MESSAGE = 'Value must be between 40 and 600 mg/dl.';

/** True when the string is a real calendar date written as YYYY-MM-DD (rejects 2026-02-31). */
function isValidDateString(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Today's date as YYYY-MM-DD in the server's local time zone. */
function todayString(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Validates the body of a create/update reading request.
 * Returns { error } with a friendly message, or { data } with clean values.
 */
function validateReadingInput(body, today = todayString()) {
  const { value, timeSlot, readingDate } = body || {};

  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    return { error: 'Please enter a glucose value.' };
  }

  let numeric;
  if (typeof value === 'number') numeric = value;
  else if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) numeric = Number(value.trim());
  else return { error: VALUE_RANGE_MESSAGE };

  if (!Number.isInteger(numeric) || numeric < MIN_VALUE || numeric > MAX_VALUE) {
    return { error: VALUE_RANGE_MESSAGE };
  }

  if (!TIME_SLOTS.includes(timeSlot)) {
    return { error: 'Please choose a valid time slot.' };
  }

  if (!isValidDateString(readingDate)) {
    return { error: 'Please enter a valid date (YYYY-MM-DD).' };
  }
  if (readingDate > today) {
    return { error: 'Date cannot be in the future.' };
  }

  return { data: { value: numeric, timeSlot, readingDate } };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Password rule: 8-72 characters (bcrypt ignores bytes after 72), with a letter and a number. */
function validateSignupInput(body) {
  const { name, email, password } = body || {};
  if (typeof name !== 'string' || !name.trim()) return { error: 'Name is required.' };
  if (name.trim().length > 100) return { error: 'Name must be at most 100 characters.' };
  if (typeof email !== 'string' || !email.trim()) return { error: 'Email is required.' };
  if (email.trim().length > 255 || !EMAIL_PATTERN.test(email.trim())) {
    return { error: 'Please enter a valid email address.' };
  }
  if (typeof password !== 'string' || !password) return { error: 'Password is required.' };
  if (password.length < 8) return { error: 'Password must be at least 8 characters.' };
  if (password.length > 72) return { error: 'Password must be at most 72 characters.' };
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { error: 'Password must contain at least one letter and one number.' };
  }
  return { data: { name: name.trim(), email: email.trim().toLowerCase(), password } };
}

function validateLoginInput(body) {
  const { email, password } = body || {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    return { error: 'Email and password are required.' };
  }
  return { data: { email: email.trim().toLowerCase(), password } };
}

module.exports = {
  TIME_SLOTS,
  TIME_SLOT_LABELS,
  MAX_READINGS_PER_DAY,
  isValidDateString,
  todayString,
  validateReadingInput,
  validateSignupInput,
  validateLoginInput,
};
