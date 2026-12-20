import { ZodError } from 'zod'

export function errorMiddleware(err, req, res, next) {
  if (err instanceof ZodError)
    return res.status(400).json({
      success: false,
      message: 'Invalid request details',
      data: err.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    })

  if (err.status)
    return res.status(err.status).json({
      success: false,
      message: err.message,
    })

  if (req.app.get('env') !== 'production') console.error(err)
  return res.status(500).json({
    success: false,
    message: 'Service unavailable',
  })
}
