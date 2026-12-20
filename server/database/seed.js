import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { database } from '../src/config/database.js'

function parseCsv(text) {
  const rows = []
  let row = []
  let value = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"'
        i++
      } else {
        quoted = !quoted
      }
    } else if (char === ',' && !quoted) {
      row.push(value)
      value = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(value)
      if (row.some((item) => item !== '')) rows.push(row)
      row = []
      value = ''
    } else {
      value += char
    }
  }
  if (value !== '' || row.length) {
    row.push(value)
    if (row.some((item) => item !== '')) rows.push(row)
  }
  return rows
}

function clean(value) {
  const text = value?.trim()
  return text ? text : null
}

function numberOrNull(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

const here = path.dirname(fileURLToPath(import.meta.url))
const csvPath = path.resolve(here, '../../ml/datasets/processed/mumbai_hospitals.csv')
const rows = parseCsv(readFileSync(csvPath, 'utf8'))
const headers = rows.shift()
const { db, close } = await database()
let imported = 0
let skippedCoordinates = 0

for (const values of rows) {
  const record = Object.fromEntries(headers.map((header, index) => [header, values[index] || '']))
  const latitude = numberOrNull(record.latitude)
  const longitude = numberOrNull(record.longitude)
  if (
    latitude === null ||
    longitude === null ||
    latitude < 18.8 ||
    latitude > 19.4 ||
    longitude < 72.7 ||
    longitude > 73.1
  ) {
    skippedCoordinates++
  }
  const validCoordinates =
    latitude !== null &&
    longitude !== null &&
    latitude >= 18.8 &&
    latitude <= 19.4 &&
    longitude >= 72.7 &&
    longitude <= 73.1
  const safeLatitude = validCoordinates ? latitude : null
  const safeLongitude = validCoordinates ? longitude : null

  const type = clean(record.facility_type)
  const typeLower = (type || '').toLowerCase()
  const isNonEmergencyFacility =
    typeLower.includes('dispensary') || typeLower.includes('uphc')
  const beds = numberOrNull(record.beds)
  const totalBeds =
    isNonEmergencyFacility || !Number.isInteger(beds) || beds < 0 ? null : beds
  const id = clean(record.facility_id) || `GR-CSV-${imported + 1}`

  await db.query(
    `INSERT INTO hospitals
     (id,facility_name,facility_type,ownership,address,ward,latitude,longitude,location,total_beds,contact)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,
            CASE WHEN $7::double precision IS NULL OR $8::double precision IS NULL THEN NULL
                 ELSE ST_SetSRID(ST_MakePoint($8::double precision,$7::double precision),4326)::geography END,
            $9,$10)
     ON CONFLICT(id) DO UPDATE SET
       facility_name=EXCLUDED.facility_name,
       facility_type=EXCLUDED.facility_type,
       ownership=EXCLUDED.ownership,
       address=EXCLUDED.address,
       ward=EXCLUDED.ward,
       latitude=EXCLUDED.latitude,
       longitude=EXCLUDED.longitude,
       location=EXCLUDED.location,
       total_beds=EXCLUDED.total_beds,
       contact=EXCLUDED.contact`,
    [
      id,
      clean(record.facility_name) || 'Unnamed facility',
      type,
      clean(record.ownership),
      clean(record.address),
      clean(record.ward),
      safeLatitude,
      safeLongitude,
      totalBeds,
      clean(record.contact),
    ],
  )
  imported++
}

if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  if (process.env.ADMIN_PASSWORD.length < 8)
    throw new Error('ADMIN_PASSWORD must contain at least 8 characters')
  const adminId = randomUUID()
  await db.query(
    `INSERT INTO users(id,name,email,password_hash,role)
     VALUES($1,'Development Admin',$2,$3,'admin')
     ON CONFLICT(email) DO NOTHING`,
    [
      adminId,
      process.env.ADMIN_EMAIL.trim().toLowerCase(),
      await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
    ],
  )
  console.log('Development admin created or already exists.')
}

console.log(`Imported or updated ${imported} hospital dataset records.`)
console.log(`Skipped invalid coordinates for ${skippedCoordinates} records.`)
await close()
