import { apiRequest } from './apiClient'

export const hospitalsApi = {
  list: () => apiRequest('hospitals'),
  get: (id) => apiRequest(`hospitals/${encodeURIComponent(id)}`),
  updateStatus: (id, body, token) =>
    apiRequest(`hospitals/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body,
      token,
    }),
}

export const emergenciesApi = {
  list: (token) => apiRequest('emergencies', { token }),
  create: (body, token) =>
    apiRequest('emergencies', { method: 'POST', body, token }),
  match: (id, token) =>
    apiRequest(`emergencies/${encodeURIComponent(id)}/match`, {
      method: 'POST',
      body: {},
      token,
    }),
  assignNearestAmbulance: (id, token) =>
    apiRequest(`emergencies/${encodeURIComponent(id)}/assign-nearest`, {
      method: 'POST',
      body: {},
      token,
    }),
  updateStatus: (id, status, token) =>
    apiRequest(`emergencies/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
      token,
    }),
}

export const ambulancesApi = {
  list: (token) => apiRequest('ambulances', { token }),
  create: (vehicleNumber, token) =>
    apiRequest('ambulances', {
      method: 'POST',
      body: { vehicleNumber },
      token,
    }),
  updateLocation: (id, location, token) =>
    apiRequest(`ambulances/${encodeURIComponent(id)}/location`, {
      method: 'PATCH',
      body: location,
      token,
    }),
  updateStatus: (id, status, token) =>
    apiRequest(`ambulances/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
      token,
    }),
}

export const hospitalRequestsApi = {
  list: (token) => apiRequest('hospital-requests', { token }),
  create: (emergencyId, hospitalId, token) =>
    apiRequest('hospital-requests', {
      method: 'POST',
      body: { emergencyId, hospitalId },
      token,
    }),
  respond: (id, response, declineReason, token) =>
    apiRequest(`hospital-requests/${encodeURIComponent(id)}/respond`, {
      method: 'POST',
      body: { response, ...(declineReason ? { declineReason } : {}) },
      token,
    }),
}

export const analyticsApi = {
  overview: (token) => apiRequest('analytics/overview', { token }),
  emergencies: (token) => apiRequest('analytics/emergencies', { token }),
  hospitals: (token) => apiRequest('analytics/hospital-performance', { token }),
  ambulances: (token) => apiRequest('analytics/ambulances', { token }),
}
