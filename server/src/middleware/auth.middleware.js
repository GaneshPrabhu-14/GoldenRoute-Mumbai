import jwt from 'jsonwebtoken'
import { failure } from '../utils/apiResponse.js'

export function createAuthMiddleware(env) {
  return function authenticate(req, res, next) {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer '))
      return failure(res, 'Authentication required', 401)
    try {
      req.user = jwt.verify(header.slice(7), env.jwtSecret)
      next()
    } catch {
      return failure(res, 'Invalid or expired token', 401)
    }
  }
}
