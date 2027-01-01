export function notFound(req, res) {
  return res.status(404).json({
    success: false,
    message: 'API endpoint not found'
  });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const candidate = err.statusCode || err.status;

  const status = Number.isInteger(candidate) &&
    candidate >= 400 &&
    candidate <= 599
      ? candidate
      : 500;

  req.log?.error({ err }, 'Request failed');

  return res.status(status).json({
    success: false,
    message: status >= 500
      ? 'Internal server error'
      : err.message || 'Request failed'
  });
}