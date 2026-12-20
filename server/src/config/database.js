import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Pool } from 'pg'
import { PGlite } from '@electric-sql/pglite'
import { postgis } from '@electric-sql/pglite-postgis'

async function createSchema(db) {
  const needs = [
    'General Emergency',
    'Road Accident',
    'Cardiac Emergency',
    'Respiratory Emergency',
    'Maternity Emergency',
    'Trauma',
  ]
  const statements = [
    'CREATE EXTENSION IF NOT EXISTS postgis',
    `CREATE TABLE IF NOT EXISTS users (
      id text PRIMARY KEY,
      name text NOT NULL,
      email text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      role text NOT NULL CHECK (role IN ('family','ambulance','hospital','dispatcher','admin')),
      hospital_id text,
      ambulance_id text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`,
    `ALTER TABLE users ADD CONSTRAINT users_role_check
     CHECK (role IN ('family','ambulance','hospital','dispatcher','admin'))`,
    `CREATE TABLE IF NOT EXISTS hospitals (
      id text PRIMARY KEY,
      facility_name text NOT NULL,
      facility_type text,
      ownership text,
      address text,
      ward text,
      latitude double precision,
      longitude double precision,
      location geography(Point,4326),
      total_beds integer,
      contact text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    `CREATE TABLE IF NOT EXISTS hospital_live_status (
      id text PRIMARY KEY,
      hospital_id text NOT NULL UNIQUE REFERENCES hospitals(id) ON DELETE CASCADE,
      available_beds integer CHECK (available_beds >= 0),
      available_icu_beds integer CHECK (available_icu_beds >= 0),
      emergency_available boolean,
      acceptance_status text,
      last_updated timestamptz,
      updated_by text REFERENCES users(id)
    )`,
    `CREATE TABLE IF NOT EXISTS ambulances (
      id text PRIMARY KEY,
      vehicle_number text NOT NULL UNIQUE,
      driver_id text REFERENCES users(id),
      status text NOT NULL DEFAULT 'Available',
      current_latitude double precision,
      current_longitude double precision,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    `CREATE TABLE IF NOT EXISTS ambulance_locations (
      id text PRIMARY KEY,
      ambulance_id text NOT NULL REFERENCES ambulances(id) ON DELETE CASCADE,
      latitude double precision NOT NULL,
      longitude double precision NOT NULL,
      recorded_at timestamptz NOT NULL DEFAULT now()
    )`,
    `CREATE TABLE IF NOT EXISTS emergency_requests (
      id text PRIMARY KEY,
      emergency_type text NOT NULL,
      severity integer NOT NULL CHECK (severity BETWEEN 1 AND 5),
      patient_age integer CHECK (patient_age BETWEEN 0 AND 120),
      patient_notes text,
      latitude double precision NOT NULL,
      longitude double precision NOT NULL,
      status text NOT NULL DEFAULT 'Matching',
      ambulance_id text REFERENCES ambulances(id),
      hospital_id text REFERENCES hospitals(id),
      reported_by text REFERENCES users(id),
      contact_phone text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    `ALTER TABLE emergency_requests
     ADD COLUMN IF NOT EXISTS reported_by text REFERENCES users(id)`,
    `ALTER TABLE emergency_requests ADD COLUMN IF NOT EXISTS contact_phone text`,
    `CREATE TABLE IF NOT EXISTS hospital_requests (
      id text PRIMARY KEY,
      emergency_id text NOT NULL REFERENCES emergency_requests(id) ON DELETE CASCADE,
      hospital_id text NOT NULL REFERENCES hospitals(id),
      request_status text NOT NULL DEFAULT 'Pending',
      sent_at timestamptz NOT NULL DEFAULT now(),
      responded_at timestamptz,
      decline_reason text,
      UNIQUE(emergency_id,hospital_id)
    )`,
    `CREATE TABLE IF NOT EXISTS ambulance_trips (
      id text PRIMARY KEY,
      emergency_id text NOT NULL REFERENCES emergency_requests(id) ON DELETE CASCADE,
      hospital_id text REFERENCES hospitals(id),
      distance_km double precision,
      estimated_eta_minutes integer,
      actual_duration_minutes integer,
      trip_status text NOT NULL DEFAULT 'Created',
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id text PRIMARY KEY,
      user_id text REFERENCES users(id) ON DELETE CASCADE,
      emergency_id text REFERENCES emergency_requests(id) ON DELETE CASCADE,
      message text NOT NULL,
      read_status boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    'CREATE TABLE IF NOT EXISTS gr_demo_sites(id text PRIMARY KEY, point geometry(Point,4326) NOT NULL, data jsonb NOT NULL)',
    'CREATE TABLE IF NOT EXISTS gr_demo_cases(id text PRIMARY KEY, created timestamptz DEFAULT now(), data jsonb NOT NULL)',
  ]
  for (const statement of statements) await db.query(statement)
  await db.query(
    'CREATE INDEX IF NOT EXISTS hospitals_location_idx ON hospitals USING GIST(location)',
  )
  await db.query(
    'CREATE INDEX IF NOT EXISTS emergency_created_idx ON emergency_requests(created_at)',
  )
  await db.query(
    'CREATE INDEX IF NOT EXISTS hospital_request_status_idx ON hospital_requests(request_status)',
  )

  const sites = [
    ['parel', 'Parel Medical Centre', 19.003, 72.842, 8, 3, needs],
    ['sion', 'Sion City Hospital', 19.039, 72.86, 12, 4, needs.filter((n) => !n.startsWith('Maternity'))],
    ['mahim', 'Mahim Community Hospital', 19.037, 72.84, 6, 2, [needs[0], needs[3], needs[4]]],
    ['bandra', 'Bandra Central Hospital', 19.055, 72.833, 16, 5, needs],
    ['byculla', 'Byculla Care Centre', 18.977, 72.834, 9, 2, [needs[0], needs[1], needs[2], needs[5]]],
  ]
  for (const [id, name, lat, lng, beds, icu, services] of sites) {
    const data = {
      id,
      name,
      lat,
      lng,
      beds,
      icu,
      services,
      open: true,
      updated: Date.now(),
    }
    await db.query(
      'INSERT INTO gr_demo_sites VALUES ($1,ST_SetSRID(ST_MakePoint($2,$3),4326),$4) ON CONFLICT DO NOTHING',
      [id, lng, lat, JSON.stringify(data)],
    )
  }
}

export async function database() {
  const { DATABASE_URL, DATABASE_CA, PGDATA_LOCAL } = process.env
  const localDataRoot =
    process.env.LOCALAPPDATA || join(homedir(), '.local', 'share')
  const localDatabasePath =
    PGDATA_LOCAL || join(localDataRoot, 'GoldenRoute', 'pglite')
  let db
  let transaction
  const caPlaceholder = /^(paste|<|your).*/i.test(DATABASE_CA || '')
  const caPath =
    DATABASE_CA && !caPlaceholder && existsSync(DATABASE_CA)
      ? DATABASE_CA
      : undefined

  if (DATABASE_URL && DATABASE_URL.trim()) {
    if (DATABASE_CA && caPlaceholder)
      throw new Error(
        'DATABASE_CA is a placeholder. Set an absolute CA certificate path or leave it empty.',
      )
    if (DATABASE_CA && caPlaceholder === false) {
      try {
        readFileSync(DATABASE_CA)
      } catch {
        throw new Error(`DATABASE_CA file was not found: ${DATABASE_CA}`)
      }
    }
    const url = new URL(DATABASE_URL)
    url.search = ''
    db = new Pool({
      connectionString: url.href,
      max: 4,
      ssl: {
        rejectUnauthorized: true,
        ca: caPath ? readFileSync(caPath) : undefined,
      },
    })
    transaction = async (fn) => {
      const client = await db.connect()
      try {
        await client.query('BEGIN')
        const result = await fn(client)
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    }
  } else {
    db = new PGlite(localDatabasePath, { extensions: { postgis } })
    transaction = (fn) => db.transaction(fn)
  }

  await createSchema(db)
  return {
    db,
    transaction,
    close: () => (DATABASE_URL ? db.end() : db.close()),
  }
}