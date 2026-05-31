const { prisma } = require('../config/database');
const { successResponse, Errors } = require('../utils/errors');

async function listUsers(req, res, next) {
  try {
    const users = await prisma.user.findMany({
      where: { organizationId: req.user.organizationId },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      orderBy: { name: 'asc' },
    });
    return successResponse(res, users);
  } catch (err) { next(err); }
}

async function getUser(req, res, next) {
  try {
    const user = await prisma.user.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    });
    if (!user) throw Errors.notFound('User');
    return successResponse(res, user);
  } catch (err) { next(err); }
}

async function updateUser(req, res, next) {
  try {
    // Users can update their own name; only ADMIN can change roles or deactivate
    if (req.params.id !== req.user.id && req.user.role !== 'ADMIN') {
      throw Errors.forbidden('Only ADMIN can update other users');
    }
    if ((req.body.role || req.body.isActive !== undefined) && req.user.role !== 'ADMIN') {
      throw Errors.forbidden('Only ADMIN can change roles or activation status');
    }

    const user = await prisma.user.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
    });
    if (!user) throw Errors.notFound('User');

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: req.body,
      select: { id: true, name: true, email: true, role: true, isActive: true, updatedAt: true },
    });
    return successResponse(res, updated);
  } catch (err) { next(err); }
}

async function deleteUser(req, res, next) {
  try {
    // Soft-delete: deactivate instead of hard delete to preserve task history
    const user = await prisma.user.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
    });
    if (!user) throw Errors.notFound('User');
    if (user.id === req.user.id) throw Errors.badRequest('Cannot deactivate yourself');

    await prisma.user.update({ where: { id: req.params.id }, data: { isActive: false } });
    return res.status(204).end();
  } catch (err) { next(err); }
}

module.exports = { listUsers, getUser, updateUser, deleteUser };
