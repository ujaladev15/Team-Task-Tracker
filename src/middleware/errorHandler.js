const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

function notFoundHandler(req, res) {
  res.status(404).json({
    status: 404,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Operational errors (thrown intentionally)
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      status: err.statusCode,
      code: err.code,
      message: err.message,
    });
  }

  // Prisma known errors
  if (err.code === 'P2002') {
    return res.status(409).json({
      status: 409,
      code: 'CONFLICT',
      message: 'A record with this value already exists',
    });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Record not found',
    });
  }

  // Unknown / programming errors — don't leak internals
  logger.error('Unhandled error', { message: err.message, stack: err.stack });

  res.status(500).json({
    status: 500,
    code: 'INTERNAL_ERROR',
    message: process.env.NODE_ENV === 'production' ? 'An internal error occurred' : err.message,
  });
}

module.exports = { notFoundHandler, errorHandler };
