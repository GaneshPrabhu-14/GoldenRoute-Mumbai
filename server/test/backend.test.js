import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import 'dotenv/config'
import { database } from '../src/config/database.js'
import { loadEnv } from '../src/config/env.js'
import { createApp } from '../src/app.js'

process.env.NODE_ENV = 'development'
const tempDirectory = await mkdtemp(path.join(tmpdir(), 'goldenroute-test-'))
process.env.PGDATA_LOCAL = tempDirectory
const databaseContext = await database()

const env = loadEnv()
const app = createApp({ ...databaseContext, env, io: null })
const httpServer = createServer(app)
await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
const port = httpServer.address().port
const baseUrl = `http://127.0.0.1:${port}`

async function request(url, options = {}) {
  const response = await fetch(url, options)
  const body = await response.json()
  return { response, body }
}

async function register(role = 'ambulance', suffix = '') {
  const email = `${role}${suffix}@example.test`
  return request(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `Test ${role}`,
      email,
      password: 'test-password-123',
      role,
    }),
  })
}

test('health endpoint responds and reports ML status', async () => {
  const { response, body } = await request(`${baseUrl}/api/health`)
  assert.equal(response.status, 200)
  assert.equal(body.success, true)
  assert.equal(body.data.status, 'ok')
})

test('registration and login return JWT users', async () => {
  const registered = await register('ambulance', randomUUID())
  assert.equal(registered.response.status, 201)
  assert.equal(registered.body.success, true)
  assert.ok(registered.body.data.token)

  const login = await request(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: registered.body.data.user.email,
      password: 'test-password-123',
    }),
  })
  assert.equal(login.response.status, 200)
  assert.ok(login.body.data.token)
})

