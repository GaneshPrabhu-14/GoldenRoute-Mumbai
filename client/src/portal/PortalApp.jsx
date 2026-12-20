import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Ambulance,
  Bell,
  Building2,
  ClipboardPlus,
  Clock3,
  Hospital,
  LayoutDashboard,
  LogOut,
  MapPin,
  RefreshCw,
  Send,
  Shield,
} from 'lucide-react'
import { AuthProvider } from '../context/AuthContext'
import { useAuth } from '../hooks/useAuth'
import {
  ambulancesApi,
  analyticsApi,
  emergenciesApi,
  hospitalsApi,
  hospitalRequestsApi,
} from '../services/dashboardService'
import { createSocket } from '../services/socketService'
import Login from '../pages/auth/Login'
import OperationsMap from '../components/maps/OperationsMap'
import './portal.css'

const roleTitles = {
  ambulance: 'Ambulance',
  dispatcher: 'Dispatcher',
  hospital: 'Hospital',
  admin: 'Admin',
}
const activeEmergency = (item) => !['Arrived', 'Cancelled'].includes(item.status)

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
}

function staleReport(value) {
  if (!value) return false
  const updatedAt = new Date(value).getTime()
  return !Number.isFinite(updatedAt) || Date.now() - updatedAt > 30 * 60 * 1000
}

