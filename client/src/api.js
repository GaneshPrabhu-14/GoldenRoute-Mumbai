import { io } from 'socket.io-client'
import { useEffect, useState, useRef } from 'react'

const base = import.meta.env.VITE_API_URL || ''
export async function api(path, data) {
  const res = await fetch(
    base + '/api/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {},
  )
  if (!res.headers.get('content-type')?.includes('json'))
    throw Error('API unavailable. Check the local server.')
  const body = await res.json()
  if (!res.ok) throw Error(body.error || 'Could not complete the request')
  return body
}
export function useFeed(family) {
  const sync = useRef(null)
  const [received, stamp] = useState(0)
  const [state, set] = useState(null),
    [online, connect] = useState(false),
    [error, fail] = useState('')
  useEffect(() => {
    let seq = 0
    const socket = io(base || window.location.origin)
    async function refresh() {
      const id = ++seq
      try {
        const data = await (family ? api('family', family) : api('state'))
        if (id === seq) {
          set(data)
          stamp(Date.now())
          fail('')
        }
      } catch (e) {
        if (id === seq) fail(e.message)
      }
    }
    sync.current = refresh
    const onVisible = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', refresh)
    socket.on('connect', () => {
      connect(true)
      refresh()
    })
    socket.on('disconnect', () => connect(false))
    socket.on('changed', refresh)
    refresh()
    const timer = setInterval(refresh, 15000)
    return () => {
      sync.current = null
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', refresh)
      seq++
      clearInterval(timer)
      socket.disconnect()
    }
  }, [family])
  return {
    state,
    received,
    online: online && !error,
    error,
    refresh: () => sync.current?.(),
  }
}
export function gps() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(Error('GPS unavailable. Enter coordinates manually.'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (
          coords.latitude < 18.8 ||
          coords.latitude > 19.4 ||
          coords.longitude < 72.7 ||
          coords.longitude > 73.1
        )
          return reject(
            Error('Outside the Mumbai demo area. Use a sample pickup.'),
          )
        resolve({
          lat: +coords.latitude.toFixed(5),
          lng: +coords.longitude.toFixed(5),
        })
      },
      () =>
        reject(
          Error(
            'Location unavailable. Check permissions or enter coordinates.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  })
}

export const active = (c) => !['Arrived', 'Cancelled'].includes(c.status)
export const moving = (c) =>
  c.status === 'En route' || (!!c.departedAt && active(c))
export const incoming = (c) => c.status === 'Accepted' || moving(c)
export const alertedAt = (c) =>
  c.history.findLast((e) => e.status === 'Pending')?.at ?? c.history.at(-1).at
export const code = (c) => 'GR-' + c.id.slice(0, 6).toUpperCase()
export const time = (t) =>
  new Date(t).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
  })

export function useSession() {
  const feed = useFeed()
  const [busy, wait] = useState(false),
    [notice, say] = useState('')
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => say(''), 5200)
      return () => clearTimeout(timer)
    }
  }, [notice])
  async function run(fn) {
    wait(true)
    say('')
    try {
      const msg = await fn()
      if (!feed.online) await feed.refresh()
      if (typeof msg === 'string') say(msg)
    } catch (e) {
      say(
        e.message === 'Failed to fetch'
          ? 'Connection lost. Check the case status before retrying.'
          : e.message,
      )
      return false
    } finally {
      wait(false)
    }
  }
  function act(c, action, extra = {}) {
    const send = async () => {
      if (action === 'Locate' && !extra.lat) extra = await gps()
      await api('cases/' + c.id, {
        version: c.version,
        site: c.site,
        action,
        ...extra,
      })
      if (action === 'Withdraw')
        return 'Alert withdrawn. Select a hospital to continue.'
    }
    return run(send)
  }
  return { ...feed, run, act, busy, notice, dismiss: () => say('') }
}
