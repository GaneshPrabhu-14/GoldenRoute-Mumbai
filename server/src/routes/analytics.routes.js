import { Router } from 'express'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'
import { requireRole } from '../middleware/role.middleware.js'

export function createAnalyticsRouter({ db, env }) {
  const router = Router()
  const authenticate = createAuthMiddleware(env)
  router.use(authenticate, requireRole('dispatcher', 'admin'))

  router.get('/overview', async (req, res, next) => {
    try {
      const [
        totals,
        completed,
        pending,
        cancelled,
      ] = await Promise.all([
        db.query('SELECT COUNT(*)::int AS total FROM emergency_requests'),
        db.query("SELECT COUNT(*)::int AS total FROM emergency_requests WHERE status='Arrived'"),
        db.query("SELECT COUNT(*)::int AS total FROM emergency_requests WHERE status NOT IN ('Arrived','Cancelled')"),
        db.query("SELECT COUNT(*)::int AS total FROM emergency_requests WHERE status='Cancelled'"),
      ])
      return success(res, {
        totalEmergencies: totals.rows[0].total,
        completedEmergencies: completed.rows[0].total,
        pendingEmergencies: pending.rows[0].total,
        cancelledEmergencies: cancelled.rows[0].total,
      })
    } catch (error) {
      next(error)
    }
  })

  router.get('/emergencies', async (req, res, next) => {
    try {
      const result = await db.query(
        `SELECT emergency_type,count(*)::int AS count
         FROM emergency_requests GROUP BY emergency_type ORDER BY count DESC`,
      )
      return success(res, { emergenciesByType: result.rows })
    } catch (error) {
      next(error)
    }
  })

  router.get('/hospital-performance', async (req, res, next) => {
    try {
      const result = await db.query(
        `SELECT h.id,h.facility_name,
                COUNT(hr.id)::int AS total_requests,
                COUNT(*) FILTER (WHERE hr.request_status='Accepted')::int AS accepted,
                COUNT(*) FILTER (WHERE hr.request_status='Declined')::int AS declined,
                AVG(EXTRACT(EPOCH FROM (hr.responded_at-hr.sent_at))/60)
                  FILTER (WHERE hr.responded_at IS NOT NULL) AS average_response_minutes
         FROM hospitals h
         LEFT JOIN hospital_requests hr ON hr.hospital_id=h.id
         GROUP BY h.id,h.facility_name
         ORDER BY total_requests DESC`,
      )
      return success(res, { hospitals: result.rows })
    } catch (error) {
      next(error)
    }
  })

  router.get('/ambulances', async (req, res, next) => {
    try {
      const result = await db.query(
        `SELECT a.id,a.vehicle_number,a.status,
                COUNT(e.id)::int AS emergency_count,
                COUNT(*) FILTER (WHERE e.status='Arrived')::int AS completed_count
         FROM ambulances a
         LEFT JOIN emergency_requests e ON e.ambulance_id=a.id
         GROUP BY a.id,a.vehicle_number,a.status
         ORDER BY emergency_count DESC`,
      )
      return success(res, { ambulances: result.rows })
    } catch (error) {
      next(error)
    }
  })

  return router
}
