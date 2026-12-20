export function success(res, data = {}, message = 'Success', status = 200) {
  return res.status(status).json({ success: true, message, data })
}

export function failure(res, message, status = 400, details) {
  return res
    .status(status)
    .json({
      success: false,
      message,
      ...(details ? { data: details } : {}),
    })
}