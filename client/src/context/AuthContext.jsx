import { useEffect, useMemo, useState } from 'react'
import {
  getCurrentUser,
  login as loginRequest,
  registerFamily as registerFamilyRequest,
} from '../services/authService'
import { AuthContext } from './auth-store'

const TOKEN_KEY = 'goldenroute.auth.token'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(token))

  useEffect(() => {
    function expire() {
      localStorage.removeItem(TOKEN_KEY)
      setToken(null)
      setUser(null)
      setLoading(false)
    }
    window.addEventListener('goldenroute:session-expired', expire)
    return () => window.removeEventListener('goldenroute:session-expired', expire)
  }, [])

  useEffect(() => {
    let active = true
    if (!token) return undefined
    getCurrentUser(token)
      .then((result) => {
        if (active) setUser(result.user)
      })
      .catch(() => {
        if (!active) return
        localStorage.removeItem(TOKEN_KEY)
        setToken(null)
        setUser(null)
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [token])

  async function signIn(credentials) {
    const result = await loginRequest(credentials)
    localStorage.setItem(TOKEN_KEY, result.token)
    setUser(result.user)
    setToken(result.token)
    return result.user
  }

  async function signUpFamily(credentials) {
    const result = await registerFamilyRequest(credentials)
    localStorage.setItem(TOKEN_KEY, result.token)
    setUser(result.user)
    setToken(result.token)
    return result.user
  }

  function signOut() {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setUser(null)
    setLoading(false)
  }

  const value = useMemo(
    () => ({ token, user, loading, signIn, signUpFamily, signOut }),
    [token, user, loading],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
