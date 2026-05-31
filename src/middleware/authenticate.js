const { verifyAccessToken } = require('../utils/jwt');
const { Errors } = require('../utils/errors');
const { prisma } = require('../config/database');

/**
 * authenticate — verifies Bearer JWT and attaches req.user
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw Errors.unauthorized('No token provided');
    }

    const token = authHeader.split(' ')[1];
    const payload = verifyAccessToken(token);

    // Verify user still exists and is active
    const user = await prisma.user.findFirst({
      where: { id: payload.sub, isActive: true },
      select: { id: true, email: true, role: true, organizationId: true, name: true },
    });

    if (!user) throw Errors.unauthorized('User not found or deactivated');

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { authenticate };
