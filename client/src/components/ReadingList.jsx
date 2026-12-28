import ReadingCard from './ReadingCard.jsx'

export default function ReadingList({ readings, onEdit, onDelete, emptyMessage }) {
  if (!readings.length) return <p className="empty">{emptyMessage}</p>
  return (
    <ul className="reading-list">
      {readings.map((reading) => (
        <ReadingCard key={reading.id} reading={reading} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </ul>
  )
}
