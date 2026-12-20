import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'
import { requireRole } from '../middleware/role.middleware.js'

export function createAmbulancesRouter({ db, transaction, env, io }) {
  const router = Router()
  const authenticate = createAuthMiddleware(env)

  router.post(
    '/',
    authenticate,
    requireRole('ambulance', 'dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const body = z
          .object({
            vehicleNumber: z.string().trim().min(2).max(30),
            driverId: z.string().trim().optional(),
          })
          .parse(req.body)
        const id = randomUUID()
        const driverId =
          req.user.role === 'ambulance' ? req.user.id : body.driverId || null
        await db.query(
          `INSERT INTO ambulances(id,vehicle_number,driver_id,status)
           VALUES($1,$2,$3,'Available')`,
          [id, body.vehicleNumber, driverId],
        )
        if (req.user.role === 'ambulance')
          await db.query(
            'UPDATE users SET ambulance_id=$1 WHERE id=$2',
            [id, req.user.id],
          )
        return success(
          res,
          { ambulance: { id, vehicleNumber: body.vehicleNumber, status: 'Available' } },
          'Ambulance created',
          201,
        )
      } catch (error) {
        if (error?.code === '23505')
          return res
            .status(409)
            .json({ success: false, message: 'Vehicle number already exists' })
        next(error)
      }
    },
  )

  router.get(
    '/',
    authenticate,
    requireRole('ambulance', 'dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const result =
          req.user.role === 'ambulance'
            ? await db.query(
                `SELECT a.*,
                        (SELECT MAX(l.recorded_at) FROM ambulance_locations l
                         WHERE l.ambulance_id=a.id) AS location_updated_at
                 FROM ambulances a WHERE a.driver_id=$1`,
                [req.user.id],
              )
            : await db.query(
                `SELECT a.*,
                        (SELECT MAX(l.recorded_at) FROM ambulance_locations l
                         WHERE l.ambulance_id=a.id) AS location_updated_at
                 FROM ambulances a ORDER BY a.created_at DESC`,
              )
        return success(res, { ambulances: result.rows })
      } catch (error) {
        next(error)
      }
    },
  )

  router.get('/:id', authenticate, async (req, res, next) => {
    try {
      const result = await db.query(
        'SELECT * FROM ambulances WHERE id=$1',
        [req.params.id],
      )
      if (!result.rows[0])
        return res.status(404).json({ success: false, message: 'Ambulance not found' })
      if (
        req.user.role === 'ambulance' &&
        result.rows[0].driver_id !== req.user.id
      )
        return res.status(403).json({
          success: false,
          message: 'You can only view your assigned vehicle',
        })
      return success(res, { ambulance: result.rows[0] })
    } catch (error) {
      next(error)
    }
  })

  router.patch('/:id/location', authenticate, requireRole('ambulance', 'dispatcher', 'admin'), async (req, res, next) => {
    try {
      const body = z
        .object({
          latitude: z.number().min(18.8).max(19.4),
          longitude: z.number().min(72.7).max(73.1),
        })
        .parse(req.body)
      await transaction(async (tx) => {
        const result = await tx.query(
          'SELECT id,driver_id FROM ambulances WHERE id=$1',
          [req.params.id],
        )
        if (!result.rows[0])
          throw Object.assign(new Error('Ambulance not found'), { status: 404 })
        if (
          req.user.role === 'ambulance' &&
          result.rows[0].driver_id !== req.user.id
        )
          throw Object.assign(
            new Error('You can only update your assigned vehicle'),
            { status: 403 },
          )
        await tx.query(
          `UPDATE ambulances SET current_latitude=$1,current_longitude=$2
           WHERE id=$3`,
          [body.latitude, body.longitude, req.params.id],
        )
        await tx.query(
          `INSERT INTO ambulance_locations(id,ambulance_id,latitude,longitude)
           VALUES($1,$2,$3,$4)`,
          [randomUUID(), req.params.id, body.latitude, body.longitude],
        )
      })
      const owner = await db.query(
        'SELECT driver_id FROM ambulances WHERE id=$1',
        [req.params.id],
      )
      io?.to('dispatchers').emit('ambulance:location_updated', {
        ambulanceId: req.params.id,
        latitude: body.latitude,
        longitude: body.longitude,
      })
      io?.to(`ambulance:${req.params.id}`).emit('ambulance:location_updated', {
        ambulanceId: req.params.id,
        latitude: body.latitude,
        longitude: body.longitude,
      })
      if (owner.rows[0]?.driver_id)
        io?.to(`user:${owner.rows[0].driver_id}`).emit('ambulance:location_updated', {
          ambulanceId: req.params.id,
          latitude: body.latitude,
          longitude: body.longitude,
        })
      return success(res, { ambulanceId: req.params.id, ...body }, 'Location updated')
    } catch (error) {
      next(error)
    }
  })

  router.patch('/:id/status', authenticate, requireRole('ambulance', 'dispatcher', 'admin'), async (req, res, next) => {
    try {
      const body = z
        .object({ status: z.enum(['Available', 'On Trip', 'Off Duty']) })
        .parse(req.body)
      const existing = await db.query(
        'SELECT id,driver_id FROM ambulances WHERE id=$1',
        [req.params.id],
      )
      if (!existing.rows[0])
        return res.status(404).json({ success: false, message: 'Ambulance not found' })
      if (
        req.user.role === 'ambulance' &&
        existing.rows[0].driver_id !== req.user.id
      )
        return res.status(403).json({
          success: false,
          message: 'You can only update your assigned vehicle',
        })
      await db.query(
        'UPDATE ambulances SET status=$1 WHERE id=$2',
        [body.status, req.params.id],
      )
      return success(res, { ambulanceId: req.params.id, status: body.status }, 'Status updated')
    } catch (error) {
      next(error)
    }
  })

  return router
}
