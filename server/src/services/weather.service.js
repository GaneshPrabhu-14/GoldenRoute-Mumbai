import axios from 'axios'

const cache = new Map()
const CACHE_MS = 10 * 60 * 1000

export async function getWeather(env, lat, lng) {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`
  const cached = cache.get(key)
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value

  try {
    const response = await axios.get(env.weatherUrl, {
      params: {
        latitude: lat,
        longitude: lng,
        current: 'temperature_2m,rain,precipitation,wind_speed_10m',
      },
      timeout: 8000,
    })
    const value = {
      status: 'available',
      temperature: response.data?.current?.temperature_2m ?? null,
      rainfall: response.data?.current?.rain ?? null,
      precipitation: response.data?.current?.precipitation ?? null,
      windSpeed: response.data?.current?.wind_speed_10m ?? null,
      weatherCondition:
        response.data?.current?.rain > 0 ? 'Rain' : 'Clear',
    }
    cache.set(key, { at: Date.now(), value })
    return value
  } catch (error) {
    return {
      status: 'unavailable',
      message:
        error.code === 'ECONNABORTED'
          ? 'Weather provider timed out.'
          : 'Weather provider is unavailable.',
    }
  }
}
