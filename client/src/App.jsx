import { useState } from 'react'
import './App.css'
import HospitalDashboard from './pages/hospital/HospitalDashboard'

const initialRequests = [
  {
    id: 'GR-2026-001',
    patient: 'Demo Patient 01',
    emergency: 'Road Accident',
    priority: 'High',
    eta: '5 mins',
    status: 'Pending',
  },
  {
    id: 'GR-2026-002',
    patient: 'Demo Patient 02',
    emergency: 'Cardiac Emergency',
    priority: 'High',
    eta: '8 mins',
    status: 'Pending',
  },
  {
    id: 'GR-2026-003',
    patient: 'Demo Patient 03',
    emergency: 'General Emergency',
    priority: 'Medium',
    eta: '12 mins',
    status: 'Pending',
  },
]

const statuses = [
  'Assigned',
  'En Route',
  'Patient Picked Up',
  'Reached Hospital',
]

function EmergencyPage({ status, setStatus, request }) {
  const hospitalResponse = request?.status || 'Pending'

  const hospitalName =
    hospitalResponse === 'Accepted'
      ? 'City General Hospital'
      : hospitalResponse === 'Rejected'
        ? 'Searching for backup hospital'
        : 'Awaiting hospital confirmation'

  return (
    <div className="emergency-page">
      <div className="page-intro">
        <div>
          <p className="breadcrumb">Ambulance Portal / Emergency</p>
          <h2>Emergency Details</h2>
          <p>Manage your assigned emergency case and update its progress.</p>
        </div>
        <span className="priority-badge">HIGH PRIORITY</span>
      </div>

      <div className="emergency-summary">
        <div><span>CASE ID</span><strong>{request?.id || 'GR-2026-001'}</strong></div>
        <div><span>CASE STATUS</span><strong>{status}</strong></div>
        <div>
          <span>HOSPITAL RESPONSE</span>
          <strong className={
            hospitalResponse === 'Accepted' ? 'green-text' :
            hospitalResponse === 'Rejected' ? 'red-text' : 'yellow-text'
          }>{hospitalResponse}</strong>
        </div>
      </div>

      <div className="emergency-details-grid">
        <section className="panel">
          <h2>Patient Information</h2>
          <div className="case-detail"><span>Patient Name</span><strong>Demo Patient</strong></div>
          <div className="case-detail"><span>Age</span><strong>Demo data</strong></div>
          <div className="case-detail"><span>Contact Number</span><strong>Not provided</strong></div>
          <div className="case-detail"><span>Emergency Type</span><strong>{request?.emergency || 'Accident (Demo)'}</strong></div>
        </section>

        <section className="panel">
          <h2>Location & Hospital</h2>
          <div className="case-detail"><span>Pickup Location</span><strong>Awaiting GPS integration</strong></div>
          <div className="case-detail"><span>Destination Hospital</span><strong>{hospitalName}</strong></div>
          <div className="case-detail">
            <span>Hospital Response</span>
            <strong className={
              hospitalResponse === 'Accepted' ? 'green-text' :
              hospitalResponse === 'Rejected' ? 'red-text' : 'yellow-text'
            }>{hospitalResponse}</strong>
          </div>
          <div className="case-detail"><span>Estimated Arrival</span><strong>{request?.eta || 'Not available'}</strong></div>
        </section>
      </div>

      <section className="panel progress-panel">
        <h2>Emergency Progress</h2>
        <p className="progress-description">Update the case status as the ambulance operation progresses.</p>
        <div className="progress-steps">
          {statuses.map((item, index) => {
            const completed = index <= statuses.indexOf(status)
            return (
              <div className={`progress-step ${completed ? 'completed' : ''}`} key={item}>
                <div className="progress-circle">{completed ? '✓' : index + 1}</div>
                <span>{item}</span>
              </div>
            )
          })}
        </div>
        <div className="status-actions">
          {statuses.map((item, index) => (
            <button
              key={item}
              disabled={index <= statuses.indexOf(status)}
              className="primary-button status-button"
              onClick={() => setStatus(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

function App() {
  const [activePage, setActivePage] = useState('Dashboard')
  const [requests, setRequests] = useState(initialRequests)
  const [emergencyStatus, setEmergencyStatus] = useState('Assigned')

  const [hospitalResources, setHospitalResources] = useState({
    generalBeds: 34,
    icuBeds: 4,
    ventilators: 6,
    hospitalReady: true,
  })

  const updateHospitalResources = (resource, value) => {
    setHospitalResources((previous) => ({
      ...previous,
      [resource]: value,
    }))
  }

  const activeRequest = requests.find((request) => request.id === 'GR-2026-001')

  const handleRequestDecision = (id, newStatus) => {
    // Extra parent-level safeguard against accepting while the hospital is offline.
    if (newStatus === 'Accepted' && !hospitalResources.hospitalReady) return

    setRequests((previousRequests) =>
      previousRequests.map((request) =>
        request.id === id ? { ...request, status: newStatus } : request
      )
    )
  }

  const navItems = [
    { name: 'Dashboard', icon: '▦' },
    { name: 'Emergency', icon: '🚨' },
    { name: 'Hospitals', icon: '✚' },
    { name: 'History', icon: '◷' },
    { name: 'Settings', icon: '⚙' },
    { name: 'Hospital Dashboard', icon: '🏥' },
  ]

  if (activePage === 'Hospital Dashboard') {
    return (
      <>
        <button
          onClick={() => setActivePage('Dashboard')}
          style={{
            position: 'fixed',
            top: '15px',
            right: '20px',
            zIndex: 1000,
            padding: '10px 16px',
            background: '#102A43',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontWeight: 600,
          }}
        >
          ← Ambulance Dashboard
        </button>

        <HospitalDashboard
          requests={requests}
          onRequestDecision={handleRequestDecision}
          resources={hospitalResources}
          onResourceChange={updateHospitalResources}
        />
      </>
    )
  }

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">✚</div>
          <div><h2>GoldenRoute</h2><span>Emergency Response</span></div>
        </div>
        <div className="sidebar-label">MAIN MENU</div>
        <nav className="nav-menu">
          {navItems.map((item) => (
            <button
              key={item.name}
              className={`nav-item ${activePage === item.name ? 'active' : ''}`}
              onClick={() => setActivePage(item.name)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="support-icon">?</div>
          <div><strong>Need assistance?</strong><span>Contact dispatch support</span></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">Ambulance Portal / {activePage}</p>
            <h1>{activePage}</h1>
          </div>
          <div className="profile-area">
            <div className="online-status"><span className="status-dot"></span>Online</div>
            <div className="profile-avatar">A1</div>
            <div className="profile-info"><strong>Ambulance Unit 01</strong><span>Driver Dashboard</span></div>
          </div>
        </header>

        {activePage === 'Emergency' ? (
          <EmergencyPage status={emergencyStatus} setStatus={setEmergencyStatus} request={activeRequest} />
        ) : activePage === 'Dashboard' ? (
          <>
            <section className="welcome-section">
              <div><h2>Good evening, Team! 👋</h2><p>Here is your ambulance operations overview.</p></div>
              <span className="date-label">LIVE OPERATIONS</span>
            </section>

            <section className="stats-grid">
              <article className="stat-card">
                <div className="stat-top"><span>Active Emergencies</span><span className="stat-icon red-icon">🚨</span></div>
                <h3>02</h3><p className="stat-note">Currently assigned cases</p>
              </article>
              <article className="stat-card">
                <div className="stat-top"><span>Ambulance Status</span><span className="stat-icon green-icon">✓</span></div>
                <h3 className="green-text">Available</h3><p className="stat-note">Unit is online and connected</p>
              </article>
              <article className="stat-card">
                <div className="stat-top"><span>Current Priority</span><span className="stat-icon yellow-icon">!</span></div>
                <h3 className="yellow-text">High</h3><p className="stat-note">Priority of demo case</p>
              </article>
            </section>

            <section className="panel" style={{ marginTop: '24px' }}>
              <div className="panel-heading">
                <div><h2>Hospital Availability</h2><p>Live resource availability · City General Hospital</p></div>
                <span className="live-badge">LIVE</span>
              </div>
              <div className="hospital-stats">
                <div className="hospital-stat-card"><span>General Beds</span><h2 className="stat-green">{hospitalResources.generalBeds}</h2></div>
                <div className="hospital-stat-card"><span>ICU Beds</span><h2 className="stat-green">{hospitalResources.icuBeds}</h2></div>
                <div className="hospital-stat-card"><span>Ventilators</span><h2 className="stat-green">{hospitalResources.ventilators}</h2></div>
              </div>
              <p className={hospitalResources.hospitalReady ? 'green-text' : 'red-text'}>
                {hospitalResources.hospitalReady ? 'Hospital Ready to Receive Emergencies' : 'Hospital Currently Not Ready'}
              </p>
            </section>

            <section className="content-grid">
              <article className="panel map-panel">
                <div className="panel-heading">
                  <div><h2>Live Tracking</h2><p>Ambulance location and route overview</p></div>
                  <span className="live-badge"><span className="status-dot"></span>LIVE</span>
                </div>
                <div className="map-placeholder">
                  <div className="map-message"><div className="map-pin">⌖</div><strong>Live Map View</strong><span>Map integration will be added here</span></div>
                  <div className="map-attribution">Demo map placeholder</div>
                </div>
              </article>

              <article className="panel case-panel">
                <div className="panel-heading">
                  <div><h2>Emergency Case</h2><p>Current assigned case details</p></div>
                  <span className="priority-badge">HIGH</span>
                </div>
                <div className="case-id">CASE ID: {activeRequest?.id}</div>
                <div className="case-detail"><span>Patient</span><strong>Demo Patient</strong></div>
                <div className="case-detail"><span>Pickup Location</span><strong>Location pending</strong></div>
                <div className="case-detail">
                  <span>Assigned Hospital</span>
                  <strong>
                    {activeRequest?.status === 'Accepted' ? 'City General Hospital' :
                     activeRequest?.status === 'Rejected' ? 'Searching for backup hospital' : 'Awaiting confirmation'}
                  </strong>
                </div>
                <div className="case-detail">
                  <span>Hospital Response</span>
                  <strong className={
                    activeRequest?.status === 'Accepted' ? 'green-text' :
                    activeRequest?.status === 'Rejected' ? 'red-text' : 'yellow-text'
                  }>{activeRequest?.status || 'Pending'}</strong>
                </div>
                <button className="primary-button" onClick={() => setActivePage('Emergency')}>
                  View Emergency Details →
                </button>
              </article>
            </section>
          </>
        ) : (
          <div className="panel" style={{ marginTop: '25px' }}>
            <h2>{activePage}</h2>
            <p>This section will be developed in the next steps.</p>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
