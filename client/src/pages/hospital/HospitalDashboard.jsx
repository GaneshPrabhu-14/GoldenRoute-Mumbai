import { useState } from 'react'
import './HospitalDashboard.css'

function HospitalDashboard({
  requests,
  onRequestDecision,
  resources,
  onResourceChange,
}) {
  const [activeSection, setActiveSection] = useState('Overview')

  const navItems = [
    { name: 'Overview', icon: '▦' },
    { name: 'Emergency Requests', icon: '♧' },
    { name: 'Bed Management', icon: '▤' },
    { name: 'Ambulance Tracking', icon: '⌖' },
    { name: 'Emergency History', icon: '◷' },
    { name: 'Settings', icon: '⚙' },
  ]

  const handleRequest = (id, status) => {
    // Prevent accepting requests while the hospital is not ready.
    if (status === 'Accepted' && !resources.hospitalReady) return
    onRequestDecision(id, status)
  }

  const pendingCount = requests.filter(
    (request) => request.status === 'Pending'
  ).length

  const historyRequests = requests.filter(
    (request) => request.status !== 'Pending'
  )

  const totalAvailableBeds = resources.generalBeds + resources.icuBeds

  const updateResource = (resource, change, max) => {
    const current = resources[resource]
    onResourceChange(
      resource,
      Math.max(0, Math.min(max, current + change))
    )
  }

  const renderRequests = (list) => (
    <div className="request-list">
      {list.length === 0 ? (
        <div className="empty-state">
          <span>✓</span>
          <h3>No requests found</h3>
          <p>There are no requests in this section currently.</p>
        </div>
      ) : (
        list.map((request) => (
          <div className="request-card" key={request.id}>
            <div className="request-card-top">
              <div>
                <span className="request-id">{request.id}</span>
                <h3>{request.emergency}</h3>
                <p>{request.patient}</p>
              </div>
              <span className={`priority-tag ${request.priority.toLowerCase()}`}>
                {request.priority}
              </span>
            </div>

            <div className="request-details">
              <span>🚑 Ambulance ETA: {request.eta}</span>
              <span className="request-status">{request.status}</span>
            </div>

            {request.status === 'Pending' ? (
              <div className="request-actions">
                <button
                  className="accept-btn"
                  onClick={() => handleRequest(request.id, 'Accepted')}
                  disabled={!resources.hospitalReady}
                  title={
                    resources.hospitalReady
                      ? 'Accept this emergency request'
                      : 'Turn Hospital Readiness ON to accept requests'
                  }
                >
                  {resources.hospitalReady ? 'Accept Request' : 'Hospital Not Ready'}
                </button>

                <button
                  className="reject-btn"
                  onClick={() => handleRequest(request.id, 'Rejected')}
                >
                  Reject
                </button>
              </div>
            ) : (
              <div className={`decision-message ${request.status.toLowerCase()}`}>
                Request {request.status}
              </div>
            )}
            {request.status === 'Pending' && !resources.hospitalReady && (
              <p className="panel-description" role="status">
                New requests cannot be accepted while hospital readiness is OFF.
              </p>
            )}
          </div>
        ))
      )}
    </div>
  )

  const renderOverview = () => (
    <>
      <section className="hospital-welcome">
        <div>
          <h1>Welcome, Hospital Admin 👋</h1>
          <p>Monitor hospital readiness and manage incoming emergencies.</p>
        </div>
        <div className="hospital-date">LIVE DASHBOARD</div>
      </section>

      <section className="hospital-stats">
        <div className="hospital-stat-card">
          <span>Total Beds</span>
          <h2>120</h2>
          <p>Hospital capacity</p>
        </div>
        <div className="hospital-stat-card">
          <span>Available Beds</span>
          <h2 className="stat-green">{totalAvailableBeds}</h2>
          <p>Ready for admission</p>
        </div>
        <div className="hospital-stat-card">
          <span>ICU Beds</span>
          <h2>{resources.icuBeds}</h2>
          <p>Available out of 12</p>
        </div>
        <div className="hospital-stat-card">
          <span>Pending Requests</span>
          <h2 className="stat-red">{pendingCount}</h2>
          <p>Awaiting response</p>
        </div>
      </section>

      <section className="hospital-content-grid">
        <div className="hospital-panel requests-panel">
          <div className="hospital-panel-heading">
            <div>
              <h2>Incoming Emergency Requests</h2>
              <p>Review and respond to ambulance requests.</p>
            </div>
            <span className="request-count">{pendingCount} Pending</span>
          </div>
          {renderRequests(requests.filter((r) => r.status === 'Pending'))}
          <button
            className="section-link"
            onClick={() => setActiveSection('Emergency Requests')}
          >
            View All Requests →
          </button>
        </div>

        <div className="hospital-side-panels">
          <div className="hospital-panel">
            <h2>Hospital Readiness</h2>
            <p className="panel-description">Current resource availability</p>
            <div className="resource-row">
              <span>General Beds</span>
              <strong>{resources.generalBeds} Available</strong>
            </div>
            <div className="resource-row">
              <span>ICU Beds</span>
              <strong>{resources.icuBeds} Available</strong>
            </div>
            <div className="resource-row">
              <span>Ventilators</span>
              <strong>{resources.ventilators} Available</strong>
            </div>
            <div className={`readiness-indicator ${resources.hospitalReady ? '' : 'not-ready'}`}>
              <span></span>
              {resources.hospitalReady ? 'Hospital Ready' : 'Hospital Not Ready'}
            </div>
          </div>

          <div className="hospital-panel tracking-panel">
            <h2>Ambulance Tracking</h2>
            <p className="panel-description">Incoming ambulance overview</p>
            <div className="tracking-placeholder">
              <span>⌖</span>
              <p>Live map integration</p>
              <small>Ambulance locations will appear here.</small>
            </div>
          </div>
        </div>
      </section>
    </>
  )

  const renderBedManagement = () => (
    <section className="hospital-panel management-panel">
      <h2>Hospital Bed Management</h2>
      <p className="panel-description">
        Update resource availability. These changes currently apply to this demo session.
      </p>
      <div className="bed-management-grid">
        <div className="bed-resource-card">
          <span>General Beds</span>
          <h2>{resources.generalBeds} <small>/ 108</small></h2>
          <div className="bed-controls">
            <button onClick={() => updateResource('generalBeds', -1, 108)} disabled={resources.generalBeds === 0}>−</button>
            <button onClick={() => updateResource('generalBeds', 1, 108)} disabled={resources.generalBeds === 108}>+</button>
          </div>
          <p>Available general beds</p>
        </div>
        <div className="bed-resource-card">
          <span>ICU Beds</span>
          <h2>{resources.icuBeds} <small>/ 12</small></h2>
          <div className="bed-controls">
            <button onClick={() => updateResource('icuBeds', -1, 12)} disabled={resources.icuBeds === 0}>−</button>
            <button onClick={() => updateResource('icuBeds', 1, 12)} disabled={resources.icuBeds === 12}>+</button>
          </div>
          <p>Available ICU beds</p>
        </div>
        <div className="bed-resource-card">
          <span>Ventilators</span>
          <h2>{resources.ventilators} <small>/ 10</small></h2>
          <div className="bed-controls">
            <button onClick={() => updateResource('ventilators', -1, 10)} disabled={resources.ventilators === 0}>−</button>
            <button onClick={() => updateResource('ventilators', 1, 10)} disabled={resources.ventilators === 10}>+</button>
          </div>
          <p>Available ventilators</p>
        </div>
      </div>
    </section>
  )

  const renderSection = () => {
    switch (activeSection) {
      case 'Overview':
        return renderOverview()

      case 'Emergency Requests':
        return (
          <section className="hospital-panel management-panel">
            <div className="hospital-panel-heading">
              <div>
                <h2>Emergency Requests</h2>
                <p>Manage all incoming ambulance requests.</p>
              </div>
              <span className="request-count">{pendingCount} Pending</span>
            </div>
            {renderRequests(requests)}
          </section>
        )

      case 'Bed Management':
        return renderBedManagement()

      case 'Ambulance Tracking':
        return (
          <section className="hospital-panel management-panel">
            <h2>Ambulance Tracking</h2>
            <p className="panel-description">
              Monitor incoming ambulances and their estimated arrival.
            </p>
            <div className="tracking-placeholder large-tracking">
              <span>⌖</span>
              <p>Live Map Integration</p>
              <small>GPS and real-time ambulance tracking will be connected here.</small>
            </div>
            <h3>Incoming Ambulances</h3>
            {requests.filter((r) => r.status === 'Accepted').length === 0 ? (
              <p className="panel-description">No accepted ambulance requests yet.</p>
            ) : (
              requests.filter((r) => r.status === 'Accepted').map((r) => (
                <div className="resource-row" key={r.id}>
                  <span>{r.id} · {r.emergency}</span>
                  <strong>ETA: {r.eta}</strong>
                </div>
              ))
            )}
          </section>
        )

      case 'Emergency History':
        return (
          <section className="hospital-panel management-panel">
            <h2>Emergency History</h2>
            <p className="panel-description">
              Previously accepted and rejected requests.
            </p>
            {renderRequests(historyRequests)}
          </section>
        )

      case 'Settings':
        return (
          <section className="hospital-panel management-panel">
            <h2>Hospital Settings</h2>
            <p className="panel-description">
              Manage your hospital's emergency readiness.
            </p>
            <div className="settings-row">
              <div>
                <h3>Hospital Readiness</h3>
                <p>Allow the hospital to receive new emergency requests.</p>
              </div>
              <button
                className={`readiness-toggle ${resources.hospitalReady ? 'enabled' : ''}`}
                onClick={() => onResourceChange('hospitalReady', !resources.hospitalReady)}
                aria-pressed={resources.hospitalReady}
              >
                {resources.hospitalReady ? 'ON' : 'OFF'}
              </button>
            </div>
          </section>
        )

      default:
        return null
    }
  }

  return (
    <div className="hospital-dashboard">
      <aside className="hospital-sidebar">
        <div className="hospital-brand">
          <span className="brand-icon">✚</span>
          <h2>GoldenRoute</h2>
        </div>
        <div className="hospital-profile">
          <div className="hospital-avatar">H</div>
          <div>
            <h3>City General Hospital</h3>
            <p>Hospital Admin</p>
          </div>
        </div>
        <nav className="hospital-nav">
          {navItems.map((item) => (
            <button
              key={item.name}
              className={activeSection === item.name ? 'active' : ''}
              onClick={() => setActiveSection(item.name)}
            >
              {item.icon} {item.name}
            </button>
          ))}
        </nav>
        <div className="hospital-sidebar-footer">
          <span className="online-dot"></span>
          Hospital System Online
        </div>
      </aside>

      <main className="hospital-main">
        <header className="hospital-topbar">
          <div>
            <p className="breadcrumb">GoldenRoute / Hospital / {activeSection}</p>
            <h2>{activeSection}</h2>
          </div>
          <div className="hospital-top-status">
            <span className="online-dot"></span>
            System Online
          </div>
        </header>
        {renderSection()}
      </main>
    </div>
  )
}

export default HospitalDashboard
