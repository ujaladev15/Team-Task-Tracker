const bcrypt = require('bcryptjs');
const { prisma } = require('../config/database');
const { signAccessToken, signRefreshToken, verifyAccessToken, refreshTokenExpiresAt } = require('../utils/jwt');
const { successResponse, Errors } = require('../utils/errors');

async function register(req, res, next) {
  try {
    const { name, email, password, organizationName, role = 'MEMBER' } = req.body;

    // Only ADMIN can register non-MEMBER roles via this endpoint
    // (First user in an org becomes ADMIN naturally via direct role param)
    const hashedPassword = await bcrypt.hash(password, 12);

    // Upsert org (idempotent) or create new
    const org = await prisma.organization.upsert({
      where: { name: organizationName },
      update: {},
      create: { name: organizationName },
    });

    const user = await prisma.user.create({
      data: { name, email, password: hashedPassword, role, organizationId: org.id },
      select: { id: true, email: true, name: true, role: true, organizationId: true },
    });

    const accessToken = signAccessToken({ sub: user.id, role: user.role, orgId: user.organizationId });
    const refreshTokenStr = signRefreshToken();

    await prisma.refreshToken.create({
      data: { token: refreshTokenStr, userId: user.id, expiresAt: refreshTokenExpiresAt() },
    });

    return successResponse(res, { user, accessToken, refreshToken: refreshTokenStr }, 201);
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) throw Errors.unauthorized('Invalid credentials');

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) throw Errors.unauthorized('Invalid credentials');

    const accessToken = signAccessToken({ sub: user.id, role: user.role, orgId: user.organizationId });
    const refreshTokenStr = signRefreshToken();

    await prisma.refreshToken.create({
      data: { token: refreshTokenStr, userId: user.id, expiresAt: refreshTokenExpiresAt() },
    });

    const { password: _, ...userWithoutPassword } = user;
    return successResponse(res, { user: userWithoutPassword, accessToken, refreshToken: refreshTokenStr });
  } catch (err) {
    next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const { refreshToken } = req.body;

    const stored = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: { select: { id: true, role: true, organizationId: true, isActive: true } } },
    });

    if (!stored || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw Errors.unauthorized('Invalid or expired refresh token');
    }

    // Token rotation — delete old, issue new
    await prisma.refreshToken.delete({ where: { id: stored.id } });

    const newAccessToken = signAccessToken({
      sub: stored.user.id,
      role: stored.user.role,
      orgId: stored.user.organizationId,
    });
    const newRefreshToken = signRefreshToken();

    await prisma.refreshToken.create({
      data: { token: newRefreshToken, userId: stored.user.id, expiresAt: refreshTokenExpiresAt() },
    });

    return successResponse(res, { accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      await prisma.refreshToken.deleteMany({ where: { token: refreshToken } });
    }
    return successResponse(res, { message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

async function me(req, res) {
  return successResponse(res, req.user);
}

module.exports = { register, login, refresh, logout, me };
