import { useAuth } from '../context/AuthContext.jsx'

export default function Navbar() {
  const { user, logout } = useAuth()
  return (
    <header className="navbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">💧</span> Sweety</div>
      <div className="navbar-right">
        <span className="navbar-user">{user?.name}</span>
        <button type="button" className="btn btn-ghost" onClick={logout}>Log out</button>
      </div>
    </header>
  )
}
