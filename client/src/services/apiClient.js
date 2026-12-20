const configuredBase = import.meta.env.VITE_API_BASE_URL || '/api'
const base = configuredBase.replace(/\/+$/, '')

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${base}/${path.replace(/^\/+/, '')}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new Error('Cannot reach GoldenRoute API. Check that the backend is running.')
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event('goldenroute:session-expired'))
    }
    throw new Error(payload?.message || payload?.error || `Request failed (${response.status})`)
  }
  return payload?.data ?? payload
}

export function getApiBase() {
  return base
}
