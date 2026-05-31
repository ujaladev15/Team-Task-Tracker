/**
 * Unit tests — Task status transition logic
 */

// Inline the transition logic so this test has zero I/O
const ALLOWED_TRANSITIONS = {
  TODO: ['IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['IN_REVIEW', 'BLOCKED'],
  IN_REVIEW: ['DONE', 'IN_PROGRESS', 'BLOCKED'],
  DONE: [],
  BLOCKED: ['TODO', 'IN_PROGRESS'],
};

function validateTransition(fromStatus, toStatus) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    throw new Error(
      `Cannot transition from ${fromStatus} to ${toStatus}. Allowed: ${allowed.join(', ') || 'none'}`
    );
  }
}

describe('Task status transitions', () => {
  describe('valid transitions', () => {
    const cases = [
      ['TODO', 'IN_PROGRESS'],
      ['TODO', 'BLOCKED'],
      ['IN_PROGRESS', 'IN_REVIEW'],
      ['IN_PROGRESS', 'BLOCKED'],
      ['IN_REVIEW', 'DONE'],
      ['IN_REVIEW', 'IN_PROGRESS'],
      ['IN_REVIEW', 'BLOCKED'],
      ['BLOCKED', 'TODO'],
      ['BLOCKED', 'IN_PROGRESS'],
    ];

    test.each(cases)('%s → %s is allowed', (from, to) => {
      expect(() => validateTransition(from, to)).not.toThrow();
    });
  });

  describe('invalid transitions', () => {
    const cases = [
      ['TODO', 'DONE'],
      ['TODO', 'IN_REVIEW'],
      ['DONE', 'TODO'],
      ['DONE', 'IN_PROGRESS'],
      ['DONE', 'BLOCKED'],
      ['IN_PROGRESS', 'TODO'],
      ['IN_PROGRESS', 'DONE'],
      ['BLOCKED', 'IN_REVIEW'],
      ['BLOCKED', 'DONE'],
    ];

    test.each(cases)('%s → %s is rejected', (from, to) => {
      expect(() => validateTransition(from, to)).toThrow(/Cannot transition/);
    });
  });

  it('DONE is terminal — no transitions out', () => {
    expect(ALLOWED_TRANSITIONS.DONE).toHaveLength(0);
  });

  it('BLOCKED is reachable from all active states', () => {
    const activeStates = ['TODO', 'IN_PROGRESS', 'IN_REVIEW'];
    for (const state of activeStates) {
      expect(ALLOWED_TRANSITIONS[state]).toContain('BLOCKED');
    }
  });
});

// ── RBAC permission matrix tests ──────────────────────────────────────────

const { Permissions } = require('../middleware/rbac');

describe('RBAC Permissions', () => {
  describe('canManageUsers', () => {
    it('allows ADMIN', () => expect(Permissions.canManageUsers('ADMIN')).toBe(true));
    it('denies MANAGER', () => expect(Permissions.canManageUsers('MANAGER')).toBe(false));
    it('denies MEMBER', () => expect(Permissions.canManageUsers('MEMBER')).toBe(false));
  });

  describe('canManageProjects', () => {
    it('allows ADMIN', () => expect(Permissions.canManageProjects('ADMIN')).toBe(true));
    it('allows MANAGER', () => expect(Permissions.canManageProjects('MANAGER')).toBe(true));
    it('denies MEMBER', () => expect(Permissions.canManageProjects('MEMBER')).toBe(false));
  });

  describe('canCreateTask', () => {
    it('allows ADMIN', () => expect(Permissions.canCreateTask('ADMIN')).toBe(true));
    it('allows MANAGER', () => expect(Permissions.canCreateTask('MANAGER')).toBe(true));
    it('denies MEMBER', () => expect(Permissions.canCreateTask('MEMBER')).toBe(false));
  });

  describe('canAdvanceTaskStatus', () => {
    it('allows assignee regardless of role', () => {
      expect(Permissions.canAdvanceTaskStatus('MEMBER', true)).toBe(true);
    });
    it('allows MANAGER even if not assignee', () => {
      expect(Permissions.canAdvanceTaskStatus('MANAGER', false)).toBe(true);
    });
    it('denies MEMBER who is not assignee', () => {
      expect(Permissions.canAdvanceTaskStatus('MEMBER', false)).toBe(false);
    });
  });

  describe('canDeleteTask', () => {
    it('allows ADMIN', () => expect(Permissions.canDeleteTask('ADMIN')).toBe(true));
    it('allows MANAGER', () => expect(Permissions.canDeleteTask('MANAGER')).toBe(true));
    it('denies MEMBER', () => expect(Permissions.canDeleteTask('MEMBER')).toBe(false));
  });
});
