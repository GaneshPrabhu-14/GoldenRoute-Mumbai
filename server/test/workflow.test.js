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
test('departure before confirmation survives GPS, decline and rerouting without booking early', async () => {
  const start = await api('cases', intake)
  const before = (await api('state')).hospitals
  const family = { id: start.id, token: start.token }
  await change(start, 'Depart', undefined, 409)
  const first = await change(start, 'Alert', 'parel')
  const moving = await change(first, 'Depart')
  assert.equal(moving.status, 'Pending')
  assert.ok(moving.departedAt)
  assert.deepEqual((await api('state')).hospitals, before)
  assert.deepEqual(await api('family', family), {
    status: 'Pending',
    moving: true,
    destination: null,
    eta: null,
    asOf: null,
  })
  await change(moving, 'Depart', 'parel', 409)
  await change(moving, 'Arrive', 'parel', 409)
  const update = (c, lat) =>
    api('cases/' + c.id, {
      action: 'Locate',
      version: c.version,
      site: c.site,
      lat,
      lng: 72.842,
    })
  const located = await update(moving, 19.023)
  assert.equal(located.lat, 19.023)
  const reroute = await change(first, 'Decline')
  assert.equal(reroute.status, 'Matching')
  assert.equal(reroute.departedAt, moving.departedAt)
  assert.equal(reroute.trip, undefined)
  const lateFix = await update(located, 19.025)
  assert.equal(lateFix.status, 'Matching')
  assert.equal(lateFix.lat, 19.025)
  assert.equal(lateFix.trip, undefined)
  await api(
    'cases/' + located.id,
    {
      action: 'Locate',
      version: located.version,
      site: located.site,
      lat: 19.023,
      lng: 72.84,
    },
    409,
  )
  const position = await update(lateFix, 19.026)
  assert.equal(position.lat, 19.026)
  assert.equal(position.trip, undefined)
  const withdrawn = await change(
    await change(position, 'Alert', 'sion'),
    'Withdraw',
  )
  const second = await change(withdrawn, 'Alert', 'sion')
  await change(second, 'Depart', 'sion', 409)
  await change(first, 'Accept', 'parel', 409)
  const accepted = await change(second, 'Accept')
  assert.equal(accepted.status, 'En route')
  assert.equal(accepted.departedAt, moving.departedAt)
  assert.equal(
    accepted.history.filter((e) => e.status === 'En route').length,
    1,
  )
  assert.equal((await api('family', family)).destination, 'Sion City Hospital')
  const after = (await api('state')).hospitals
  for (const h of before)
    assert.equal(
      after.find((s) => s.id === h.id).beds,
      h.beds - (h.id === 'sion' ? 1 : 0),
    )
  await change(second, 'Accept', 'sion', 409)
  const latest = await api('cases/' + second.id, {
    action: 'Locate',
    site: 'sion',
    version: second.version,
    lat: 19.027,
    lng: 72.842,
  })
  assert.equal(latest.status, 'En route')
  await api(
    'cases/' + second.id,
    {
      action: 'Locate',
      site: 'sion',
      version: second.version,
      lat: 19.026,
      lng: 72.842,
    },
    409,
  )
  await change(latest, 'Arrive')
})
test('hospital acceptance racing with departure results in one reservation and one departure', async () => {
  const pending = await change(await api('cases', intake), 'Alert', 'parel')
  const beds = async () =>
    (await api('state')).hospitals.find((h) => h.id === 'parel').beds
  const before = await beds()
  await Promise.all([change(pending, 'Accept'), change(pending, 'Depart')])
  const c = (await api('state')).cases.find((c) => c.id === pending.id)
  assert.equal(c.status, 'En route')
  assert.equal(await beds(), before - 1)
  assert.equal(c.history.filter((e) => e.status === 'Accepted').length, 1)
  assert.equal(c.history.filter((e) => e.status === 'En route').length, 1)
  await change(c, 'Arrive')
})
