import { useEffect, useRef, useState } from 'react'
import { TIME_SLOTS, todayString, validateReadingForm } from '../utils/format.js'

/** Used for both adding and editing. `reading` is set when editing. */
export default function ReadingForm({ reading, defaultDate, onSubmit, onCancel }) {
  const [values, setValues] = useState({
    readingDate: reading?.readingDate || defaultDate || todayString(),
    timeSlot: reading?.timeSlot || 'morning',
    value: reading ? String(reading.value) : '',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const valueRef = useRef(null)

  useEffect(() => { valueRef.current?.focus() }, [])
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && !saving && onCancel()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [saving, onCancel])

  const handleChange = (event) => {
    const { name, value } = event.target
    setValues((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({ ...previous, [name]: undefined }))
    setServerError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const found = validateReadingForm(values)
    setErrors(found)
    if (Object.keys(found).length) return
    setSaving(true)
    setServerError('')
    try {
      await onSubmit({ readingDate: values.readingDate, timeSlot: values.timeSlot, value: Number(values.value) })
    } catch (error) {
      setServerError(error.message)
      setSaving(false)
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !saving && onCancel()}>
      <form className="modal card" onSubmit={handleSubmit} noValidate role="dialog" aria-modal="true" aria-labelledby="reading-form-title">
        <h2 id="reading-form-title">{reading ? 'Edit reading' : 'Add reading'}</h2>

        {serverError && <p className="alert alert-error" role="alert">{serverError}</p>}

        <div className="field">
          <label htmlFor="readingDate">Date</label>
          <input id="readingDate" name="readingDate" type="date" max={todayString()} value={values.readingDate}
            onChange={handleChange} aria-invalid={Boolean(errors.readingDate)} aria-describedby={errors.readingDate ? 'readingDate-error' : undefined} />
          {errors.readingDate && <p id="readingDate-error" className="field-error">{errors.readingDate}</p>}
        </div>

        <div className="field">
          <label htmlFor="timeSlot">Time slot</label>
          <select id="timeSlot" name="timeSlot" value={values.timeSlot} onChange={handleChange}>
            {TIME_SLOTS.map((slot) => <option key={slot.value} value={slot.value}>{slot.label}</option>)}
          </select>
          {errors.timeSlot && <p className="field-error">{errors.timeSlot}</p>}
        </div>

        <div className="field">
          <label htmlFor="value">Glucose value (mg/dL)</label>
          <input id="value" name="value" type="number" inputMode="numeric" step="1" ref={valueRef} value={values.value}
            onChange={handleChange} placeholder="e.g. 110" aria-invalid={Boolean(errors.value)} aria-describedby={errors.value ? 'value-error' : undefined} />
          {errors.value && <p id="value-error" className="field-error">{errors.value}</p>}
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  )
}
