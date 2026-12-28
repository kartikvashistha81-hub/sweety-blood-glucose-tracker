import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as api from '../services/api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(Boolean(api.tokenStore.get()))

  const logout = useCallback(() => {
    api.tokenStore.clear()
    setUser(null)
  }, [])

  // On page load, confirm that a saved token is still valid.
  useEffect(() => {
    if (!api.tokenStore.get()) return
    api.getMe()
      .then(setUser)
      .catch(() => api.tokenStore.clear())
      .finally(() => setChecking(false))
  }, [])

  // The API client fires this when the server says the session is no longer valid.
  useEffect(() => {
    const onUnauthorized = () => logout()
    window.addEventListener('sweety:unauthorized', onUnauthorized)
    return () => window.removeEventListener('sweety:unauthorized', onUnauthorized)
  }, [logout])

  const login = useCallback(async (email, password) => {
    const data = await api.login({ email, password })
    api.tokenStore.set(data.token)
    setUser(data.user)
  }, [])

  const signup = useCallback(async (name, email, password) => {
    const data = await api.signup({ name, email, password })
    api.tokenStore.set(data.token)
    setUser(data.user)
  }, [])

  const value = useMemo(() => ({ user, checking, login, signup, logout }), [user, checking, login, signup, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