test('invalid coordinates are rejected', async () => {
  const registered = await register('ambulance', randomUUID())
  const token = registered.body.data.token
  const result = await request(`${baseUrl}/api/emergencies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      emergencyType: 'Cardiac Emergency',
      severity: 3,
      latitude: 30,
      longitude: 72,
    }),
  })
  assert.equal(result.response.status, 400)
  assert.equal(result.body.success, false)
})

test('hospital list works with an empty live dataset', async () => {
  const result = await request(`${baseUrl}/api/hospitals`)
  assert.equal(result.response.status, 200)
  assert.equal(Array.isArray(result.body.data.hospitals), true)
})

test('invalid routing coordinates return validation error', async () => {
  const result = await request(
    `${baseUrl}/api/routes/estimate?originLatitude=1&originLongitude=1&destinationLatitude=19&destinationLongitude=72`,
  )
  assert.equal(result.response.status, 400)
  assert.equal(result.body.success, false)
})

test('role middleware blocks unauthorised ambulance creation', async () => {
  const result = await request(`${baseUrl}/api/ambulances`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vehicleNumber: 'MH-01-TEST' }),
  })
  assert.equal(result.response.status, 401)
  assert.equal(result.body.success, false)
})

test('family accounts can submit private cases and dispatch assigns the nearest located ambulance', async () => {
  const familyResult = await request(`${baseUrl}/api/auth/register-family`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Family',
      email: `family-${randomUUID()}@example.test`,
      password: 'test-password-123',
    }),
  })
  assert.equal(familyResult.response.status, 201)
  const familyToken = familyResult.body.data.token
  assert.equal(familyResult.body.data.user.role, 'family')

  const dispatcher = await register('dispatcher', randomUUID())
  const dispatcherToken = dispatcher.body.data.token
  const created = await request(`${baseUrl}/api/emergencies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${familyToken}`,
    },
    body: JSON.stringify({
      emergencyType: 'Road Accident',
      severity: 4,
      contactPhone: '+91 98765 43210',
      latitude: 19.076,
      longitude: 72.8777,
    }),
  })
  assert.equal(created.response.status, 201)
  const emergencyId = created.body.data.emergency.id

  const missingPhone = await request(`${baseUrl}/api/emergencies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${familyToken}`,
    },
    body: JSON.stringify({
      emergencyType: 'Road Accident',
      severity: 3,
      latitude: 19.076,
      longitude: 72.8777,
    }),
  })
  assert.equal(missingPhone.response.status, 400)

  const noAmbulance = await request(
    `${baseUrl}/api/emergencies/${emergencyId}/assign-nearest`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`,
      },
      body: JSON.stringify({}),
    },
  )
  assert.equal(noAmbulance.response.status, 409)

  const forbiddenAssignment = await request(
    `${baseUrl}/api/emergencies/${emergencyId}/assign-nearest`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${familyToken}`,
      },
      body: JSON.stringify({}),
    },
  )
  assert.equal(forbiddenAssignment.response.status, 403)

  const familyCases = await request(`${baseUrl}/api/emergencies`, {
    headers: { Authorization: `Bearer ${familyToken}` },
  })
  assert.equal(familyCases.body.data.emergencies.length, 1)
  assert.equal(familyCases.body.data.emergencies[0].id, emergencyId)
  assert.equal(familyCases.body.data.emergencies[0].contact_phone, '+91 98765 43210')

  const otherFamily = await request(`${baseUrl}/api/auth/register-family`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Other Family',
      email: `other-${randomUUID()}@example.test`,
      password: 'test-password-123',
    }),
  })
  const otherCases = await request(`${baseUrl}/api/emergencies`, {
    headers: { Authorization: `Bearer ${otherFamily.body.data.token}` },
  })
  assert.equal(otherCases.body.data.emergencies.length, 0)
  const privateCase = await request(`${baseUrl}/api/emergencies/${emergencyId}`, {
    headers: { Authorization: `Bearer ${otherFamily.body.data.token}` },
  })
  assert.equal(privateCase.response.status, 403)

  const nearest = await request(`${baseUrl}/api/ambulances`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${dispatcherToken}`,
    },
    body: JSON.stringify({ vehicleNumber: `MH-NEAR-${randomUUID().slice(0, 6)}` }),
  })
  const farther = await request(`${baseUrl}/api/ambulances`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${dispatcherToken}`,
    },
    body: JSON.stringify({ vehicleNumber: `MH-FAR-${randomUUID().slice(0, 6)}` }),
  })
  for (const [ambulanceId, latitude, longitude] of [
    [nearest.body.data.ambulance.id, 19.0759, 72.8778],
    [farther.body.data.ambulance.id, 19.2, 72.9],
  ]) {
    await request(`${baseUrl}/api/ambulances/${ambulanceId}/location`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`,
      },
      body: JSON.stringify({ latitude, longitude }),
    })
  }

  const assignment = await request(
    `${baseUrl}/api/emergencies/${emergencyId}/assign-nearest`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`,
      },
      body: JSON.stringify({}),
    },
  )
  assert.equal(assignment.response.status, 200)
  assert.equal(assignment.body.data.ambulance.id, nearest.body.data.ambulance.id)
  assert.ok(assignment.body.data.ambulance.distanceKm < 1)

  const refreshedCases = await request(`${baseUrl}/api/emergencies`, {
    headers: { Authorization: `Bearer ${familyToken}` },
  })
  assert.equal(refreshedCases.body.data.emergencies[0].status, 'Assigned')
  assert.equal(
    refreshedCases.body.data.emergencies[0].vehicle_number,
    nearest.body.data.ambulance.vehicleNumber,
  )

  const enRoute = await request(
    `${baseUrl}/api/emergencies/${emergencyId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`,
      },
      body: JSON.stringify({ status: 'En route' }),
    },
  )
  assert.equal(enRoute.response.status, 200)
  const vehiclesOnTrip = await request(`${baseUrl}/api/ambulances`, {
    headers: { Authorization: `Bearer ${dispatcherToken}` },
  })
  assert.equal(
    vehiclesOnTrip.body.data.ambulances.find(
      (vehicle) => vehicle.id === nearest.body.data.ambulance.id,
    ).status,
    'On Trip',
  )

  const arrived = await request(
    `${baseUrl}/api/emergencies/${emergencyId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`,
      },
      body: JSON.stringify({ status: 'Arrived' }),
    },
  )
  assert.equal(arrived.response.status, 200)
  const vehiclesAvailable = await request(`${baseUrl}/api/ambulances`, {
    headers: { Authorization: `Bearer ${dispatcherToken}` },
  })
  assert.equal(
    vehiclesAvailable.body.data.ambulances.find(
      (vehicle) => vehicle.id === nearest.body.data.ambulance.id,
    ).status,
    'Available',
  )

  const reassignment = await request(
    `${baseUrl}/api/emergencies/${emergencyId}/assign-nearest`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`,
      },
      body: JSON.stringify({}),
    },
  )
  assert.equal(reassignment.response.status, 409)
})

test.after(async () => {
  await new Promise((resolve) => httpServer.close(resolve))
  await databaseContext.close()
  await rm(tempDirectory, { recursive: true, force: true })
})
