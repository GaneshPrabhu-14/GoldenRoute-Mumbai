import { Router } from 'express'
import { z } from 'zod'
import { success } from '../utils/apiResponse.js'
import { estimateRoute } from '../services/routing.service.js'
import { geocodeAddress } from '../services/geocoding.service.js'
import { getWeather } from '../services/weather.service.js'

export function createExternalRouter({ env }) {
  const router = Router()

  router.get('/routes/estimate', async (req, res, next) => {
    try {
      const body = z
        .object({
          originLatitude: z.coerce.number().min(18.8).max(19.4),
          originLongitude: z.coerce.number().min(72.7).max(73.1),
          destinationLatitude: z.coerce.number().min(18.8).max(19.4),
          destinationLongitude: z.coerce.number().min(72.7).max(73.1),
        })
        .parse({
          originLatitude: req.query.originLatitude,
          originLongitude: req.query.originLongitude,
          destinationLatitude: req.query.destinationLatitude,
          destinationLongitude: req.query.destinationLongitude,
        })
      const route = await estimateRoute(
        env,
        { lat: body.originLatitude, lng: body.originLongitude },
        { lat: body.destinationLatitude, lng: body.destinationLongitude },
      )
      if (route.status === 'unavailable')
        return res.status(503).json({
          success: false,
          message: route.message,
          data: { status: 'unavailable' },
        })
      return success(res, route)
    } catch (error) {
      next(error)
    }
  })

  router.get('/geocoding/search', async (req, res, next) => {
    try {
      const query = z
        .object({ address: z.string().trim().min(3).max(300) })
        .parse(req.query)
      const results = await geocodeAddress(env, query.address)
      if (results === null)
        return res.status(503).json({
          success: false,
          message: 'Geocoding provider is unavailable',
          data: { status: 'unavailable' },
        })
      return success(res, { results })
    } catch (error) {
      next(error)
    }
  })

  router.get('/weather/current', async (req, res, next) => {
    try {
      const query = z
        .object({
          latitude: z.coerce.number().min(18.8).max(19.4),
          longitude: z.coerce.number().min(72.7).max(73.1),
        })
        .parse(req.query)
      const weather = await getWeather(env, query.latitude, query.longitude)
      if (weather.status === 'unavailable')
        return res.status(503).json({
          success: false,
          message: weather.message,
          data: { status: 'unavailable' },
        })
      return success(res, weather)
    } catch (error) {
      next(error)
    }
  })

  return router
}
