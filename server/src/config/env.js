import { randomBytes } from 'node:crypto'

export function loadEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development'
  const jwtSecret =
    process.env.JWT_SECRET ||
    (nodeEnv === 'production'
      ? ''
      : randomBytes(32).toString('hex'))

  if (nodeEnv === 'production' && !jwtSecret)
    throw new Error('JWT_SECRET is required when NODE_ENV=production')

  if (!process.env.JWT_SECRET && nodeEnv !== 'production')
    console.warn('JWT_SECRET is not set; using an in-memory development secret.')

  return {
    port: Number(process.env.PORT || 5050),
    nodeEnv,
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
    mlUrl: process.env.ML_SERVICE_URL || process.env.ML_URL || 'http://127.0.0.1:8050',
    osrmUrl: process.env.OSRM_BASE_URL || process.env.OSRM_URL || 'https://router.project-osrm.org',
    nominatimUrl:
      process.env.NOMINATIM_BASE_URL ||
      'https://nominatim.openstreetmap.org',
    weatherUrl:
      process.env.OPEN_METEO_BASE_URL ||
      process.env.WEATHER_API_URL ||
      'https://api.open-meteo.com/v1/forecast',
  }
}
