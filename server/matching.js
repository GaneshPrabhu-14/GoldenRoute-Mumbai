import { nearby } from './db.js'
const osrm = () => process.env.OSRM_URL || 'https://router.project-osrm.org'
const coords = (p) => p.lng + ',' + p.lat
async function request(url, body) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      ...(body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
    if (res.ok) return await res.json()
  } catch {
    /* The UI explicitly reports missing services. */
  }
}
export function eligible(c, h) {
  return (
    h.open &&
    h.services.includes(c.need) &&
    h.beds > 0 &&
    (c.icu ? h.icu > 0 : h.beds > h.icu) &&
    !c.declined.includes(h.id)
  )
}
export async function match(db, c) {
  const sites = (await nearby(db, c)).filter((h) => eligible(c, h))
  if (!sites.length) return { choices: [], rain: null, model: false }
  const [matrix, weather] = await Promise.all([
    request(
      osrm() +
        '/table/v1/driving/' +
        [c, ...sites].map(coords).join(';') +
        '?sources=0&annotations=distance,duration',
    ),
    request(
      (process.env.WEATHER_API_URL ||
        'https://api.open-meteo.com/v1/forecast') +
        '?latitude=' +
        c.lat +
        '&longitude=' +
        c.lng +
        '&current=rain,temperature_2m',
    ),
  ])
  const rain = weather?.current?.rain ?? null
  const now = new Date(Date.now() + 330 * 60000)
  const candidates = sites.map((h, i) => {
    const seconds = matrix?.durations?.[0]?.[i + 1],
      meters = matrix?.distances?.[0]?.[i + 1]
    h.road = Number.isFinite(seconds) && Number.isFinite(meters)
    h.eta = h.road ? Math.ceil(seconds / 60) : null
    if (h.road) h.km = meters / 1000
    return {
      hospital_id: h.id,
      facility_name: h.name,
      facility_type:
        c.need === 'Maternity Emergency' ? 'Maternity Hospital' : 'Hospital',
      ownership: 'Public',
      latitude: h.lat,
      longitude: h.lng,
      available_beds: h.beds,
      available_icu_beds: h.icu,
      emergency_available: h.open,
      availability_status: 'Synthetic',
      data_freshness: new Date(h.updated).toISOString(),
      route_distance_km: h.road ? h.km : null,
      eta_minutes: h.eta,
      estimated_eta_minutes: h.eta,
      time_of_day: now.getUTCHours(),
      day_of_week: now.toLocaleString('en', {
        weekday: 'long',
        timeZone: 'UTC',
      }),
      rainfall_mm: rain,
      temperature_c: weather?.current?.temperature_2m ?? null,
      weather_condition: rain === null ? null : rain > 0 ? 'Rain' : 'Clear',
    }
  })
  const response = await request(
    (process.env.ML_URL || 'http://127.0.0.1:8050') + '/rank-hospitals',
    {
      patient_latitude: c.lat,
      patient_longitude: c.lng,
      emergency_type: c.need,
      severity: c.severity,
      use_osrm: false,
      candidates,
    },
  )
  const ranked = response?.ranked_candidates
  const model =
    !!ranked?.length &&
    ranked.every((r) => !r.warnings.some((w) => w.includes('ML acceptance')))
  const choices = ranked
    ? ranked
        .filter((r) => r.eligibility_status === 'Eligible')
        .map((r) => sites.find((h) => h.id === r.hospital_id))
    : sites
  choices.sort(
    (a, b) =>
      Number(b.road) - Number(a.road) ||
      (!a.road ? a.km - b.km : !model ? a.eta - b.eta : 0),
  )
  return { choices, rain, model: model && choices.some((h) => h.road) }
}
export async function route(c, h) {
  const result = await request(
    osrm() +
      '/route/v1/driving/' +
      coords(c) +
      ';' +
      coords(h) +
      '?overview=simplified&geometries=geojson',
  )
  const candidate = result?.routes?.[0]
  const coordsList = candidate?.geometry?.coordinates
  const valid =
    Number.isFinite(candidate?.duration) &&
    candidate.duration >= 0 &&
    Number.isFinite(candidate.distance) &&
    candidate.distance >= 0 &&
    Array.isArray(coordsList) &&
    coordsList.length >= 2 &&
    coordsList.every(
      (point) =>
        Array.isArray(point) &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1]) &&
        Math.abs(point[0]) <= 180 &&
        Math.abs(point[1]) <= 90,
    )
  const r = valid ? candidate : null
  return {
    line: r?.geometry?.coordinates.map(([lng, lat]) => [lat, lng]) || [],
    eta: r ? Math.ceil(r.duration / 60) : null,
    km: r ? r.distance / 1000 : null,
    asOf: Date.now(),
  }
}
