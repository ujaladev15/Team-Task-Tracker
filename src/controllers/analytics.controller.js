const { prisma } = require('../config/database');
const { successResponse } = require('../utils/errors');

/**
 * GET /api/v1/analytics/overdue
 * Returns overdue task count per user + avg completion time (ADMIN/MANAGER only)
 */
async function overdueByUser(req, res, next) {
  try {
    const orgId = req.user.organizationId;
    const now = new Date();

    // Overdue: tasks not DONE, with dueDate in the past
    const overdue = await prisma.task.groupBy({
      by: ['assigneeId'],
      where: {
        project: { organizationId: orgId },
        status: { notIn: ['DONE'] },
        dueDate: { lt: now },
        assigneeId: { not: null },
      },
      _count: { id: true },
    });

    // Avg completion time: time from createdAt → completedAt for DONE tasks
    const completedTasks = await prisma.task.findMany({
      where: {
        project: { organizationId: orgId },
        status: 'DONE',
        completedAt: { not: null },
        assigneeId: { not: null },
      },
      select: { assigneeId: true, createdAt: true, completedAt: true },
    });

    // Group completion times by assignee
    const completionByUser = {};
    for (const t of completedTasks) {
      const ms = t.completedAt - t.createdAt;
      if (!completionByUser[t.assigneeId]) {
        completionByUser[t.assigneeId] = { totalMs: 0, count: 0 };
      }
      completionByUser[t.assigneeId].totalMs += ms;
      completionByUser[t.assigneeId].count += 1;
    }

    // Fetch user details for all relevant users
    const userIds = [
      ...new Set([
        ...overdue.map((r) => r.assigneeId),
        ...Object.keys(completionByUser),
      ]),
    ];

    const users = await prisma.user.findMany({
      where: { id: { in: userIds }, organizationId: orgId },
      select: { id: true, name: true, email: true },
    });

    const userMap = Object.fromEntries(users.map((u) => [u.id, u]));
    const overdueMap = Object.fromEntries(overdue.map((r) => [r.assigneeId, r._count.id]));

    const result = userIds.map((uid) => {
      const avgMs = completionByUser[uid]
        ? completionByUser[uid].totalMs / completionByUser[uid].count
        : null;

      return {
        user: userMap[uid],
        overdueCount: overdueMap[uid] || 0,
        avgCompletionTimeHours: avgMs ? Math.round(avgMs / (1000 * 60 * 60) * 10) / 10 : null,
        completedTaskCount: completionByUser[uid]?.count || 0,
      };
    });

    return successResponse(res, result);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/analytics/summary
 * Org-wide task distribution summary
 */
async function summary(req, res, next) {
  try {
    const orgId = req.user.organizationId;

    const [byStatus, byPriority, totalOverdue] = await Promise.all([
      prisma.task.groupBy({
        by: ['status'],
        where: { project: { organizationId: orgId } },
        _count: { id: true },
      }),
      prisma.task.groupBy({
        by: ['priority'],
        where: { project: { organizationId: orgId } },
        _count: { id: true },
      }),
      prisma.task.count({
        where: {
          project: { organizationId: orgId },
          status: { notIn: ['DONE'] },
          dueDate: { lt: new Date() },
        },
      }),
    ]);

    return successResponse(res, {
      byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count.id])),
      byPriority: Object.fromEntries(byPriority.map((r) => [r.priority, r._count.id])),
      totalOverdue,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { overdueByUser, summary };
