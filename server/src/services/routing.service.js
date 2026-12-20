import axios from 'axios'

export async function estimateRoute(env, origin, destination) {
  const url =
    `${env.osrmUrl}/route/v1/driving/` +
    `${origin.lng},${origin.lat};${destination.lng},${destination.lat}` +
    '?overview=full&geometries=geojson'
  try {
    const response = await axios.get(url, { timeout: 8000 })
    const route = response.data?.routes?.[0]
    if (!route)
      return { status: 'unavailable', message: 'Road route was not found.' }
    return {
      status: 'available',
      distanceKm: route.distance / 1000,
      etaMinutes: Math.ceil(route.duration / 60),
      routeGeometry: route.geometry,
      routeCoordinates: route.geometry?.coordinates || [],
    }
  } catch (error) {
    return {
      status: 'unavailable',
      message:
        error.code === 'ECONNABORTED'
          ? 'Routing provider timed out.'
          : 'Routing provider is unavailable.',
    }
  }
}
