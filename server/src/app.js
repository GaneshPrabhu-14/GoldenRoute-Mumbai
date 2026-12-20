import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import { rateLimit } from 'express-rate-limit'
import { createAuthRouter } from './routes/auth.routes.js'
import { createHospitalsRouter } from './routes/hospitals.routes.js'
import { createAmbulancesRouter } from './routes/ambulances.routes.js'
import { createEmergenciesRouter } from './routes/emergencies.routes.js'
import { createMatchingRouter } from './routes/matching.routes.js'
import { createHospitalRequestsRouter } from './routes/hospitalRequests.routes.js'
import { createExternalRouter } from './routes/external.routes.js'
import { createAnalyticsRouter } from './routes/analytics.routes.js'
import { createNotificationsRouter } from './routes/notifications.routes.js'
import { errorMiddleware } from './middleware/error.middleware.js'
import { mlHealth } from './services/ml.service.js'

export function createApp(context) {
  const app = express()
  mountCompleteBackend(app, context)
  return app
}

export function mountCompleteBackend(app, context) {
  const { env } = context
  app.use(helmet())
  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '12kb' }))
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'))
  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  )

  app.get('/api/health', async (req, res) => {
    res.json({
      success: true,
      message: 'GoldenRoute API is available',
      data: {
        status: 'ok',
        ml: await mlHealth(env),
      },
    })
  })

  app.use('/api/auth', createAuthRouter(context))
  app.use('/api/hospitals', createHospitalsRouter(context))
  app.use('/api/ambulances', createAmbulancesRouter(context))
  app.use('/api/emergencies', createEmergenciesRouter(context))
  app.use('/api/emergencies', createMatchingRouter(context))
  app.use('/api/hospital-requests', createHospitalRequestsRouter(context))
  app.use('/api', createExternalRouter(context))
  app.use('/api/analytics', createAnalyticsRouter(context))
  app.use('/api/notifications', createNotificationsRouter(context))

  app.use(errorMiddleware)
}
