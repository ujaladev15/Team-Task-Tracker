const { Errors } = require('../utils/errors');

/**
 * validate(schema) — Zod schema validator middleware.
 * Validates req.body by default; pass { query: schema } or { params: schema } for other parts.
 */
function validate(schemaOrMap) {
  return (req, res, next) => {
    try {
      // If a plain schema object with .parse is provided, validate body
      if (typeof schemaOrMap.parse === 'function') {
        req.body = schemaOrMap.parse(req.body);
        return next();
      }

      // Otherwise, a map of { body, query, params }
      if (schemaOrMap.body) {
        req.body = schemaOrMap.body.parse(req.body);
      }
      if (schemaOrMap.query) {
        req.query = schemaOrMap.query.parse(req.query);
      }
      if (schemaOrMap.params) {
        req.params = schemaOrMap.params.parse(req.params);
      }
      next();
    } catch (err) {
      if (err.errors) {
        // Zod error — format nicely
        const messages = err.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ');
        return next(Errors.validation(messages));
      }
      next(err);
    }
  };
}

module.exports = { validate };
