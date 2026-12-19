import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
let child, base
const offline = 'http://127.0.0.1:1'
const intake = {
  unit: 'MH-02',
  age: 30,
  need: 'Trauma',
  severity: 4,
  icu: true,
  lat: 19.018,
  lng: 72.842,
}
before(async () => {
  child = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      PORT: '0',
      DATABASE_URL: '',
      PGDATA_LOCAL: 'memory://',
      ML_URL: offline,
      OSRM_URL: offline,
      WEATHER_API_URL: offline,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve, reject) => {
    child.once('exit', () => reject(Error('Server startup failed')))
    child.stdout.on('data', (buf) => {
      const url = buf.toString().match(/http:\/\/127.0.0.1:\d+/)
      if (url) {
        base = url[0] + '/api/'
        resolve()
      }
    })
  })
})
after(async () => {
  if (child?.exitCode === null) {
    child.kill()
    await once(child, 'exit')
  }
})
async function api(path, data, expected = 200) {
  const res = await fetch(
    base + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {},
  )
  const result = await res.json()
  assert.equal(res.status, expected, JSON.stringify(result))
  return result
}
const change = (c, action, site = c.site, expected) =>
  api('cases/' + c.id, { version: c.version, action, site }, expected)
test('validation, offline fallbacks, decline, stale decision, family isolation and arrival', async () => {
  await api('cases', { ...intake, lat: 80 }, 400)
  let c = await api('cases', intake)
  const family = { id: c.id, token: c.token }
  await api('family', { ...family, token: 'a'.repeat(48) }, 403)
  const path = 'cases/' + c.id + '/matches'
  const result = await api(path)
  assert.equal(result.rain, null)
  assert.equal(result.model, false)
  assert.ok(
    result.choices.length > 1 &&
      result.choices.every(
        (h) => h.eta === null && !h.road && h.services.includes('Trauma'),
      ),
  )
  await change(c, 'Arrive', undefined, 409)
  c = await change(c, 'Alert', 'parel')
  assert.equal(c.trip.eta, null)
  assert.equal((await api('family', family)).destination, null)
  const declined = await change(c, 'Decline')
  await change(c, 'Accept', 'parel', 409)
  assert.ok(!(await api(path)).choices.some((h) => h.id === 'parel'))
  await change(declined, 'Alert', 'parel', 409)
  c = await change(declined, 'Alert', 'sion')
  c = await change(c, 'Accept')
  c = await change(c, 'Depart')
  c = await api('cases/' + c.id, {
    action: 'Locate',
    version: c.version,
    lat: 19.025,
    lng: 72.84,
  })
  assert.equal(c.lat, 19.025)
  await change(c, 'Arrive')
  const view = await api('family', family)
  assert.equal(view.status, 'Arrived')
  assert.equal(view.destination, 'Sion City Hospital')
  assert.deepEqual(Object.keys(view).sort(), [
    'asOf',
    'destination',
    'eta',
    'status',
  ])
})
test('last ICU bed is reserved exactly once and restored on cancellation', async () => {
  const site = async () =>
    (await api('state')).hospitals.find((h) => h.id === 'bandra')
  const h = await site()
  await api('sites/bandra', { ...h, beds: 0, icu: 1 }, 400)
  await api('sites/bandra', { ...h, beds: 2, icu: 1 })
  await api('sites/bandra', h, 409)
  const pending = await Promise.all(
    [1, 2].map(async () =>
      change(await api('cases', intake), 'Alert', 'bandra'),
    ),
  )
  const results = await Promise.all(
    pending.map((c) =>
      fetch(base + 'cases/' + c.id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'Accept',
          version: c.version,
          site: 'bandra',
        }),
      }),
    ),
  )
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  assert.equal((await site()).icu, 0)
  await change(await results.find((r) => r.ok).json(), 'Cancel')
  assert.equal((await site()).icu, 1)
})
test('withdrawing an unanswered alert preserves the case and blocks a late acceptance', async () => {
  const c = await api('cases', intake)
  const before = (await api('state')).hospitals.find((h) => h.id === 'parel')
  const pending = await change(c, 'Alert', 'parel')
  await change(pending, 'Withdraw', 'sion', 409)
  const withdrawn = await change(pending, 'Withdraw')
  assert.equal(withdrawn.status, 'Matching')
  assert.equal(withdrawn.history.at(-2).status, 'Withdrawn')
  assert.equal(withdrawn.trip, undefined)
  await change(pending, 'Accept', 'parel', 409)
  assert.deepEqual(
    (await api('state')).hospitals.find((h) => h.id === 'parel'),
    before,
  )
  const next = await change(withdrawn, 'Alert', 'sion')
  assert.equal(next.site, 'sion')
  assert.equal(next.token, c.token)
  const accepted = await change(next, 'Accept')
  await change(accepted, 'Withdraw', 'sion', 409)
  await change(accepted, 'Cancel')
})
