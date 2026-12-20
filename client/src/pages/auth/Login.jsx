import { useState } from 'react'
import { Ambulance, ShieldCheck } from 'lucide-react'

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await onLogin({ email, password })
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="portal-login">
      <form className="login-card" onSubmit={submit}>
        <div className="login-mark"><Ambulance /></div>
        <p className="portal-kicker">GOLDENROUTE MUMBAI</p>
        <h1>Operations portal</h1>
        <p className="muted">Sign in with your ambulance, hospital, dispatcher or admin account.</p>
        {error && <div className="portal-error" role="alert">{error}</div>}
        <label>
          Email
          <input
            autoComplete="username"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Password
          <input
            autoComplete="current-password"
            type="password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button className="portal-primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <div className="login-note"><ShieldCheck size={16} /> Access is controlled by backend account roles.</div>
      </form>
    </main>
  )
}
