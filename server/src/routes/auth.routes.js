import { Router } from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { success } from '../utils/apiResponse.js'
import { createAuthMiddleware } from '../middleware/auth.middleware.js'

export function createAuthRouter({ db, env }) {
  const router = Router()
  const authenticate = createAuthMiddleware(env)
  const familyRegistrationLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  })

  async function register(req, res, next, forcedRole) {
    try {
      const body = z
        .object({
          name: z.string().trim().min(2).max(100),
          email: z.string().trim().email().toLowerCase(),
          password: z.string().min(8).max(72),
          role: z.enum(['ambulance', 'hospital', 'dispatcher', 'admin']).optional(),
          hospitalId: z.string().trim().min(1).optional(),
          ambulanceId: z.string().trim().min(1).optional(),
        })
        .parse(req.body)

      const role =
        forcedRole ||
        (body.role && env.nodeEnv === 'development' ? body.role : 'ambulance')
      const id = randomUUID()
      const passwordHash = await bcrypt.hash(body.password, 12)
      await db.query(
        `INSERT INTO users(id,name,email,password_hash,role,hospital_id,ambulance_id)
         VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [
          id,
          body.name,
          body.email,
          passwordHash,
          role,
          body.hospitalId || null,
          body.ambulanceId || null,
        ],
      )
      const token = jwt.sign({ id, role, name: body.name }, env.jwtSecret, {
        expiresIn: env.jwtExpiresIn,
      })
      return success(
        res,
        {
          token,
          user: {
            id,
            name: body.name,
            email: body.email,
            role,
            hospitalId: body.hospitalId || null,
            ambulanceId: body.ambulanceId || null,
          },
        },
        'Registration successful',
        201,
      )
    } catch (error) {
      if (error?.code === '23505')
        return res
          .status(409)
          .json({ success: false, message: 'Email is already registered' })
      next(error)
    }
  }

  router.post('/register', (req, res, next) => register(req, res, next))
  router.post('/register-family', familyRegistrationLimit, (req, res, next) =>
    register(req, res, next, 'family'),
  )

  router.post('/login', async (req, res, next) => {
    try {
      const body = z
        .object({
          email: z.string().trim().email().toLowerCase(),
          password: z.string().min(1).max(72),
        })
        .parse(req.body)
      const result = await db.query(
        'SELECT * FROM users WHERE email=$1',
        [body.email],
      )
      const user = result.rows[0]
      if (!user || !(await bcrypt.compare(body.password, user.password_hash)))
        return res
          .status(401)
          .json({ success: false, message: 'Invalid email or password' })
      const token = jwt.sign(
        {
          id: user.id,
          role: user.role,
          name: user.name,
          hospitalId: user.hospital_id,
          ambulanceId: user.ambulance_id,
        },
        env.jwtSecret,
        { expiresIn: env.jwtExpiresIn },
      )
      return success(res, {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          hospitalId: user.hospital_id,
          ambulanceId: user.ambulance_id,
        },
      }, 'Login successful')
    } catch (error) {
      next(error)
    }
  })

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const result = await db.query(
        'SELECT id,name,email,role,hospital_id,ambulance_id,created_at FROM users WHERE id=$1',
        [req.user.id],
      )
      if (!result.rows[0])
        return res.status(404).json({ success: false, message: 'User not found' })
      return success(res, { user: result.rows[0] })
    } catch (error) {
      next(error)
    }
  })

  return router
}
