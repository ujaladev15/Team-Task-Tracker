// Shared test utilities

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-min-32-chars-long-here';

/**
 * Generate a signed access token for testing without hitting the DB.
 */
function makeToken(overrides = {}) {
  const payload = {
    sub: overrides.id || 'user-test-id',
    role: overrides.role || 'MEMBER',
    orgId: overrides.organizationId || 'org-test-id',
    ...overrides,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

function authHeader(token) {
  return { Authorization: `Bearer ${token}` };
}

module.exports = { makeToken, authHeader };
