import { readFileSync } from 'node:fs'
import { Pool } from 'pg'
import { PGlite } from '@electric-sql/pglite'
import { postgis } from '@electric-sql/pglite-postgis'

export const needs = [
  'General Emergency',
  'Road Accident',
  'Cardiac Emergency',
  'Respiratory Emergency',
  'Maternity Emergency',
  'Trauma',
]
// Fictional sites and capabilities for drills, never real hospital availability.
const sites = [
  ['parel', 'Parel Medical Centre', 19.003, 72.842, 8, 3, needs],
  [
    'sion',
    'Sion City Hospital',
    19.039,
    72.86,
    12,
    4,
    needs.filter((n) => !n.startsWith('Maternity')),
  ],
  [
    'mahim',
    'Mahim Community Hospital',
    19.037,
    72.84,
    6,
    2,
    [needs[0], needs[3], needs[4]],
  ],
  ['bandra', 'Bandra Central Hospital', 19.055, 72.833, 16, 5, needs],
  [
    'byculla',
    'Byculla Care Centre',
    18.977,
    72.834,
    9,
    2,
    [needs[0], needs[1], needs[2], needs[5]],
  ],
]
export async function database() {
  const { DATABASE_URL, DATABASE_CA, PGDATA_LOCAL } = process.env
  let db, transaction
  if (DATABASE_URL) {
    const url = new URL(DATABASE_URL)
    url.search = '' // SSL is configured here, never downgraded by URI options.
    db = new Pool({
      connectionString: url.href,
      max: 4,
      ssl: {
        rejectUnauthorized: true,
        ca: DATABASE_CA ? readFileSync(DATABASE_CA) : undefined,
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
    db = new PGlite(PGDATA_LOCAL || '.local-db', { extensions: { postgis } })
    transaction = (fn) => db.transaction(fn)
  }
  await db.query('CREATE EXTENSION IF NOT EXISTS postgis')
  await db.query(
    'CREATE TABLE IF NOT EXISTS gr_demo_sites(id text PRIMARY KEY, point geometry(Point,4326) NOT NULL, data jsonb NOT NULL)',
  )
  await db.query(
    'CREATE TABLE IF NOT EXISTS gr_demo_cases(id text PRIMARY KEY, created timestamptz DEFAULT now(), data jsonb NOT NULL)',
  )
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
  return {
    db,
    transaction,
    close: () => (DATABASE_URL ? db.end() : db.close()),
  }
}
export async function nearby(db, { lat, lng }) {
  const { rows } = await db.query(
    'SELECT data, ST_DistanceSphere(point,ST_SetSRID(ST_MakePoint($1,$2),4326))/1000 AS km FROM gr_demo_sites ORDER BY km',
    [lng, lat],
  )
  return rows.map(({ data, km }) => ({ ...data, km }))
}
