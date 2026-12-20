import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'
import { requireRole } from '../middleware/role.middleware.js'

function haversine(lat1, lng1, lat2, lng2) {
  const rad = (n) => (n * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function createHospitalsRouter({ db, transaction, env, io }) {
  const router = Router()
  const authenticate = createAuthMiddleware(env)
  const liveJoin =
    `LEFT JOIN hospital_live_status s ON s.hospital_id=h.id`

  router.get('/', async (req, res, next) => {
    try {
      const values = []
      const filters = []
      if (req.query.facilityType) {
        values.push(req.query.facilityType)
        filters.push(`h.facility_type=$${values.length}`)
      }
      if (req.query.ownership) {
        values.push(req.query.ownership)
        filters.push(`h.ownership=$${values.length}`)
      }
      if (req.query.ward) {
        values.push(req.query.ward)
        filters.push(`h.ward=$${values.length}`)
      }
      if (req.query.emergency === 'true')
        filters.push('s.emergency_available=true')
      const where = filters.length ? `WHERE ${filters.join(' AND ')}` : ''
      const result = await db.query(
        `SELECT h.*, s.available_beds,s.available_icu_beds,
                s.emergency_available,s.acceptance_status,s.last_updated
         FROM hospitals h ${liveJoin} ${where}
         ORDER BY h.facility_name LIMIT 500`,
        values,
      )
      return success(res, { hospitals: result.rows })
    } catch (error) {
      next(error)
    }
  })

  router.get('/nearby', async (req, res, next) => {
    try {
      const query = z
        .object({
          latitude: z.coerce.number().min(18.8).max(19.4),
          longitude: z.coerce.number().min(72.7).max(73.1),
          radiusKm: z.coerce.number().min(0.1).max(200).optional(),
        })
        .parse(req.query)
      const result = await db.query(
        `SELECT h.*, s.available_beds,s.available_icu_beds,
                s.emergency_available,s.acceptance_status,s.last_updated
         FROM hospitals h ${liveJoin}
         WHERE h.latitude IS NOT NULL AND h.longitude IS NOT NULL`,
      )
      const radius = query.radiusKm || 25
      const hospitals = result.rows
        .map((h) => ({
          ...h,
          distanceKm:
            haversine(query.latitude, query.longitude, h.latitude, h.longitude),
        }))
        .filter((h) => h.distanceKm <= radius)
        .sort((a, b) => a.distanceKm - b.distanceKm)
      return success(res, { hospitals })
    } catch (error) {
      next(error)
    }
  })

  router.get('/:id', async (req, res, next) => {
    try {
      const result = await db.query(
        `SELECT h.*, s.available_beds,s.available_icu_beds,
                s.emergency_available,s.acceptance_status,s.last_updated
         FROM hospitals h ${liveJoin} WHERE h.id=$1`,
        [req.params.id],
      )
      if (!result.rows[0])
        return res.status(404).json({ success: false, message: 'Hospital not found' })
      return success(res, { hospital: result.rows[0] })
    } catch (error) {
      next(error)
    }
  })

  router.patch(
    '/:id/status',
    authenticate,
    requireRole('hospital', 'admin'),
    async (req, res, next) => {
      try {
        const body = z
          .object({
            availableBeds: z.number().int().min(0).nullable(),
            availableIcuBeds: z.number().int().min(0).nullable(),
            emergencyAvailable: z.boolean(),
            acceptanceStatus: z.enum(['Available', 'Limited', 'Unavailable']).optional(),
          })
          .parse(req.body)

        if (
          body.availableIcuBeds !== null &&
          body.availableBeds !== null &&
          body.availableIcuBeds > body.availableBeds
        )
          return res.status(400).json({
            success: false,
            message: 'Available ICU beds cannot exceed available beds',
          })

        await transaction(async (tx) => {
          const hospital = await tx.query(
            'SELECT id,total_beds FROM hospitals WHERE id=$1',
            [req.params.id],
          )
          if (!hospital.rows[0])
            throw Object.assign(new Error('Hospital not found'), { status: 404 })

          if (
            req.user.role === 'hospital' &&
            req.user.hospitalId !== req.params.id
          )
            throw Object.assign(
              new Error('You can only update your own hospital status'),
              { status: 403 },
            )

          const totalBeds = hospital.rows[0].total_beds
          if (
            body.availableBeds !== null &&
            totalBeds !== null &&
            body.availableBeds > totalBeds
          )
            throw Object.assign(
              new Error('Available beds cannot exceed verified total beds'),
              { status: 400 },
            )

          await tx.query(
            `INSERT INTO hospital_live_status
             (id,hospital_id,available_beds,available_icu_beds,emergency_available,
              acceptance_status,last_updated,updated_by)
             VALUES($1,$2,$3,$4,$5,$6,now(),$7)
             ON CONFLICT(hospital_id) DO UPDATE SET
               available_beds=EXCLUDED.available_beds,
               available_icu_beds=EXCLUDED.available_icu_beds,
               emergency_available=EXCLUDED.emergency_available,
               acceptance_status=EXCLUDED.acceptance_status,
               last_updated=EXCLUDED.last_updated,
               updated_by=EXCLUDED.updated_by`,
            [
              randomUUID(),
              req.params.id,
              body.availableBeds,
              body.availableIcuBeds,
              body.emergencyAvailable,
              body.acceptanceStatus || 'Available',
              req.user.id,
            ],
          )
        })
        io?.to('dispatchers').emit('hospital:status_updated', {
          hospitalId: req.params.id,
        })
        return success(res, { hospitalId: req.params.id }, 'Hospital status updated')
      } catch (error) {
        next(error)
      }
    },
  )

  return router
}
