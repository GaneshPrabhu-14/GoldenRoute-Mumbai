import { apiRequest } from './apiClient'

export function login(credentials) {
  return apiRequest('auth/login', { method: 'POST', body: credentials })
}

export function registerFamily(credentials) {
  return apiRequest('auth/register-family', {
    method: 'POST',
    body: credentials,
  })
}

export function getCurrentUser(token) {
  return apiRequest('auth/me', { token })
}
