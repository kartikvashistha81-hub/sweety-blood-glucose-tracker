import { formatDate, slotLabel } from '../utils/format.js'

export default function ReadingCard({ reading, onEdit, onDelete }) {
  return (
    <li className="reading">
      <div className="reading-main">
        <div className="reading-slot">{slotLabel(reading.timeSlot)}</div>
        <div className="muted small">{formatDate(reading.readingDate)}</div>
      </div>
      <div className="reading-value">{reading.value}<small> mg/dL</small></div>
      {(onEdit || onDelete) && (
        <div className="reading-actions">
          {onEdit && <button type="button" className="btn btn-small" onClick={() => onEdit(reading)} aria-label={`Edit ${slotLabel(reading.timeSlot)} reading of ${formatDate(reading.readingDate)}`}>Edit</button>}
          {onDelete && <button type="button" className="btn btn-small btn-danger-outline" onClick={() => onDelete(reading)} aria-label={`Delete ${slotLabel(reading.timeSlot)} reading of ${formatDate(reading.readingDate)}`}>Delete</button>}
        </div>
      )}
    </li>
  )
}
