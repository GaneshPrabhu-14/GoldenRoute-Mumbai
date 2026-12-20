import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'
import { requireRole } from '../middleware/role.middleware.js'
import { estimateRoute } from '../services/routing.service.js'
import { rankWithML } from '../services/ml.service.js'

function haversine(lat1, lng1, lat2, lng2) {
  const rad = (n) => (n * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function createMatchingRouter({ db, transaction, env, io }) {
  const router = Router()
  const authenticate = createAuthMiddleware(env)

  router.post(
    '/:id/match',
    authenticate,
    requireRole('ambulance', 'dispatcher', 'admin'),
    async (req, res, next) => {
      try {
        const emergencyResult = await db.query(
          'SELECT * FROM emergency_requests WHERE id=$1',
          [req.params.id],
        )
        if (!emergencyResult.rows[0])
          return res.status(404).json({ success: false, message: 'Emergency not found' })
        const emergency = emergencyResult.rows[0]

        const hospitalResult = await db.query(
          `SELECT h.*, s.available_beds,s.available_icu_beds,
                  s.emergency_available,s.acceptance_status,s.last_updated,
                  s.updated_by
           FROM hospitals h
           LEFT JOIN hospital_live_status s ON s.hospital_id=h.id
           WHERE h.latitude IS NOT NULL AND h.longitude IS NOT NULL`,
        )
        const declined = await db.query(
          `SELECT hospital_id FROM hospital_requests
           WHERE emergency_id=$1 AND request_status='Declined'`,
          [req.params.id],
        )
        const declinedIds = new Set(declined.rows.map((row) => row.hospital_id))

        const eligible = []
        for (const hospital of hospitalResult.rows) {
          const type = (hospital.facility_type || '').toLowerCase()
          if (type.includes('dispensary') || type.includes('uphc'))
            continue
          if (declinedIds.has(hospital.id))
            continue
          if (hospital.emergency_available !== true)
            continue
          if (hospital.available_beds == null)
            continue
          if (hospital.available_beds <= 0)
            continue

          const ageMs =
            hospital.last_updated
              ? Date.now() - new Date(hospital.last_updated).getTime()
              : null
          const stale = ageMs === null || ageMs > 30 * 60 * 1000
          if (stale)
            continue

          const distanceKm = haversine(
            emergency.latitude,
            emergency.longitude,
            hospital.latitude,
            hospital.longitude,
          )
          const route = await estimateRoute(
            env,
            { lat: emergency.latitude, lng: emergency.longitude },
            { lat: hospital.latitude, lng: hospital.longitude },
          )
          eligible.push({
            hospital,
            distanceKm,
            route,
            stale,
            rankingReason: 'Verified live emergency availability and positive bed count.',
          })
        }

        const candidates = eligible.map(({ hospital, distanceKm, route }) => ({
          hospital_id: hospital.id,
          facility_name: hospital.facility_name,
          facility_type: hospital.facility_type || 'Hospital',
          ownership: hospital.ownership || 'Unknown',
          latitude: hospital.latitude,
          longitude: hospital.longitude,
          available_beds: hospital.available_beds,
          available_icu_beds: hospital.available_icu_beds,
          emergency_available: true,
          availability_status: 'Verified live report',
          data_freshness: hospital.last_updated,
          route_distance_km:
            route.status === 'available' ? route.distanceKm : null,
          eta_minutes:
            route.status === 'available' ? route.etaMinutes : null,
          estimated_eta_minutes:
            route.status === 'available' ? route.etaMinutes : null,
        }))

        const ml = await rankWithML(env, {
          patient_latitude: emergency.latitude,
          patient_longitude: emergency.longitude,
          emergency_type: emergency.emergency_type,
          severity: emergency.severity,
          use_osrm: false,
          candidates,
        })

        const mlMap = new Map(
          ml.rankedCandidates.map((candidate) => [
            candidate.hospital_id,
            candidate.acceptance_probability,
          ]),
        )
        const choices = eligible
          .map((item) => {
            const probability = mlMap.get(item.hospital.id)
            return {
              hospitalId: item.hospital.id,
              hospitalName: item.hospital.facility_name,
              distanceKm:
                item.route.status === 'available'
                  ? item.route.distanceKm
                  : null,
              routeStatus: item.route.status,
              estimatedEtaMinutes:
                item.route.status === 'available'
                  ? item.route.etaMinutes
                  : null,
              routeGeometry:
                item.route.status === 'available'
                  ? item.route.routeGeometry
                  : null,
              liveAvailabilityStatus:
                item.hospital.available_beds > 0
                  ? 'Positive verified report'
                  : 'Unavailable',
              emergencyCapabilityStatus: 'Verified live emergency available',
              mlAcceptanceEstimate:
                ml.status === 'available' && probability != null
                  ? probability
                  : null,
              experimentalPrediction:
                ml.status === 'available' && probability != null,
              rankingReason:
                'Eligible: live emergency availability is true, beds are positive, and report is fresh.',
              lastUpdatedTime: item.hospital.last_updated,
              dataSource: 'PostgreSQL live status',
              stale: false,
            }
          })
          .sort((a, b) =>
            a.estimatedEtaMinutes == null
              ? 1
              : b.estimatedEtaMinutes == null
                ? -1
                : a.estimatedEtaMinutes - b.estimatedEtaMinutes,
          )

        if (!choices.length) {
          await db.query(
            "UPDATE emergency_requests SET status='Matching' WHERE id=$1",
            [req.params.id],
          )
          return success(
            res,
            {
              choices: [],
              noVerifiedMatch: true,
              routingStatus: 'not_applicable',
              mlStatus: ml.status,
              mlWarnings: ml.warnings,
              reason:
                'No hospital has verified, fresh emergency availability and positive live bed availability.',
            },
            'No verified suitable hospital found',
          )
        }

        await db.query(
          "UPDATE emergency_requests SET status='Matching' WHERE id=$1",
          [req.params.id],
        )
        io?.to('dispatchers').emit('emergency:status_updated', {
          emergencyId: req.params.id,
          status: 'Matching',
        })
        return success(res, {
          choices,
          noVerifiedMatch: false,
          mlStatus: ml.status,
          mlWarnings: ml.warnings,
        })
      } catch (error) {
        next(error)
      }
    },
  )

  return router
}
