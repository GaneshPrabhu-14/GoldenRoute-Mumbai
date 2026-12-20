import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'

export function createNotificationsRouter({ db, env, io }) {
  const router = Router()
  const authenticate = createAuthMiddleware(env)

  router.get('/', authenticate, async (req, res, next) => {
    try {
      const result = await db.query(
        'SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100',
        [req.user.id],
      )
      return success(res, { notifications: result.rows })
    } catch (error) {
      next(error)
    }
  })

  router.patch('/:id/read', authenticate, async (req, res, next) => {
    try {
      const result = await db.query(
        'UPDATE notifications SET read_status=true WHERE id=$1 AND user_id=$2 RETURNING *',
        [req.params.id, req.user.id],
      )
      if (!result.rows[0])
        return res.status(404).json({ success: false, message: 'Notification not found' })
      return success(res, { notification: result.rows[0] }, 'Notification marked read')
    } catch (error) {
      next(error)
    }
  })

  router.post('/', authenticate, async (req, res, next) => {
    try {
      const body = z
        .object({
          userId: z.string().min(1),
          emergencyId: z.string().optional(),
          message: z.string().trim().min(1).max(1000),
        })
        .parse(req.body)
      if (!['admin', 'dispatcher'].includes(req.user.role))
        return res.status(403).json({
          success: false,
          message: 'Only dispatcher or admin users can create notifications',
        })
      const id = randomUUID()
      await db.query(
        `INSERT INTO notifications(id,user_id,emergency_id,message)
         VALUES($1,$2,$3,$4)`,
        [id, body.userId, body.emergencyId || null, body.message],
      )
      io?.to(`user:${body.userId}`).emit('notification:new', {
        id,
        emergencyId: body.emergencyId || null,
        message: body.message,
      })
      return success(res, { notification: { id, ...body } }, 'Notification created', 201)
    } catch (error) {
      next(error)
    }
  })

  return router
}
