const { Errors } = require('../utils/errors');

/**
 * Role hierarchy for quick comparison
 */
const ROLE_HIERARCHY = { MEMBER: 0, MANAGER: 1, ADMIN: 2 };

/**
 * authorize(...roles) — allows any of the listed roles
 * Usage: router.get('/users', authenticate, authorize('ADMIN'), handler)
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(Errors.unauthorized());

    if (!roles.includes(req.user.role)) {
      return next(Errors.forbidden(`Requires one of: ${roles.join(', ')}`));
    }
    next();
  };
}

/**
 * authorizeMinRole(role) — allows role and above
 * Usage: authorize('MANAGER') allows MANAGER and ADMIN
 */
function authorizeMinRole(minRole) {
  return (req, res, next) => {
    if (!req.user) return next(Errors.unauthorized());

    if (ROLE_HIERARCHY[req.user.role] < ROLE_HIERARCHY[minRole]) {
      return next(Errors.forbidden(`Requires at least ${minRole} role`));
    }
    next();
  };
}

/**
 * Permissions matrix — centralised definition of what each role can do.
 * Used in task status transition logic and assignment checks.
 */
const Permissions = {
  canManageUsers: (role) => role === 'ADMIN',
  canManageProjects: (role) => ['ADMIN', 'MANAGER'].includes(role),
  canCreateTask: (role) => ['ADMIN', 'MANAGER'].includes(role),
  canAdvanceTaskStatus: (role, isAssignee) => isAssignee || ['ADMIN', 'MANAGER'].includes(role),
  canDeleteTask: (role) => ['ADMIN', 'MANAGER'].includes(role),
  canAssignTask: (role) => ['ADMIN', 'MANAGER'].includes(role),
  canViewAllTasks: (role) => ['ADMIN', 'MANAGER'].includes(role),
};

module.exports = { authorize, authorizeMinRole, Permissions };
