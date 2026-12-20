export { database } from './src/config/database.js'

export const needs = [
  'General Emergency',
  'Road Accident',
  'Cardiac Emergency',
  'Respiratory Emergency',
  'Maternity Emergency',
  'Trauma',
]

export async function nearby(db, { lat, lng }) {
  const { rows } = await db.query(
    'SELECT data, ST_DistanceSphere(point,ST_SetSRID(ST_MakePoint($1,$2),4326))/1000 AS km FROM gr_demo_sites ORDER BY km',
    [lng, lat],
  )
  return rows.map(({ data, km }) => ({ ...data, km }))
}
