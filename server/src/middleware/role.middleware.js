import { failure } from '../utils/apiResponse.js'

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role))
      return failure(res, 'You do not have permission for this action', 403)
    next()
  }
}
