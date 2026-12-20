import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'
import { requireRole } from '../middleware/role.middleware.js'

export function createEmergenciesRouter({ db, transaction, env, io }) {
  const router = Router()
  const authenticate = createAuthMiddleware(env)
  const coordinate = z.object({
    latitude: z.number().min(18.8).max(19.4),
    longitude: z.number().min(72.7).max(73.1),
  })

  router.post(
    '/',
    authenticate,
    requireRole('family', 'ambulance', 'dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const body = z
          .object({
            emergencyType: z.string().trim().min(2).max(100),
            severity: z.number().int().min(1).max(5),
            patientAge: z.number().int().min(0).max(120).nullable().optional(),
            patientNotes: z.string().trim().max(1000).nullable().optional(),
            contactPhone: z
              .string()
              .trim()
              .min(7)
              .max(20)
              .regex(/^[+0-9 ()-]+$/)
              .optional(),
            ambulanceId: z.string().trim().min(1).optional(),
            latitude: z.number().min(18.8).max(19.4),
            longitude: z.number().min(72.7).max(73.1),
          })
          .parse(req.body)
        coordinate.parse({ latitude: body.latitude, longitude: body.longitude })
        if (req.user.role === 'family' && !body.contactPhone)
          return res.status(400).json({
            success: false,
            message: 'A contact phone number is required for a family request',
          })

        let ambulanceId =
          req.user.role === 'family'
            ? null
            : body.ambulanceId || req.user.ambulanceId || null
        if (req.user.role === 'ambulance') {
          const assigned = await db.query(
            'SELECT id FROM ambulances WHERE id=$1 AND driver_id=$2',
            [ambulanceId, req.user.id],
          )
          if (!ambulanceId || !assigned.rows[0])
            return res.status(403).json({
              success: false,
              message: 'Ambulance staff must use their assigned vehicle',
            })
        }

        const id = randomUUID()
        await transaction(async (tx) => {
          if (ambulanceId) {
            const ambulance = await tx.query(
              'SELECT id FROM ambulances WHERE id=$1',
              [ambulanceId],
            )
            if (!ambulance.rows[0])
              throw Object.assign(new Error('Ambulance not found'), { status: 404 })
          }
          await tx.query(
            `INSERT INTO emergency_requests
             (id,emergency_type,severity,patient_age,patient_notes,latitude,longitude,status,ambulance_id,reported_by,contact_phone)
             VALUES($1,$2,$3,$4,$5,$6,$7,'Matching',$8,$9,$10)`,
            [
              id,
              body.emergencyType,
              body.severity,
              body.patientAge ?? null,
              body.patientNotes ?? null,
              body.latitude,
              body.longitude,
              ambulanceId,
              req.user.role === 'family' ? req.user.id : null,
              body.contactPhone || null,
            ],
          )
          await tx.query(
            `INSERT INTO ambulance_trips(id,emergency_id,trip_status)
             VALUES($1,$2,'Created')`,
            [randomUUID(), id],
          )
        })
        io?.to('dispatchers').emit('emergency:created', {
          emergencyId: id,
          status: 'Matching',
        })
        io?.to(`user:${req.user.id}`).emit('emergency:created', {
          emergencyId: id,
          status: 'Matching',
        })
        return success(
          res,
          { emergency: { id, status: 'Matching', ...body } },
          'Emergency created successfully',
          201,
        )
      } catch (error) {
        next(error)
      }
    },
  )

  router.get(
    '/',
    authenticate,
    requireRole('family', 'ambulance', 'dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const result =
          req.user.role === 'family'
            ? await db.query(
                `SELECT e.*,a.vehicle_number,h.facility_name AS hospital_name
                 FROM emergency_requests e
                 LEFT JOIN ambulances a ON a.id=e.ambulance_id
                 LEFT JOIN hospitals h ON h.id=e.hospital_id
                 WHERE e.reported_by=$1 ORDER BY e.created_at DESC`,
                [req.user.id],
              )
            : req.user.role === 'ambulance'
              ? await db.query(
                `SELECT e.* FROM emergency_requests e
                 JOIN ambulances a ON a.id=e.ambulance_id
                 WHERE a.driver_id=$1 ORDER BY e.created_at DESC`,
                [req.user.id],
              )
              : await db.query(
                  'SELECT * FROM emergency_requests ORDER BY created_at DESC',
                )
        return success(res, { emergencies: result.rows })
      } catch (error) {
        next(error)
      }
    },
  )

  router.get('/:id', authenticate, async (req, res, next) => {
    try {
      const result = await db.query(
        'SELECT * FROM emergency_requests WHERE id=$1',
        [req.params.id],
      )
      if (!result.rows[0])
        return res.status(404).json({ success: false, message: 'Emergency not found' })

      if (req.user.role === 'family' && result.rows[0].reported_by !== req.user.id)
        return res.status(403).json({
          success: false,
          message: 'You can only view emergencies you registered',
        })

      if (
        req.user.role === 'ambulance'
      ) {
        const ambulance = await db.query(
          'SELECT id FROM ambulances WHERE id=$1 AND driver_id=$2',
          [result.rows[0].ambulance_id, req.user.id],
        )
        if (!ambulance.rows[0])
          return res.status(403).json({
            success: false,
            message: 'You cannot view this emergency',
          })
      } else if (
        req.user.role === 'hospital' &&
        req.user.hospitalId !== result.rows[0].hospital_id
      ) {
        return res.status(403).json({
          success: false,
          message: 'Hospital staff cannot view an unrelated emergency',
        })
      }
      return success(res, { emergency: result.rows[0] })
    } catch (error) {
      next(error)
    }
  })

  router.post(
    '/:id/assign-nearest',
    authenticate,
    requireRole('dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const assignment = await transaction(async (tx) => {
          const emergency = await tx.query(
            'SELECT id,latitude,longitude,ambulance_id FROM emergency_requests WHERE id=$1 FOR UPDATE',
            [req.params.id],
          )
          if (!emergency.rows[0])
            throw Object.assign(new Error('Emergency not found'), { status: 404 })
          if (emergency.rows[0].ambulance_id)
            throw Object.assign(
              new Error('An ambulance is already assigned to this emergency'),
              { status: 409 },
            )

          const candidates = await tx.query(
            `SELECT a.id,a.vehicle_number,a.driver_id,a.current_latitude,a.current_longitude
             FROM ambulances a
             WHERE a.status='Available'
               AND a.current_latitude IS NOT NULL
               AND a.current_longitude IS NOT NULL
               AND EXISTS (
                 SELECT 1 FROM ambulance_locations l
                 WHERE l.ambulance_id=a.id
                   AND l.recorded_at > now() - interval '30 minutes'
               )
             FOR UPDATE`,
          )
          const rad = (value) => (value * Math.PI) / 180
          const origin = emergency.rows[0]
          const nearest = candidates.rows
            .map((ambulance) => {
              const dLat = rad(ambulance.current_latitude - origin.latitude)
              const dLng = rad(ambulance.current_longitude - origin.longitude)
              const a =
                Math.sin(dLat / 2) ** 2 +
                Math.cos(rad(origin.latitude)) *
                  Math.cos(rad(ambulance.current_latitude)) *
                  Math.sin(dLng / 2) ** 2
              return {
                ...ambulance,
                distanceKm: 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)),
              }
            })
            .sort((left, right) => left.distanceKm - right.distanceKm)[0]
          if (!nearest)
            throw Object.assign(
              new Error('No available ambulance has a recent reported location'),
              { status: 409 },
            )

          await tx.query(
            "UPDATE ambulances SET status='Assigned' WHERE id=$1",
            [nearest.id],
          )
          await tx.query(
            "UPDATE emergency_requests SET ambulance_id=$1,status='Assigned' WHERE id=$2",
            [nearest.id, req.params.id],
          )
          return { ...nearest, distanceKm: Number(nearest.distanceKm.toFixed(2)) }
        })

        io?.to('dispatchers').emit('emergency:status_updated', {
          emergencyId: req.params.id,
          status: 'Assigned',
          ambulanceId: assignment.id,
        })
        if (assignment.driver_id)
          io?.to(`user:${assignment.driver_id}`).emit('emergency:created', {
            emergencyId: req.params.id,
            status: 'Assigned',
          })
        return success(
          res,
          {
            emergencyId: req.params.id,
            ambulance: {
              id: assignment.id,
              vehicleNumber: assignment.vehicle_number,
              distanceKm: assignment.distanceKm,
            },
          },
          'Nearest available ambulance assigned',
        )
      } catch (error) {
        next(error)
      }
    },
  )

  router.patch(
    '/:id/status',
    authenticate,
    requireRole('ambulance', 'dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const body = z
          .object({
            status: z.enum([
              'Matching',
              'Pending',
              'Accepted',
              'En route',
              'Arrived',
              'Cancelled',
            ]),
          })
          .parse(req.body)
        const result = await db.query(
          'SELECT id,status,ambulance_id FROM emergency_requests WHERE id=$1',
          [req.params.id],
        )
        if (!result.rows[0])
          return res.status(404).json({ success: false, message: 'Emergency not found' })
        await transaction(async (tx) => {
          await tx.query(
            'UPDATE emergency_requests SET status=$1 WHERE id=$2',
            [body.status, req.params.id],
          )
          if (result.rows[0].ambulance_id) {
            const ambulanceStatus =
              body.status === 'En route'
                ? 'On Trip'
                : ['Arrived', 'Cancelled'].includes(body.status)
                  ? 'Available'
                  : null
            if (ambulanceStatus)
              await tx.query(
                'UPDATE ambulances SET status=$1 WHERE id=$2',
                [ambulanceStatus, result.rows[0].ambulance_id],
              )
          }
        })
        io?.to('dispatchers').emit('emergency:status_updated', {
          emergencyId: req.params.id,
          status: body.status,
        })
        const assigned = result.rows[0].ambulance_id
          ? await db.query(
              'SELECT driver_id FROM ambulances WHERE id=$1',
              [result.rows[0].ambulance_id],
            )
          : null
        if (assigned?.rows[0]?.driver_id)
          io?.to(`user:${assigned.rows[0].driver_id}`).emit('emergency:status_updated', {
            emergencyId: req.params.id,
            status: body.status,
          })
        return success(
          res,
          { emergencyId: req.params.id, status: body.status },
          'Emergency status updated',
        )
      } catch (error) {
        next(error)
      }
    },
  )

  return router
}