function Portal() {
  const { token, user, loading: authLoading, signIn, signOut } = useAuth()
  const [page, setPage] = useState('overview')
  const [data, setData] = useState({
    hospitals: [],
    ambulances: [],
    emergencies: [],
    requests: [],
    analytics: null,
    categories: [],
    hospitalPerformance: [],
    error: '',
    loading: false,
    refreshedAt: null,
  })
  const [notice, setNotice] = useState('')
  const [selectedEmergency, setSelectedEmergency] = useState('')
  const [matches, setMatches] = useState({})
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!user || !token) return
    setData((current) => ({ ...current, loading: true, error: '' }))
    const role = user.role
    const jobs = [
      hospitalsApi.list(),
      ['ambulance', 'dispatcher', 'admin'].includes(role)
        ? ambulancesApi.list(token)
        : Promise.resolve({ ambulances: [] }),
      ['ambulance', 'dispatcher', 'admin'].includes(role)
        ? emergenciesApi.list(token)
        : Promise.resolve({ emergencies: [] }),
      ['hospital', 'dispatcher', 'admin'].includes(role)
        ? hospitalRequestsApi.list(token)
        : Promise.resolve({ hospitalRequests: [] }),
      ['dispatcher', 'admin'].includes(role)
        ? analyticsApi.overview(token)
        : Promise.resolve(null),
      ['dispatcher', 'admin'].includes(role)
        ? analyticsApi.emergencies(token)
        : Promise.resolve(null),
      ['dispatcher', 'admin'].includes(role)
        ? analyticsApi.hospitals(token)
        : Promise.resolve(null),
    ]
    const results = await Promise.allSettled(jobs)
    const firstError = results.find((result) => result.status === 'rejected')
    setData({
      hospitals:
        results[0].status === 'fulfilled'
          ? results[0].value.hospitals || []
          : [],
      ambulances:
        results[1].status === 'fulfilled'
          ? results[1].value.ambulances || []
          : [],
      emergencies:
        results[2].status === 'fulfilled'
          ? results[2].value.emergencies || []
          : [],
      requests:
        results[3].status === 'fulfilled'
          ? results[3].value.hospitalRequests || []
          : [],
      analytics: results[4].status === 'fulfilled' ? results[4].value : null,
      categories:
        results[5].status === 'fulfilled'
          ? results[5].value.emergenciesByType || []
          : [],
      hospitalPerformance:
        results[6].status === 'fulfilled'
          ? results[6].value.hospitals || []
          : [],
      error: firstError?.reason?.message || '',
      loading: false,
      refreshedAt: new Date(),
    })
  }, [token, user])

  useEffect(() => {
    if (!user || !token) return undefined
    const initialRefresh = window.setTimeout(refresh, 0)
    const socket = createSocket(token)
    const refreshEvents = [
      'emergency:created',
      'emergency:status_updated',
      'hospital:request_received',
      'hospital:accepted',
      'hospital:declined',
      'ambulance:location_updated',
      'notification:new',
      'hospital:status_updated',
    ]
    refreshEvents.forEach((event) => socket.on(event, refresh))
    const interval = window.setInterval(refresh, 15000)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(initialRefresh)
      refreshEvents.forEach((event) => socket.off(event, refresh))
      socket.disconnect()
    }
  }, [user, token, refresh])

  useEffect(() => {
    if (!notice) return undefined
    const timeout = window.setTimeout(() => setNotice(''), 5000)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const emergencies = useMemo(
    () => [...data.emergencies].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    [data.emergencies],
  )

  async function perform(action, message) {
    setBusy(true)
    setNotice('')
    try {
      await action()
      await refresh()
      if (message) setNotice(message)
    } catch (error) {
      setNotice(error.message)
    } finally {
      setBusy(false)
    }
  }

  if (authLoading) return <div className="portal-loading">Checking your session…</div>
  if (!user) {
    return (
      <Login
        onLogin={async (credentials) => {
          await signIn(credentials)
          window.history.replaceState({}, '', '/portal')
        }}
      />
    )
  }

  const role = user.role
  const nav = {
    ambulance: [
      ['overview', 'Overview', LayoutDashboard],
      ['create', 'Create emergency', ClipboardPlus],
      ['emergencies', 'My emergencies', Activity],
    ],
    dispatcher: [
      ['overview', 'Operations', LayoutDashboard],
      ['emergencies', 'Emergencies', Activity],
      ['ambulances', 'Ambulances', Ambulance],
      ['hospitals', 'Hospitals', Hospital],
    ],
    hospital: [
      ['overview', 'Incoming requests', InboxIcon],
      ['availability', 'Availability', Building2],
    ],
    admin: [
      ['overview', 'Overview', LayoutDashboard],
      ['hospitals', 'Hospital directory', Hospital],
      ['emergencies', 'Emergencies', Activity],
    ],
  }[role] || []

  return (
    <div className="portal-shell">
      <aside className="portal-sidebar">
        <a className="portal-brand" href="/portal">
          <span className="portal-brand-mark"><Ambulance size={21} /></span>
          <span>GoldenRoute<small>MUMBAI OPERATIONS</small></span>
        </a>
        <div className="portal-user">
          <span className="portal-avatar">{user.name?.slice(0, 1)?.toUpperCase() || 'U'}</span>
          <span><strong>{user.name}</strong><small>{roleTitles[role] || role}</small></span>
        </div>
        <nav className="portal-nav" aria-label="Main navigation">
          <small>WORKSPACE</small>
          {nav.map(([key, title, Icon]) => (
            <button
              key={key}
              className={page === key ? 'selected' : ''}
              onClick={() => setPage(key)}
            >
              <Icon size={18} /> {title}
              {key === 'overview' && role === 'hospital' && data.requests.filter((item) => item.request_status === 'Pending').length > 0 && (
                <b className="nav-count">{data.requests.filter((item) => item.request_status === 'Pending').length}</b>
              )}
            </button>
          ))}
        </nav>
        <div className="portal-sidebar-bottom">
          <span><i className="connected-dot" /> Local services</span>
          <small>Demo data only · Not for real emergency dispatch</small>
        </div>
      </aside>
      <main className="portal-main">
        <header className="portal-topbar">
          <div>
            <span className="portal-breadcrumb">GoldenRoute / {roleTitles[role]}</span>
            <h1>{nav.find(([key]) => key === page)?.[1] || 'Operations'}</h1>
          </div>
          <div className="portal-top-actions">
            <span className="portal-updated"><Clock3 size={15} /> {data.refreshedAt ? `Updated ${data.refreshedAt.toLocaleTimeString()}` : 'Connecting…'}</span>
            <button className="portal-icon-button" aria-label="Refresh data" onClick={refresh} disabled={data.loading}>
              <RefreshCw size={17} className={data.loading ? 'spin' : ''} />
            </button>
            <button className="portal-logout" onClick={() => { signOut(); window.history.replaceState({}, '', '/login') }}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </header>
        <section className="portal-content">
          {data.error && <div className="portal-error" role="alert">{data.error}<button onClick={refresh}>Retry</button></div>}
          {notice && <div className="portal-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}
          {role === 'ambulance' && (
            <AmbulanceWorkspace
              page={page}
              setPage={setPage}
              data={data}
              emergencies={emergencies}
              matches={matches}
              setMatches={setMatches}
              selectedEmergency={selectedEmergency}
              setSelectedEmergency={setSelectedEmergency}
              perform={perform}
              busy={busy}
              token={token}
              refresh={refresh}
            />
          )}
          {role === 'dispatcher' && (
            <DispatcherWorkspace
              page={page}
              data={data}
              emergencies={emergencies}
              matches={matches}
              setMatches={setMatches}
              selectedEmergency={selectedEmergency}
              setSelectedEmergency={setSelectedEmergency}
              perform={perform}
              busy={busy}
              token={token}
            />
          )}
          {role === 'hospital' && (
            <HospitalWorkspace
              page={page}
              data={data}
              user={user}
              perform={perform}
              busy={busy}
              token={token}
            />
          )}
          {role === 'admin' && (
            <AdminWorkspace page={page} data={data} emergencies={emergencies} />
          )}
          {!['ambulance', 'dispatcher', 'hospital', 'admin'].includes(role) && (
            <Panel title="Role unavailable" description="This account does not have a supported GoldenRoute workspace." />
          )}
        </section>
      </main>
    </div>
  )
}

function InboxIcon(props) {
  return <Bell {...props} />
}

function Metric({ label, value, note, tone = 'blue' }) {
  return (
    <article className={`portal-metric ${tone}`}>
      <span>{label}</span>
      <strong>{value ?? '—'}</strong>
      {note && <small>{note}</small>}
    </article>
  )
}

function Panel({ title, description, children, action }) {
  return (
    <section className="portal-panel">
      <div className="portal-panel-heading">
        <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Empty({ children }) {
  return <div className="portal-empty"><span><ClipboardPlus size={20} /></span><strong>{children}</strong></div>
}

function EmergencyTable({ emergencies, hospitals = [] }) {
  if (!emergencies.length) return <Empty>No emergency records yet.</Empty>
  return (
    <div className="portal-table-wrap">
      <table className="portal-table">
        <thead><tr><th>Emergency</th><th>Pickup</th><th>Hospital</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>
          {emergencies.map((item) => (
            <tr key={item.id}>
              <td><strong>{item.emergency_type}</strong><small>Severity {item.severity} · {item.id.slice(0, 8)}</small></td>
              <td>{Number(item.latitude).toFixed(4)}, {Number(item.longitude).toFixed(4)}</td>
              <td>{hospitals.find((hospital) => hospital.id === item.hospital_id)?.facility_name || (item.hospital_id ? 'Assigned' : 'Unassigned')}</td>
              <td><Status value={item.status} /></td>
              <td>{formatTime(item.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Status({ value }) {
  return <span className={`portal-status ${String(value || 'Unknown').toLowerCase().replaceAll(' ', '-')}`}>{value || 'Unknown'}</span>
}

function AmbulanceWorkspace(props) {
  const {
    page, setPage, data, emergencies, matches, setMatches, selectedEmergency,
    setSelectedEmergency, perform, busy, token, user,
  } = props
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [form, setForm] = useState({
    emergencyType: 'General Emergency',
    severity: 3,
    patientAge: '',
    patientNotes: '',
    latitude: '19.076',
    longitude: '72.8777',
    ambulanceId: '',
  })
  const assignedAmbulances = data.ambulances
  const current = emergencies.find((item) => activeEmergency(item))
  const currentId = selectedEmergency || current?.id

  async function locate() {
    if (!navigator.geolocation) throw new Error('GPS is not available on this device.')
    const position = await new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 }),
    )
    const location = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    }
    const vehicleId = form.ambulanceId || assignedAmbulances[0]?.id
    if (vehicleId) await ambulancesApi.updateLocation(vehicleId, location, token)
    setForm((value) => ({
      ...value,
      latitude: location.latitude.toFixed(5),
      longitude: location.longitude.toFixed(5),
    }))
  }

  async function submitEmergency(event) {
    event.preventDefault()
    await perform(async () => {
      const body = {
        emergencyType: form.emergencyType,
        severity: Number(form.severity),
        patientAge: form.patientAge === '' ? null : Number(form.patientAge),
        patientNotes: form.patientNotes || null,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        ...((form.ambulanceId || assignedAmbulances[0]?.id)
          ? { ambulanceId: form.ambulanceId || assignedAmbulances[0].id }
          : {}),
      }
      const result = await emergenciesApi.create(body, token)
      setSelectedEmergency(result.emergency.id)
      setPage('overview')
    }, 'Emergency created.')
  }

  async function ensureVehicle(event) {
    event.preventDefault()
    await perform(async () => {
      await ambulancesApi.create(vehicleNumber, token)
      setVehicleNumber('')
    }, 'Ambulance registered.')
  }

  async function findMatches(id) {
    await perform(async () => {
      const result = await emergenciesApi.match(id, token)
      setMatches((currentMatches) => ({ ...currentMatches, [id]: result }))
      setSelectedEmergency(id)
    })
  }

  async function sendHospitalRequest(emergencyId, hospitalId) {
    await perform(
      () => hospitalRequestsApi.create(emergencyId, hospitalId, token),
      'Hospital request sent. Acceptance is not confirmed until the hospital responds.',
    )
  }

  const result = currentId ? matches[currentId] : null
  if (page === 'create') {
    return (
      <div className="portal-form-layout">
        {!assignedAmbulances.length && (
          <Panel title="Register your ambulance" description="The backend requires an assigned vehicle to create an ambulance emergency.">
            <form className="portal-inline-form" onSubmit={ensureVehicle}>
              <input value={vehicleNumber} onChange={(event) => setVehicleNumber(event.target.value)} placeholder="Vehicle number" required />
              <button className="portal-primary" disabled={busy}>Register vehicle</button>
            </form>
          </Panel>
        )}
        <Panel title="Create emergency" description="Patient registration is not required. Enter operational details and a verified pickup point.">
          <form className="portal-form" onSubmit={submitEmergency}>
            <label>Emergency type
              <select value={form.emergencyType} onChange={(event) => setForm({ ...form, emergencyType: event.target.value })}>
                {['General Emergency', 'Road Accident', 'Cardiac Emergency', 'Respiratory Emergency', 'Maternity Emergency', 'Trauma'].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>Severity (1–5)
              <select value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}>
                {[1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>Patient age (optional)
              <input type="number" min="0" max="120" value={form.patientAge} onChange={(event) => setForm({ ...form, patientAge: event.target.value })} />
            </label>
            <label>Assigned ambulance
              <select value={form.ambulanceId || assignedAmbulances[0]?.id || ''} onChange={(event) => setForm({ ...form, ambulanceId: event.target.value })}>
                <option value="">Select vehicle</option>
                {assignedAmbulances.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_number} · {vehicle.status}</option>)}
              </select>
            </label>
            <label className="wide">Brief patient notes (optional)
              <textarea maxLength="1000" value={form.patientNotes} onChange={(event) => setForm({ ...form, patientNotes: event.target.value })} />
            </label>
            <label>Pickup latitude
              <input type="number" min="18.8" max="19.4" step="any" required value={form.latitude} onChange={(event) => setForm({ ...form, latitude: event.target.value })} />
            </label>
            <label>Pickup longitude
              <input type="number" min="72.7" max="73.1" step="any" required value={form.longitude} onChange={(event) => setForm({ ...form, longitude: event.target.value })} />
            </label>
            <button type="button" className="portal-secondary wide" onClick={() => perform(locate, 'GPS location captured.')}>
              <MapPin size={16} /> Use device GPS
            </button>
            <button className="portal-primary wide" disabled={busy || (user.role === 'ambulance' && !assignedAmbulances.length)}>
              Create emergency
            </button>
          </form>
        </Panel>
      </div>
    )
  }

  if (page === 'emergencies') {
    return <Panel title="My emergency records"><EmergencyTable emergencies={emergencies} hospitals={data.hospitals} /></Panel>
  }

  return (
    <>
      <div className="portal-welcome">
        <div><span className="portal-kicker">CREW WORKSPACE</span><h2>{current ? 'Active emergency' : 'Ready for dispatch'}</h2><p>{current ? 'Track status, request hospital matching and monitor the explicit hospital response.' : 'No active emergency is assigned to your ambulance.'}</p></div>
        <button className="portal-primary" onClick={() => setPage('create')}><ClipboardPlus size={17} /> Create emergency</button>
      </div>
      <div className="portal-metrics">
        <Metric label="Assigned vehicles" value={assignedAmbulances.length} />
        <Metric label="Active emergencies" value={emergencies.filter(activeEmergency).length} tone="red" />
        <Metric label="Verified hospitals listed" value={data.hospitals.length} tone="green" />
      </div>
      {assignedAmbulances.length > 0 && (
        <Panel title="Assigned ambulance">
          <div className="portal-vehicle-list">
            {assignedAmbulances.map((vehicle) => (
              <div key={vehicle.id}><Ambulance size={19} /><strong>{vehicle.vehicle_number}</strong><Status value={vehicle.status} /><span>{vehicle.current_latitude == null ? 'Location not reported' : `${vehicle.current_latitude}, ${vehicle.current_longitude}`}</span></div>
            ))}
          </div>
        </Panel>
      )}
      {current ? (
        <>
          <div className="portal-columns">
            <Panel title={current.emergency_type} description={`Pickup ${current.latitude}, ${current.longitude}`}>
              <div className="portal-detail-grid">
                <span>Case status</span><Status value={current.status} />
                <span>Severity</span><strong>{current.severity} / 5</strong>
                <span>Created</span><strong>{formatTime(current.created_at)}</strong>
                <span>Hospital response</span><strong>{current.status === 'Accepted' ? 'Accepted by hospital' : 'Not accepted yet'}</strong>
              </div>
              <div className="portal-button-row">
                <button className="portal-primary" onClick={() => findMatches(current.id)} disabled={busy}>Find verified hospitals</button>
                {current.status === 'Accepted' && <button className="portal-secondary" onClick={() => perform(() => emergenciesApi.updateStatus(current.id, 'En route', token), 'Trip status updated.')}>Start trip</button>}
                {current.status === 'En route' && <button className="portal-secondary" onClick={() => perform(() => emergenciesApi.updateStatus(current.id, 'Arrived', token), 'Arrival recorded.')}>Mark arrived</button>}
              </div>
            </Panel>
            <Panel title="Pickup map" description="OpenStreetMap data">
              <OperationsMap
                emergencies={[current]}
                routeCoordinates={
                  result?.choices?.find((choice) => choice.routeGeometry)?.routeGeometry?.coordinates || []
                }
              />
            </Panel>
          </div>
          {result && (
            <Panel title="Hospital matches" description={result.noVerifiedMatch ? result.reason : 'Only fresh, verified availability is shown. Predicted acceptance is experimental, not confirmation.'}>
              {result.noVerifiedMatch ? <Empty>No verified eligible hospital is currently available.</Empty> : (
                <div className="portal-match-list">
                  {(result.choices || []).map((choice) => (
                    <article key={choice.hospitalId} className="portal-match">
                      <div><strong>{choice.hospitalName}</strong><span>{choice.liveAvailabilityStatus} · {choice.emergencyCapabilityStatus}</span></div>
                      <div><strong>{choice.distanceKm == null ? 'Route unavailable' : `${Number(choice.distanceKm).toFixed(1)} km`}</strong><span>{choice.estimatedEtaMinutes == null ? 'ETA unavailable' : `${choice.estimatedEtaMinutes} min by road`}</span></div>
                      <div><span>{choice.mlAcceptanceEstimate == null ? 'No model estimate' : `Experimental ML estimate: ${Math.round(choice.mlAcceptanceEstimate * 100)}%`}</span><small>Updated {formatTime(choice.lastUpdatedTime)}</small></div>
                      <button className="portal-primary" onClick={() => sendHospitalRequest(current.id, choice.hospitalId)} disabled={busy || ['Pending', 'Accepted'].includes(current.status)}><Send size={15} /> Request hospital</button>
                    </article>
                  ))}
                </div>
              )}
            </Panel>
          )}
        </>
      ) : <Panel title="Recent emergencies"><EmergencyTable emergencies={emergencies.slice(0, 5)} hospitals={data.hospitals} /></Panel>}
    </>
  )
}

function DispatcherWorkspace(props) {
  const {
    page, data, emergencies, matches, setMatches,
    setSelectedEmergency, perform, busy, token,
  } = props
  const [selectedHospital, setSelectedHospital] = useState({})
  const active = emergencies.filter(activeEmergency)
  const pendingRequests = data.requests.filter((request) => request.request_status === 'Pending')

  async function matchCase(id) {
    await perform(async () => {
      const result = await emergenciesApi.match(id, token)
      setMatches((value) => ({ ...value, [id]: result }))
      setSelectedEmergency(id)
    })
  }
  async function assignNearest(id) {
    await perform(
      () => emergenciesApi.assignNearestAmbulance(id, token),
      'Nearest available ambulance assigned.',
    )
  }
  async function requestHospital(emergencyId, hospitalId) {
    await perform(() => hospitalRequestsApi.create(emergencyId, hospitalId, token), 'Hospital request sent.')
  }

  if (page === 'hospitals') {
    return <HospitalDirectory hospitals={data.hospitals} />
  }
  if (page === 'ambulances') {
    return (
      <AmbulanceDirectory
        ambulances={data.ambulances}
        perform={perform}
        busy={busy}
        token={token}
      />
    )
  }
  return (
    <>
      <div className="portal-metrics">
        <Metric label="Active emergencies" value={data.analytics?.pendingEmergencies ?? active.length} tone="red" />
        <Metric label="Total emergency records" value={data.analytics?.totalEmergencies ?? '—'} />
        <Metric label="Pending hospital requests" value={pendingRequests.length} tone="amber" />
        <Metric label="Ambulances" value={data.ambulances.length} tone="green" note="Reported by backend" />
      </div>
      <div className="portal-columns">
        <Panel title="Live operations map" description="Only records with coordinates are mapped.">
          <OperationsMap hospitals={data.hospitals} ambulances={data.ambulances} emergencies={active} />
        </Panel>
        <Panel title="Hospital response queue" description="Actual hospital decisions; model estimates are not acceptance.">
          {data.requests.length ? <RequestTable requests={data.requests.slice(0, 8)} hospitals={data.hospitals} /> : <Empty>No hospital requests.</Empty>}
        </Panel>
      </div>
      {page === 'emergencies' && (
        <Panel title="Emergency records"><EmergencyTable emergencies={emergencies} hospitals={data.hospitals} /></Panel>
      )}
      <Panel title="Active emergencies" description="Select a case to run verified matching and make a real hospital request.">
        {active.length ? (
          <div className="portal-case-list">
            {active.map((item) => {
              const result = matches[item.id]
              const assignedAmbulance = data.ambulances.find(
                (vehicle) => vehicle.id === item.ambulance_id,
              )
              return (
                <article key={item.id} className="portal-case">
                  <div>
                    <strong>{item.emergency_type}</strong>
                    <span>{item.id.slice(0, 8)} · Severity {item.severity} · {item.latitude}, {item.longitude}</span>
                    {item.contact_phone && <span>Family callback: {item.contact_phone}</span>}
                    {assignedAmbulance && <span>Ambulance: {assignedAmbulance.vehicle_number}</span>}
                  </div>
                  <Status value={item.status} />
                  {!item.ambulance_id && (
                    <button className="portal-primary" onClick={() => assignNearest(item.id)} disabled={busy}>
                      Assign nearest ambulance
                    </button>
                  )}
                  <button className="portal-secondary" onClick={() => matchCase(item.id)} disabled={busy || !item.ambulance_id}>Match hospitals</button>
                  {result && !result.noVerifiedMatch && (
                    <select aria-label={`Hospital for ${item.id}`} value={selectedHospital[item.id] || ''} onChange={(event) => setSelectedHospital((old) => ({ ...old, [item.id]: event.target.value }))}>
                      <option value="">Choose verified hospital</option>
                      {result.choices.map((choice) => <option value={choice.hospitalId} key={choice.hospitalId}>{choice.hospitalName}{choice.estimatedEtaMinutes == null ? '' : ` · ${choice.estimatedEtaMinutes} min`}</option>)}
                    </select>
                  )}
                  {result?.noVerifiedMatch && <span className="portal-warning">No verified match</span>}
                  {result && !result.noVerifiedMatch && <button className="portal-primary" disabled={busy || !selectedHospital[item.id]} onClick={() => requestHospital(item.id, selectedHospital[item.id])}><Send size={15} /> Send request</button>}
                </article>
              )
            })}
          </div>
        ) : <Empty>No active emergencies.</Empty>}
      </Panel>
    </>
  )
}

function AmbulanceDirectory({ ambulances, perform, busy, token }) {
  const [locations, setLocations] = useState({})
  const [vehicleNumber, setVehicleNumber] = useState('')

  function locationFor(vehicle) {
    return locations[vehicle.id] || {
      latitude: vehicle.current_latitude ?? '',
      longitude: vehicle.current_longitude ?? '',
    }
  }

  return (
    <Panel title="Ambulance availability" description="Only available ambulances with a location reported in the last 30 minutes can be assigned as nearest.">
      <form
        className="portal-inline-form"
        onSubmit={(event) => {
          event.preventDefault()
          perform(async () => {
            await ambulancesApi.create(vehicleNumber, token)
            setVehicleNumber('')
          }, 'Ambulance registered.')
        }}
      >
        <input
          required
          maxLength="30"
          value={vehicleNumber}
          onChange={(event) => setVehicleNumber(event.target.value)}
          placeholder="Vehicle number"
          aria-label="Vehicle number"
        />
        <button className="portal-primary" disabled={busy}>Register ambulance</button>
      </form>
      {!ambulances.length ? (
        <Empty>No ambulances are registered.</Empty>
      ) : (
        <div className="portal-vehicle-list">
          {ambulances.map((vehicle) => {
            const location = locationFor(vehicle)
            const hasCoordinates =
              location.latitude !== '' && location.longitude !== ''
            return (
              <article className="portal-vehicle-location" key={vehicle.id}>
                <div className="portal-vehicle-heading">
                  <Ambulance size={18} />
                  <strong>{vehicle.vehicle_number}</strong>
                  <Status value={vehicle.status} />
                  <small>
                    {vehicle.location_updated_at
                      ? `Location reported ${formatTime(vehicle.location_updated_at)}`
                      : 'No location reported'}
                  </small>
                </div>
                <form
                  className="portal-inline-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    perform(async () => {
                      await ambulancesApi.updateLocation(
                        vehicle.id,
                        {
                          latitude: Number(location.latitude),
                          longitude: Number(location.longitude),
                        },
                        token,
                      )
                      setLocations((current) => {
                        const next = { ...current }
                        delete next[vehicle.id]
                        return next
                      })
                    }, 'Ambulance location updated.')
                  }}
                >
                  <input
                    type="number"
                    min="18.8"
                    max="19.4"
                    step="any"
                    aria-label={`${vehicle.vehicle_number} latitude`}
                    placeholder="Latitude"
                    required
                    value={location.latitude}
                    onChange={(event) =>
                      setLocations((current) => ({
                        ...current,
                        [vehicle.id]: {
                          ...location,
                          latitude: event.target.value,
                        },
                      }))
                    }
                  />
                  <input
                    type="number"
                    min="72.7"
                    max="73.1"
                    step="any"
                    aria-label={`${vehicle.vehicle_number} longitude`}
                    placeholder="Longitude"
                    required
                    value={location.longitude}
                    onChange={(event) =>
                      setLocations((current) => ({
                        ...current,
                        [vehicle.id]: {
                          ...location,
                          longitude: event.target.value,
                        },
                      }))
                    }
                  />
                  <button className="portal-secondary" disabled={busy || !hasCoordinates}>
                    Save location
                  </button>
                </form>
                {['Available', 'Off Duty'].includes(vehicle.status) && (
                  <button
                    className="portal-secondary"
                    disabled={busy}
                    onClick={() =>
                      perform(
                        () =>
                          ambulancesApi.updateStatus(
                            vehicle.id,
                            vehicle.status === 'Available' ? 'Off Duty' : 'Available',
                            token,
                          ),
                        vehicle.status === 'Available'
                          ? 'Ambulance marked off duty.'
                          : 'Ambulance marked available.',
                      )
                    }
                  >
                    {vehicle.status === 'Available'
                      ? 'Mark off duty'
                      : 'Mark available'}
                  </button>
                )}
              </article>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

function RequestTable({ requests, hospitals = [], actions }) {
  return (
    <div className="portal-request-list">
      {requests.map((request) => (
        <article className="portal-request" key={request.id}>
          <div><strong>{request.emergency_type || 'Emergency request'}</strong><span>{hospitals.find((item) => item.id === request.hospital_id)?.facility_name || 'Hospital'} · Severity {request.severity ?? '—'}</span></div>
          <Status value={request.request_status} />
          {request.decline_reason && <small>Reason: {request.decline_reason}</small>}
          {actions?.(request)}
        </article>
      ))}
    </div>
  )
}

function HospitalWorkspace({ page, data, user, perform, busy, token }) {
  const hospitalId = user.hospital_id || user.hospitalId
  const ownHospital = data.hospitals.find((item) => item.id === hospitalId)
  const pending = data.requests.filter((request) => request.request_status === 'Pending')

  async function respond(request, response) {
    await perform(
      () => hospitalRequestsApi.respond(request.id, response, undefined, token),
      response === 'Accept' ? 'Request accepted and dispatcher notified.' : 'Request declined.',
    )
  }

  if (page === 'availability') {
    return hospitalId
      ? <HospitalAvailabilityForm
          key={`${hospitalId}:${ownHospital?.last_updated || ''}`}
          hospitalId={hospitalId}
          hospital={ownHospital}
          token={token}
          perform={perform}
          busy={busy}
        />
      : <Panel title="Hospital availability" description="Unknown counts stay unknown; report only verified current information.">
          <div className="portal-warning-box">This hospital account is not linked to a hospital record. Ask an administrator to set its hospital ID.</div>
        </Panel>
  }

  return (
    <>
      <div className="portal-welcome"><div><span className="portal-kicker">HOSPITAL WORKSPACE</span><h2>{ownHospital?.facility_name || 'Incoming requests'}</h2><p>Respond to requests explicitly. Recommendations are not hospital acceptance.</p></div><Status value={ownHospital?.emergency_available == null ? 'Unknown' : staleReport(ownHospital.last_updated) ? 'Stale' : ownHospital.emergency_available ? 'Available' : 'Unavailable'} /></div>
      <div className="portal-metrics">
        <Metric label="Pending requests" value={pending.length} tone="amber" />
        <Metric label="Accepted requests" value={data.requests.filter((item) => item.request_status === 'Accepted').length} tone="green" />
        <Metric label="Declined requests" value={data.requests.filter((item) => item.request_status === 'Declined').length} tone="red" />
        <Metric label="Reported available beds" value={ownHospital?.available_beds == null ? 'Unknown' : staleReport(ownHospital.last_updated) ? `${ownHospital.available_beds} · stale` : ownHospital.available_beds} tone="blue" note={ownHospital?.last_updated ? `Updated ${formatTime(ownHospital.last_updated)}` : 'No live report'} />
      </div>
      <Panel title={page === 'overview' ? 'Incoming hospital requests' : 'Request history'} description={`${pending.length} awaiting response`}>
        {data.requests.length ? <RequestTable requests={data.requests} hospitals={data.hospitals} actions={(request) => request.request_status === 'Pending' && (
          <div className="portal-button-row">
            <button className="portal-primary" onClick={() => respond(request, 'Accept')} disabled={busy}>Accept</button>
            <button className="portal-danger" onClick={() => respond(request, 'Decline')} disabled={busy}>Decline</button>
          </div>
        )} /> : <Empty>No requests have been sent to this hospital account.</Empty>}
      </Panel>
    </>
  )
}

function HospitalAvailabilityForm({ hospitalId, hospital, token, perform, busy }) {
  const [availability, setAvailability] = useState({
    availableBeds: hospital?.available_beds ?? '',
    availableIcuBeds: hospital?.available_icu_beds ?? '',
    emergencyAvailable: hospital?.emergency_available === true,
  })
  return (
    <Panel title="Hospital availability" description="Unknown counts stay unknown; report only verified current information.">
      <div className="portal-data-note">Facility: <strong>{hospital?.facility_name || hospitalId}</strong> · Last report: {formatTime(hospital?.last_updated)}</div>
      <form className="portal-form" onSubmit={(event) => {
        event.preventDefault()
        perform(
          () => hospitalsApi.updateStatus(hospitalId, {
            availableBeds: availability.availableBeds === '' ? null : Number(availability.availableBeds),
            availableIcuBeds: availability.availableIcuBeds === '' ? null : Number(availability.availableIcuBeds),
            emergencyAvailable: availability.emergencyAvailable,
          }, token),
          'Availability updated.',
        )
      }}>
        <label>Available beds (leave empty if unknown)<input type="number" min="0" value={availability.availableBeds} onChange={(event) => setAvailability({ ...availability, availableBeds: event.target.value })} /></label>
        <label>Available ICU beds (leave empty if unknown)<input type="number" min="0" value={availability.availableIcuBeds} onChange={(event) => setAvailability({ ...availability, availableIcuBeds: event.target.value })} /></label>
        <label className="portal-check wide"><input type="checkbox" checked={availability.emergencyAvailable} onChange={(event) => setAvailability({ ...availability, emergencyAvailable: event.target.checked })} /> Emergency service is currently available (verified)</label>
        <button className="portal-primary wide" disabled={busy}>Update live status</button>
      </form>
    </Panel>
  )
}

function HospitalDirectory({ hospitals }) {
  return (
    <Panel title="Hospital directory" description="Static facility data is separate from live operational readiness.">
      <div className="portal-table-wrap">
        <table className="portal-table">
          <thead><tr><th>Facility</th><th>Type</th><th>Ward</th><th>Static beds</th><th>Live beds</th><th>Emergency status</th></tr></thead>
          <tbody>{hospitals.map((item) => (
            <tr key={item.id}>
              <td><strong>{item.facility_name}</strong><small>{item.address || 'Address not provided'}</small></td>
              <td>{item.facility_type || 'Unknown'}</td>
              <td>{item.ward || '—'}</td>
              <td>{item.total_beds ?? 'Unknown'}</td>
              <td>{item.available_beds == null ? 'Unknown' : `${item.available_beds}${staleReport(item.last_updated) ? ' (stale)' : ''}`}</td>
              <td><Status value={item.emergency_available == null ? 'Unknown' : staleReport(item.last_updated) ? 'Stale' : item.emergency_available ? 'Available' : 'Unavailable'} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Panel>
  )
}

function AdminWorkspace({ page, data, emergencies }) {
  if (page === 'hospitals') return <HospitalDirectory hospitals={data.hospitals} />
  const types = data.categories
  const largest = Math.max(1, ...types.map((item) => Number(item.count)))
  return (
    <>
      <div className="portal-welcome"><div><span className="portal-kicker">ADMINISTRATION</span><h2>System overview</h2><p>Aggregates from recorded backend data only.</p></div><span className="portal-data-note"><Shield size={16} /> Admin access</span></div>
      <div className="portal-metrics">
        <Metric label="Hospitals" value={data.hospitals.length} />
        <Metric label="Ambulances" value={data.ambulances.length} tone="blue" />
        <Metric label="Total emergencies" value={data.analytics?.totalEmergencies ?? '—'} tone="red" />
        <Metric label="Active emergencies" value={data.analytics?.pendingEmergencies ?? '—'} tone="amber" />
      </div>
      <div className="portal-columns">
        <Panel title="Emergency categories" description="Counts from actual emergency records.">
          {types.length ? <div className="portal-bars">{types.map((item) => <div key={item.emergency_type}><span>{item.emergency_type}</span><div><i style={{ width: `${Math.max(3, (Number(item.count) / largest) * 100)}%` }} /></div><strong>{item.count}</strong></div>)}</div> : <Empty>No analytics data recorded.</Empty>}
        </Panel>
        <Panel title="Hospital response statistics">
          {data.hospitalPerformance.length ? (
            <div className="portal-request-list">{data.hospitalPerformance.slice(0, 7).map((item) => <article className="portal-request" key={item.id}><div><strong>{item.facility_name}</strong><span>{item.total_requests} requests · {item.accepted} accepted · {item.declined} declined</span></div><small>{item.average_response_minutes == null ? 'Response time unavailable' : `${Number(item.average_response_minutes).toFixed(1)} min average response`}</small></article>)}</div>
          ) : <Empty>No hospital response history.</Empty>}
        </Panel>
      </div>
      <Panel title="Emergency records"><EmergencyTable emergencies={emergencies.slice(0, 10)} hospitals={data.hospitals} /></Panel>
    </>
  )
}

function AppEntry() {
  const { user, loading } = useAuth()
  const isLoginPath = ['/login', '/portal/login'].includes(window.location.pathname.replace(/\/$/, ''))
  if (loading) return <div className="portal-loading">Checking your session…</div>
  if (!user && !isLoginPath) window.history.replaceState({}, '', '/login')
  if (user && isLoginPath) window.history.replaceState({}, '', '/portal')
  return <Portal />
}

export default function PortalApp() {
  return <AuthProvider><AppEntry /></AuthProvider>
}
