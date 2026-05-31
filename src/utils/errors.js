class AppError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

// Consistent error response shape
function errorResponse(res, statusCode, code, message) {
  return res.status(statusCode).json({ status: statusCode, code, message });
}

function successResponse(res, data, statusCode = 200, meta = null) {
  const payload = { status: statusCode, data };
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

// Common error factories
const Errors = {
  notFound: (resource = 'Resource') =>
    new AppError(404, 'NOT_FOUND', `${resource} not found`),
  unauthorized: (msg = 'Authentication required') =>
    new AppError(401, 'UNAUTHORIZED', msg),
  forbidden: (msg = 'Access denied') =>
    new AppError(403, 'FORBIDDEN', msg),
  validation: (msg) =>
    new AppError(400, 'VALIDATION_ERROR', msg),
  conflict: (msg) =>
    new AppError(409, 'CONFLICT', msg),
  badRequest: (msg) =>
    new AppError(400, 'BAD_REQUEST', msg),
};

module.exports = { AppError, errorResponse, successResponse, Errors };
