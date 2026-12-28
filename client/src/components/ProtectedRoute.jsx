import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute({ children }) {
  const { user, checking } = useAuth()
  if (checking) return <div className="center-screen" role="status">Loading…</div>
  return user ? children : <Navigate to="/login" replace />
}
