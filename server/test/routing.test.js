import { test } from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { setTimeout as pause } from 'node:timers/promises'
import assert from 'node:assert/strict'

// Hold route responses until the test explicitly releases them, in reverse order.
test('a slow map provider cannot block departure or overwrite a replacement route', async (t) => {
  const held = []
  const osrm = createServer((req, res) => {
    if (!req.url.startsWith('/route/')) return res.writeHead(503).end()
    held.push((minutes) =>
      res.end(
        JSON.stringify(
          minutes === null
            ? { routes: [{ duration: 12, distance: 6, geometry: {} }] }
            : {
                routes: [
                  {
                    distance: minutes * 1000,
                    duration: minutes * 60,
                    geometry: {
                      coordinates: [
                        [72.84, 19.02],
                        [72.85, 19.03],
                      ],
                    },
                  },
                ],
              },
        ),
      ),
    )
  })
  osrm.listen(0, '127.0.0.1')
  await once(osrm, 'listening')
  const child = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      PORT: '0',
      DATABASE_URL: '',
      PGDATA_LOCAL: 'memory://',
      OSRM_URL: 'http://127.0.0.1:' + osrm.address().port,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(async () => {
    osrm.close()
    osrm.closeAllConnections()
    if (child.exitCode === null) {
      child.kill()
      await once(child, 'exit')
    }
  })
  const base = await new Promise((resolve, reject) => {
    child.once('exit', () => reject(Error('startup failed')))
    child.stdout.on('data', (buf) => {
      const url = buf.toString().match(/http:\/\/127.0.0.1:\d+/)
      if (url) resolve(url[0] + '/api/')
    })
  })
  async function api(path, data) {
    const res = await fetch(base + path, {
      signal: AbortSignal.timeout(2000),
      ...(data && {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      }),
    })
    assert.equal(res.status, 200)
    return res.json()
  }
  const start = await api('cases', {
    unit: 'TEST',
    age: null,
    need: 'Trauma',
    icu: false,
    severity: 2,
    lat: 19.018,
    lng: 72.842,
  })
  const send = (c, action, site = c.site, extra = {}) =>
    api('cases/' + c.id, { version: c.version, site, action, ...extra })
  const read = async () => (await api('state')).cases[0]
  async function until(fn) {
    for (let i = 0; i < 100; i++) {
      if (await fn()) return
      await pause(15)
    }
    assert.fail('Timed out waiting for routing state')
  }
  const alert = await send(start, 'Alert', 'parel')
  await until(() => held.length === 1)
  const moving = await send(alert, 'Depart')
  assert.ok(moving.departedAt)
  const located = await send(moving, 'Locate', 'parel', {
    lat: 19.021,
    lng: 72.84,
  })
  await until(() => held.length === 2)
  const rejected = await send(located, 'Decline')
  assert.equal(rejected.lat, 19.021)
  const replacement = await send(rejected, 'Alert', 'sion')
  await until(() => held.length === 3)
  const confirmed = await send(replacement, 'Accept')
  held[2](7)
  await until(async () => (await read()).trip.eta === 7)
  held[1](18)
  held[0](22)
  await pause(100)
  const current = await read()
  assert.equal(current.trip.eta, 7)
  assert.equal(current.site, 'sion')
  assert.equal(current.version, confirmed.version)
  assert.equal(current.status, 'En route')
  const malformed = await send(confirmed, 'Locate', 'sion', {
    lat: 19.022,
    lng: 72.84,
  })
  await until(() => held.length === 4)
  held[3](null)
  await until(async () => !(await read()).trip.lookup)
  const fallback = await read()
  assert.equal(fallback.trip.eta, null)
  assert.deepEqual(fallback.trip.line, [])
  await send(malformed, 'Arrive')
})
