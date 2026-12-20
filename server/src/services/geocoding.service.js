import axios from 'axios'

const cache = new Map()

export async function geocodeAddress(env, address) {
  const key = address.trim().toLowerCase()
  if (cache.has(key)) return cache.get(key)
  try {
    const response = await axios.get(`${env.nominatimUrl}/search`, {
      params: { q: address, format: 'json', limit: 5 },
      headers: { 'User-Agent': 'GoldenRoute-Mumbai-Development/1.0' },
      timeout: 8000,
    })
    const value = (response.data || []).map((item) => ({
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
    }))
    cache.set(key, value)
    return value
  } catch (error) {
    return null
  }
}
