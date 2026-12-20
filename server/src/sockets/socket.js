import jwt from 'jsonwebtoken'

export function configureSocket(io, env) {
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '')
    if (!token) return next()
    try {
      socket.user = jwt.verify(token, env.jwtSecret)
      next()
    } catch {
      next(new Error('Invalid socket token'))
    }
  })

  io.on('connection', (socket) => {
    if (socket.user) {
      socket.join(`user:${socket.user.id}`)
      if (socket.user.role === 'hospital' && socket.user.hospitalId)
        socket.join(`hospital:${socket.user.hospitalId}`)
      if (socket.user.role === 'dispatcher' || socket.user.role === 'admin')
        socket.join('dispatchers')
      if (socket.user.ambulanceId)
        socket.join(`ambulance:${socket.user.ambulanceId}`)
    }
  })
}
