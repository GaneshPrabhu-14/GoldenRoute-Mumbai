import { useCallback, useEffect, useState } from 'react'
import { Activity, Ambulance, LogOut, MapPin, ShieldCheck } from 'lucide-react'
import { AuthProvider } from '../../context/AuthContext'
import { useAuth } from '../../hooks/useAuth'
import { emergenciesApi } from '../../services/dashboardService'
import { Brand } from '../../Shared'
import './family-request.css'

function FamilyRequestWorkspace() {
  const { token, user, loading, signIn, signUpFamily, signOut } = useAuth()
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [cases, setCases] = useState([])
  const [form, setForm] = useState({
    emergencyType: 'General Emergency',
    severity: '3',
    patientAge: '',
    contactPhone: '',
    patientNotes: '',
    latitude: '19.076',
    longitude: '72.8777',
  })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const refreshCases = useCallback(async () => {
    if (!token || user?.role !== 'family') return
    try {
      const result = await emergenciesApi.list(token)
      setCases(result.emergencies || [])
      setError('')
    } catch (reason) {
      setError(reason.message)
    }
  }, [token, user?.role])

  useEffect(() => {
    if (!token || user?.role !== 'family') return undefined
    const initial = window.setTimeout(refreshCases, 0)
    const timer = window.setInterval(refreshCases, 15000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
    }
  }, [refreshCases, token, user?.role])

  async function submitAccount(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'register') {
        await signUpFamily({ name, email, password })
      } else {
        await signIn({ email, password })
      }
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  async function useLocation() {
    setError('')
    if (!navigator.geolocation) {
      setError('Location is not available. Enter the pickup coordinates manually.')
      return
    }
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (
          coords.latitude < 18.8 ||
          coords.latitude > 19.4 ||
          coords.longitude < 72.7 ||
          coords.longitude > 73.1
        ) {
          setError('This demo accepts locations in Mumbai only. Enter coordinates manually.')
        } else {
          setForm((value) => ({
            ...value,
            latitude: coords.latitude.toFixed(5),
            longitude: coords.longitude.toFixed(5),
          }))
        }
        setBusy(false)
      },
      () => {
        setError('Could not get your location. Check permission or enter coordinates manually.')
        setBusy(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  async function submitEmergency(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await emergenciesApi.create(
        {
          emergencyType: form.emergencyType,
          severity: Number(form.severity),
          patientAge: form.patientAge === '' ? null : Number(form.patientAge),
          contactPhone: form.contactPhone,
          patientNotes: form.patientNotes || null,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
        },
        token,
      )
      setNotice(`Request received · ${result.emergency.id.slice(0, 8)}`)
      setForm((value) => ({ ...value, patientAge: '', patientNotes: '' }))
      await refreshCases()
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <main className="family-request-loading">Checking your account…</main>

  if (!user || user.role !== 'family') {
    return (
      <div className="family-request">
        <header><Brand /></header>
        <main>
          <section className="family-request-card">
            <ShieldCheck />
            <p className="family-request-kicker">GOLDENROUTE FAMILY</p>
            <h1>{mode === 'register' ? 'Create a family account' : 'Family sign in'}</h1>
            <p>
              Sign in to submit an emergency request and follow its status.
              A dispatcher reviews requests and coordinates available resources.
            </p>
            {user && user.role !== 'family' && (
              <p className="family-request-error">
                You are signed in as {user.role}. Sign out before using a family account.
              </p>
            )}
            {error && <p className="family-request-error" role="alert">{error}</p>}
            <form className="family-request-form" onSubmit={submitAccount}>
              {mode === 'register' && (
                <label>
                  Your name
                  <input required minLength="2" maxLength="100" value={name} onChange={(event) => setName(event.target.value)} />
                </label>
              )}
              <label>
                Email
                <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label>
                Password
                <input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength="8" required value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              <button disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}</button>
            </form>
            {user?.role !== 'family' && (
              <button
                className="family-request-switch"
                onClick={() => {
                  setError('')
                  setMode(mode === 'register' ? 'login' : 'register')
                }}
              >
                {mode === 'register' ? 'Already have an account? Sign in' : 'New here? Create a family account'}
              </button>
            )}
            {user && user.role !== 'family' && (
              <button className="family-request-switch" onClick={signOut}>Sign out of this account</button>
            )}
          </section>
          <p className="family-request-warning">
            Demo only—not an emergency service. For urgent help, call your local emergency number.
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="family-request">
      <header>
        <Brand />
        <div className="family-request-account">
          <span>{user.name}</span>
          <button onClick={signOut}><LogOut size={15} /> Sign out</button>
        </div>
      </header>
      <main className="family-request-main">
        <section className="family-request-intro">
          <span className="family-request-kicker">FAMILY REQUESTS</span>
          <h1>Request emergency assistance</h1>
          <p>Provide a callback number and pickup location. A dispatcher will review the request, assign the nearest available ambulance, and request a suitable hospital.</p>
        </section>
        <p className="family-request-warning">
          Demo only—not an emergency service. For urgent help, call your local emergency number.
        </p>
        {error && <p className="family-request-error" role="alert">{error}</p>}
        {notice && <p className="family-request-notice" role="status">{notice}</p>}
        <section className="family-request-card family-request-wide">
          <h2><Activity /> Emergency details</h2>
          <form className="family-request-form family-request-grid" onSubmit={submitEmergency}>
            <label>
              Emergency type
              <select value={form.emergencyType} onChange={(event) => setForm({ ...form, emergencyType: event.target.value })}>
                {['General Emergency', 'Road Accident', 'Cardiac Emergency', 'Respiratory Emergency', 'Maternity Emergency', 'Trauma'].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>
              Severity (1–5)
              <select value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}>
                {[1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>
              Patient age (optional)
              <input type="number" min="0" max="120" value={form.patientAge} onChange={(event) => setForm({ ...form, patientAge: event.target.value })} />
            </label>
            <label>
              Callback phone
              <input type="tel" autoComplete="tel" minLength="7" maxLength="20" required value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} />
            </label>
            <label>
              Pickup latitude
              <input type="number" min="18.8" max="19.4" step="any" required value={form.latitude} onChange={(event) => setForm({ ...form, latitude: event.target.value })} />
            </label>
            <label>
              Pickup longitude
              <input type="number" min="72.7" max="73.1" step="any" required value={form.longitude} onChange={(event) => setForm({ ...form, longitude: event.target.value })} />
            </label>
            <button type="button" className="family-request-secondary" disabled={busy} onClick={useLocation}>
              <MapPin size={16} /> Use my location
            </button>
            <label className="family-request-full">
              Brief notes (optional; avoid unnecessary personal/medical details)
              <textarea maxLength="1000" value={form.patientNotes} onChange={(event) => setForm({ ...form, patientNotes: event.target.value })} />
            </label>
            <button className="family-request-full" disabled={busy}>{busy ? 'Submitting…' : 'Submit emergency request'}</button>
          </form>
        </section>
        <section className="family-request-card family-request-wide">
          <h2><Ambulance /> My requests</h2>
          {cases.length === 0 ? (
            <p>No requests yet. Submitted requests and their latest status will appear here.</p>
          ) : (
            <div className="family-request-list">
              {cases.map((item) => (
                <article key={item.id}>
                  <div>
                    <strong>{item.emergency_type}</strong>
                    <small>{item.id.slice(0, 8)} · Severity {item.severity} · {new Date(item.created_at).toLocaleString()}</small>
                  </div>
                  <span className="family-request-status">{item.status}</span>
                  {item.vehicle_number && <small>Ambulance: {item.vehicle_number}</small>}
                  {item.hospital_name && <small>Hospital confirmed: {item.hospital_name}</small>}
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default function FamilyRequestPortal() {
  return (
    <AuthProvider>
      <FamilyRequestWorkspace />
    </AuthProvider>
  )
}
