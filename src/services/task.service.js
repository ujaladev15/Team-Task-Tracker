const { prisma } = require('../config/database');
const { cacheGet, cacheSet, cacheDelete, CacheKeys } = require('../config/redis');
const { Errors } = require('../utils/errors');
const { Permissions } = require('../middleware/rbac');

/**
 * Valid status transitions.
 * BLOCKED is reachable from any active (non-DONE) state.
 * DONE is terminal — no further transitions.
 */
const ALLOWED_TRANSITIONS = {
  TODO: ['IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['IN_REVIEW', 'BLOCKED'],
  IN_REVIEW: ['DONE', 'IN_PROGRESS', 'BLOCKED'],
  DONE: [], // terminal
  BLOCKED: ['TODO', 'IN_PROGRESS'], // can be unblocked back
};

function validateTransition(fromStatus, toStatus) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    throw Errors.badRequest(
      `Cannot transition from ${fromStatus} to ${toStatus}. Allowed: ${allowed.join(', ') || 'none'}`
    );
  }
}

async function listTasks(filters, requestingUser) {
  const { status, priority, assigneeId, projectId, page, limit } = filters;

  // MEMBER can only see their own tasks
  const effectiveAssigneeId = requestingUser.role === 'MEMBER'
    ? requestingUser.id
    : assigneeId;

  // Cache key encodes all filter dimensions for per-assignee caching
  const cacheKey = effectiveAssigneeId
    ? CacheKeys.tasksByAssignee(
        effectiveAssigneeId,
        JSON.stringify({ status, priority, projectId, page, limit })
      )
    : null;

  if (cacheKey) {
    const cached = await cacheGet(cacheKey);
    if (cached) return cached;
  }

  const where = {
    project: { organizationId: requestingUser.organizationId },
  };
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (effectiveAssigneeId) where.assigneeId = effectiveAssigneeId;
  if (projectId) where.projectId = projectId;

  const [tasks, total] = await Promise.all([
    prisma.task.findMany({
      where,
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        creator: { select: { id: true, name: true, email: true } },
        project: { select: { id: true, name: true } },
      },
      orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.task.count({ where }),
  ]);

  const result = {
    tasks,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };

  if (cacheKey) await cacheSet(cacheKey, result);

  return result;
}

async function getTask(taskId, requestingUser) {
  const task = await prisma.task.findFirst({
    where: {
      id: taskId,
      project: { organizationId: requestingUser.organizationId },
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      creator: { select: { id: true, name: true, email: true } },
      project: { select: { id: true, name: true } },
      statusHistory: {
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      },
    },
  });

  if (!task) throw Errors.notFound('Task');

  // MEMBER can only view tasks assigned to them
  if (requestingUser.role === 'MEMBER' && task.assigneeId !== requestingUser.id) {
    throw Errors.forbidden('You can only view tasks assigned to you');
  }

  return task;
}

async function createTask(data, requestingUser) {
  if (!Permissions.canCreateTask(requestingUser.role)) {
    throw Errors.forbidden('Only ADMIN and MANAGER can create tasks');
  }

  // Verify project belongs to org
  const project = await prisma.project.findFirst({
    where: { id: data.projectId, organizationId: requestingUser.organizationId },
  });
  if (!project) throw Errors.notFound('Project');

  // Verify assignee belongs to org
  if (data.assigneeId) {
    const assignee = await prisma.user.findFirst({
      where: { id: data.assigneeId, organizationId: requestingUser.organizationId, isActive: true },
    });
    if (!assignee) throw Errors.notFound('Assignee');
  }

  const task = await prisma.task.create({
    data: {
      ...data,
      creatorId: requestingUser.id,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      creator: { select: { id: true, name: true, email: true } },
      project: { select: { id: true, name: true } },
    },
  });

  // Record initial status in history
  await prisma.taskStatusHistory.create({
    data: { taskId: task.id, fromStatus: null, toStatus: 'TODO', changedBy: requestingUser.id },
  });

  // Invalidate assignee cache
  if (task.assigneeId) {
    await cacheDelete(CacheKeys.userTasks(task.assigneeId));
  }

  return task;
}

async function updateTask(taskId, data, requestingUser) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: { organizationId: requestingUser.organizationId } },
  });
  if (!task) throw Errors.notFound('Task');

  if (!Permissions.canCreateTask(requestingUser.role)) {
    throw Errors.forbidden('Only ADMIN and MANAGER can update task details');
  }

  // If reassigning, verify new assignee
  if (data.assigneeId !== undefined) {
    if (data.assigneeId !== null) {
      const assignee = await prisma.user.findFirst({
        where: { id: data.assigneeId, organizationId: requestingUser.organizationId, isActive: true },
      });
      if (!assignee) throw Errors.notFound('Assignee');
    }
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      ...data,
      dueDate: data.dueDate !== undefined ? (data.dueDate ? new Date(data.dueDate) : null) : undefined,
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      creator: { select: { id: true, name: true, email: true } },
      project: { select: { id: true, name: true } },
    },
  });

  // Invalidate caches for old and new assignees
  const assignees = new Set([task.assigneeId, updated.assigneeId].filter(Boolean));
  for (const aid of assignees) {
    await cacheDelete(CacheKeys.userTasks(aid));
  }

  return updated;
}

async function updateTaskStatus(taskId, newStatus, requestingUser) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: { organizationId: requestingUser.organizationId } },
  });
  if (!task) throw Errors.notFound('Task');

  const isAssignee = task.assigneeId === requestingUser.id;
  if (!Permissions.canAdvanceTaskStatus(requestingUser.role, isAssignee)) {
    throw Errors.forbidden('Only the assignee or a MANAGER/ADMIN can change task status');
  }

  validateTransition(task.status, newStatus);

  const completedAt = newStatus === 'DONE' ? new Date() : task.completedAt;

  const [updated] = await prisma.$transaction([
    prisma.task.update({
      where: { id: taskId },
      data: { status: newStatus, completedAt },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        project: { select: { id: true, name: true } },
      },
    }),
    prisma.taskStatusHistory.create({
      data: { taskId, fromStatus: task.status, toStatus: newStatus, changedBy: requestingUser.id },
    }),
  ]);

  // Invalidate assignee cache
  if (task.assigneeId) {
    await cacheDelete(CacheKeys.userTasks(task.assigneeId));
  }

  return updated;
}

async function deleteTask(taskId, requestingUser) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: { organizationId: requestingUser.organizationId } },
  });
  if (!task) throw Errors.notFound('Task');

  if (!Permissions.canDeleteTask(requestingUser.role)) {
    throw Errors.forbidden('Only ADMIN and MANAGER can delete tasks');
  }

  await prisma.task.delete({ where: { id: taskId } });

  if (task.assigneeId) {
    await cacheDelete(CacheKeys.userTasks(task.assigneeId));
  }
}

module.exports = { listTasks, getTask, createTask, updateTask, updateTaskStatus, deleteTask };
