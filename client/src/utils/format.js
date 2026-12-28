export const TIME_SLOTS = [
  { value: 'morning', label: 'Morning (fasting)' },
  { value: 'after_breakfast', label: 'After breakfast' },
  { value: 'after_lunch', label: 'After lunch' },
  { value: 'after_dinner', label: 'After dinner' },
]

export const slotLabel = (value) => TIME_SLOTS.find((s) => s.value === value)?.label || value

/** Today as YYYY-MM-DD in the browser's local time zone. */
export function todayString() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** "2026-10-15" -> "15 Oct 2026". Parsed by hand so no time zone can move the day. */
export function formatDate(dateString) {
  if (!dateString) return ''
  const [year, month, day] = dateString.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatRange(range) {
  if (!range) return ''
  return range.from === range.to ? formatDate(range.from) : `${formatDate(range.from)} – ${formatDate(range.to)}`
}

/** Same messages as the server, so users get instant feedback. The server still checks everything. */
export function validateReadingForm({ readingDate, timeSlot, value }) {
  const errors = {}
  if (value === '' || value === null || value === undefined) {
    errors.value = 'Please enter a glucose value.'
  } else if (!/^\d+$/.test(String(value).trim()) || Number(value) < 40 || Number(value) > 600) {
    errors.value = 'Value must be between 40 and 600 mg/dl.'
  }
  if (!timeSlot) errors.timeSlot = 'Please choose a time slot.'
  if (!readingDate) errors.readingDate = 'Please choose a date.'
  else if (readingDate > todayString()) errors.readingDate = 'Date cannot be in the future.'
  return errors
}
