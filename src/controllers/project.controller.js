const { prisma } = require('../config/database');
const { successResponse, Errors } = require('../utils/errors');

async function listProjects(req, res, next) {
  try {
    const projects = await prisma.project.findMany({
      where: { organizationId: req.user.organizationId },
      include: { _count: { select: { tasks: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return successResponse(res, projects);
  } catch (err) { next(err); }
}

async function getProject(req, res, next) {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
      include: { _count: { select: { tasks: true } } },
    });
    if (!project) throw Errors.notFound('Project');
    return successResponse(res, project);
  } catch (err) { next(err); }
}

async function createProject(req, res, next) {
  try {
    const project = await prisma.project.create({
      data: { ...req.body, organizationId: req.user.organizationId },
    });
    return successResponse(res, project, 201);
  } catch (err) { next(err); }
}

async function updateProject(req, res, next) {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
    });
    if (!project) throw Errors.notFound('Project');

    const updated = await prisma.project.update({ where: { id: req.params.id }, data: req.body });
    return successResponse(res, updated);
  } catch (err) { next(err); }
}

async function deleteProject(req, res, next) {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
    });
    if (!project) throw Errors.notFound('Project');

    await prisma.project.delete({ where: { id: req.params.id } });
    return res.status(204).end();
  } catch (err) { next(err); }
}

module.exports = { listProjects, getProject, createProject, updateProject, deleteProject };
