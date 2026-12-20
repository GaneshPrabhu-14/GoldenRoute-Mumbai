import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'
import { requireRole } from '../middleware/role.middleware.js'

export function createHospitalRequestsRouter({ db, transaction, env, io }) {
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
            emergencyId: z.string().uuid(),
            hospitalId: z.string().trim().min(1),
          })
          .parse(req.body)
        const id = randomUUID()
        await transaction(async (tx) => {
          const emergency = await tx.query(
            'SELECT id,status FROM emergency_requests WHERE id=$1',
            [body.emergencyId],
          )
          const hospital = await tx.query(
            'SELECT id FROM hospitals WHERE id=$1',
            [body.hospitalId],
          )
          if (!emergency.rows[0])
            throw Object.assign(new Error('Emergency not found'), { status: 404 })
          if (!hospital.rows[0])
            throw Object.assign(new Error('Hospital not found'), { status: 404 })
          await tx.query(
            `INSERT INTO hospital_requests(id,emergency_id,hospital_id,request_status)
             VALUES($1,$2,$3,'Pending')
             ON CONFLICT(emergency_id,hospital_id) DO UPDATE SET
               request_status='Pending',sent_at=now(),responded_at=NULL,
               decline_reason=NULL`,
            [id, body.emergencyId, body.hospitalId],
          )
          await tx.query(
            "UPDATE emergency_requests SET status='Pending' WHERE id=$1",
            [body.emergencyId],
          )
        })
        io?.to('dispatchers').emit('hospital:request_received', {
          emergencyId: body.emergencyId,
          hospitalId: body.hospitalId,
        })
        io?.to(`hospital:${body.hospitalId}`).emit('hospital:request_received', {
          emergencyId: body.emergencyId,
          hospitalId: body.hospitalId,
        })
        return success(
          res,
          { hospitalRequest: { id, ...body, requestStatus: 'Pending' } },
          'Hospital request sent',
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
    requireRole('hospital', 'dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const result =
          req.user.role === 'hospital'
            ? await db.query(
                `SELECT hr.*,e.emergency_type,e.severity,e.latitude,e.longitude
                 FROM hospital_requests hr
                 JOIN emergency_requests e ON e.id=hr.emergency_id
                 WHERE hr.hospital_id=$1 ORDER BY hr.sent_at DESC`,
                [req.user.hospitalId],
              )
            : await db.query(
                `SELECT hr.*,e.emergency_type,e.severity,e.latitude,e.longitude
                 FROM hospital_requests hr
                 JOIN emergency_requests e ON e.id=hr.emergency_id
                 ORDER BY hr.sent_at DESC`,
              )
        return success(res, { hospitalRequests: result.rows })
      } catch (error) {
        next(error)
      }
    },
  )

  router.post(
    '/:id/respond',
    authenticate,
    requireRole('hospital', 'admin'),
    async (req, res, next) => {
      try {
        const body = z
          .object({
            response: z.enum(['Accept', 'Decline']),
            declineReason: z.string().trim().max(500).optional(),
          })
          .parse(req.body)
        await transaction(async (tx) => {
          const request = await tx.query(
            'SELECT * FROM hospital_requests WHERE id=$1',
            [req.params.id],
          )
          if (!request.rows[0])
            throw Object.assign(new Error('Hospital request not found'), { status: 404 })
          if (
            req.user.role === 'hospital' &&
            req.user.hospitalId !== request.rows[0].hospital_id
          )
            throw Object.assign(
              new Error('You can only respond for your own hospital'),
              { status: 403 },
            )
          if (request.rows[0].request_status !== 'Pending')
            throw Object.assign(
              new Error('This hospital request has already been responded to'),
              { status: 409 },
            )

          const status = body.response === 'Accept' ? 'Accepted' : 'Declined'
          await tx.query(
            `UPDATE hospital_requests SET request_status=$1,
             responded_at=now(),decline_reason=$2 WHERE id=$3`,
            [
              status,
              body.response === 'Decline' ? body.declineReason || null : null,
              req.params.id,
            ],
          )
          await tx.query(
            `UPDATE emergency_requests SET status=$1,hospital_id=$2 WHERE id=$3`,
            [
              status === 'Accepted' ? 'Accepted' : 'Matching',
              status === 'Accepted' ? request.rows[0].hospital_id : null,
              request.rows[0].emergency_id,
            ],
          )
          if (status === 'Accepted')
            await tx.query(
              `UPDATE ambulance_trips SET hospital_id=$1,trip_status='Assigned'
               WHERE emergency_id=$2`,
              [request.rows[0].hospital_id, request.rows[0].emergency_id],
            )
        })
        const request = await db.query(
          `SELECT hr.*,e.ambulance_id,a.driver_id
           FROM hospital_requests hr
           JOIN emergency_requests e ON e.id=hr.emergency_id
           LEFT JOIN ambulances a ON a.id=e.ambulance_id
           WHERE hr.id=$1`,
          [req.params.id],
        )
        const row = request.rows[0]
        if (body.response === 'Accept') {
          io?.to('dispatchers').emit('hospital:accepted', {
            emergencyId: row.emergency_id,
            hospitalId: row.hospital_id,
          })
          io?.to(`hospital:${row.hospital_id}`).emit('hospital:accepted', {
            emergencyId: row.emergency_id,
            hospitalId: row.hospital_id,
          })
          if (row.driver_id)
            io?.to(`user:${row.driver_id}`).emit('hospital:accepted', {
              emergencyId: row.emergency_id,
              hospitalId: row.hospital_id,
            })
        } else {
          io?.to('dispatchers').emit('hospital:declined', {
            emergencyId: row.emergency_id,
            hospitalId: row.hospital_id,
            declineReason: body.declineReason || null,
          })
          io?.to(`hospital:${row.hospital_id}`).emit('hospital:declined', {
            emergencyId: row.emergency_id,
            hospitalId: row.hospital_id,
          })
          if (row.driver_id)
            io?.to(`user:${row.driver_id}`).emit('hospital:declined', {
              emergencyId: row.emergency_id,
              hospitalId: row.hospital_id,
              declineReason: body.declineReason || null,
            })
        }
        return success(
          res,
          { hospitalRequestId: req.params.id, response: body.response },
          `Hospital request ${body.response.toLowerCase()}ed`,
        )
      } catch (error) {
        next(error)
      }
    },
  )

  return router
}
