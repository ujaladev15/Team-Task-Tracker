# Team Task Tracker API

A production-ready REST API for team-based task management with authentication, RBAC, Redis caching, and Docker deployment.

## Quick Start

```bash
git clone <repo-url>
cd task-tracker
docker compose up
```

The API will be available at `http://localhost:3000`. The database is migrated and seeded automatically on first run.

**Seed credentials (all passwords: `Password123!`):**
| Role    | Email                 |
|---------|-----------------------|
| ADMIN   | admin@acme.com        |
| MANAGER | manager@acme.com      |
| MEMBER  | member@acme.com       |

---

## Tech Stack

| Layer       | Choice                        |
|-------------|-------------------------------|
| Runtime     | Node.js 20 + Express          |
| ORM         | Prisma                        |
| Database    | PostgreSQL 16                 |
| Cache       | Redis 7                       |
| Auth        | JWT (access) + UUID (refresh) |
| Validation  | Zod                           |
| Testing     | Jest + Supertest              |

---

## API Documentation

Full OpenAPI 3.0 spec: [`openapi.yaml`](./openapi.yaml)

To view interactively, paste the YAML into [Swagger Editor](https://editor.swagger.io).

### Endpoint Summary

| Method | Path                       | Roles             | Description                        |
|--------|----------------------------|-------------------|------------------------------------|
| POST   | /api/v1/auth/register      | Public            | Register user + org                |
| POST   | /api/v1/auth/login         | Public            | Login, get tokens                  |
| POST   | /api/v1/auth/refresh       | Public            | Rotate refresh token               |
| POST   | /api/v1/auth/logout        | Authenticated     | Invalidate refresh token           |
| GET    | /api/v1/auth/me            | Authenticated     | Current user                       |
| GET    | /api/v1/users              | All               | List org members                   |
| PATCH  | /api/v1/users/:id          | ADMIN / Self      | Update user                        |
| DELETE | /api/v1/users/:id          | ADMIN             | Deactivate user (soft delete)      |
| GET    | /api/v1/projects           | All               | List org projects                  |
| POST   | /api/v1/projects           | ADMIN, MANAGER    | Create project                     |
| PATCH  | /api/v1/projects/:id       | ADMIN, MANAGER    | Update project                     |
| DELETE | /api/v1/projects/:id       | ADMIN             | Delete project                     |
| GET    | /api/v1/tasks              | All*              | List tasks (paginated, filtered)   |
| POST   | /api/v1/tasks              | ADMIN, MANAGER    | Create task                        |
| GET    | /api/v1/tasks/:id          | All*              | Get task + history                 |
| PATCH  | /api/v1/tasks/:id          | ADMIN, MANAGER    | Update task fields                 |
| PATCH  | /api/v1/tasks/:id/status   | Assignee, MANAGER | Advance status (enforced FSM)      |
| DELETE | /api/v1/tasks/:id          | ADMIN, MANAGER    | Delete task                        |
| GET    | /api/v1/analytics/overdue  | ADMIN, MANAGER    | Overdue count + avg completion     |
| GET    | /api/v1/analytics/summary  | ADMIN, MANAGER    | Org task distribution              |

*MEMBER sees only tasks assigned to them.

---

## Authentication

JWT with **access + refresh token rotation**:

1. `POST /auth/login` → get `accessToken` (15 min TTL) + `refreshToken` (UUID, 7 days, stored in DB)
2. Attach `Authorization: Bearer <accessToken>` to all protected requests
3. When access token expires: `POST /auth/refresh` → get new token pair (old refresh token is deleted)
4. `POST /auth/logout` → delete refresh token from DB

---

## Status Transition FSM

Transitions are enforced server-side. Invalid transitions return `400 BAD_REQUEST`.

```
TODO ──────────────→ IN_PROGRESS ──→ IN_REVIEW ──→ DONE (terminal)
  │                      │               │
  └──→ BLOCKED ←──────────┴───────────────┘
         │
         └──→ TODO | IN_PROGRESS
```

Only the **assignee** or a **MANAGER/ADMIN** can change a task's status.

---

## Caching Strategy

### What's Cached
Task list results are cached in Redis, keyed per-assignee including all active filter/pagination parameters:

```
tasks:assignee:<userId>:<hash_of_filters>
```

### TTL
300 seconds (configurable via `CACHE_TTL` env var).

### Invalidation Approach
**Write-through invalidation** — on any mutation that affects a user's task list, all cache keys for that user are purged immediately using Redis `SCAN` + `DEL` with a wildcard pattern (`tasks:user:<userId>:*`). This pattern:

- Is safe for production (scan-based, not `KEYS`)
- Runs asynchronously — cache misses on the mutation path are acceptable
- Fails gracefully — Redis errors are logged but never surface as API errors

**Triggers for invalidation:**
- Task created → invalidate new assignee's cache
- Task updated → invalidate old and new assignee caches (handles reassignment)
- Task status changed → invalidate assignee's cache
- Task deleted → invalidate assignee's cache

**Trade-off chosen:** Over-invalidation is preferred to stale data. Given a 300s TTL as a backstop, a brief miss-window after write is acceptable.

---

## Database Design

### Schema Overview

```
Organization (1) ──── (N) User
Organization (1) ──── (N) Project
Project      (1) ──── (N) Task
User         (1) ──── (N) Task (as assignee, nullable)
User         (1) ──── (N) Task (as creator)
Task         (1) ──── (N) TaskStatusHistory
User         (1) ──── (N) RefreshToken
```

### Design Decision: Soft Delete for Users

Users are **deactivated** (`isActive = false`) rather than hard-deleted. Rationale:

1. **Referential integrity** — Tasks have a `creator_id` FK with `ON DELETE RESTRICT`. Hard-deleting a user would require either cascading task deletion (data loss) or nullifying creator (broken history).
2. **Audit trail** — `TaskStatusHistory` records who changed what. Deleting users would orphan these records and lose accountability.
3. **Reassignment window** — A deactivated user's tasks remain visible to managers for reassignment.

The FK on `assignee_id` uses `ON DELETE SET NULL` — if a user is ever hard-deleted (e.g. for compliance), tasks remain but become unassigned.

### Index Decisions

| Index              | Reason                                                   |
|--------------------|----------------------------------------------------------|
| `tasks.status`     | Filter by status is the most common list query           |
| `tasks.assignee_id`| Per-assignee filtering + MEMBER-scoped queries           |
| `tasks.due_date`   | Overdue analytics and sorting                            |
| `tasks.priority`   | Secondary sort in list queries                           |
| `users.email`      | Login lookup — must be O(1)                              |
| `refresh_tokens.token` | Token lookup on every refresh — must be fast         |

---

## RBAC

Permissions are enforced at **middleware level** via `src/middleware/rbac.js` — controllers contain zero role checks. The `Permissions` object provides a single source of truth:

```js
Permissions.canManageUsers(role)       // ADMIN only
Permissions.canManageProjects(role)    // ADMIN, MANAGER
Permissions.canCreateTask(role)        // ADMIN, MANAGER
Permissions.canAdvanceTaskStatus(role, isAssignee) // assignee OR ADMIN/MANAGER
Permissions.canDeleteTask(role)        // ADMIN, MANAGER
```

---

## Running Tests

```bash
# With Docker (recommended)
docker compose exec api npm test

# Locally (requires Node 20+)
npm install
npm test
```

Tests cover:
- Auth flow (register, login, token rotation)
- Status transition FSM (all valid and invalid transitions)
- RBAC permission matrix

---

## Environment Variables

| Variable              | Default                    | Description                     |
|-----------------------|----------------------------|---------------------------------|
| `PORT`                | `3000`                     | Server port                     |
| `DATABASE_URL`        | (required)                 | PostgreSQL connection string    |
| `REDIS_URL`           | `redis://redis:6379`       | Redis connection string         |
| `JWT_SECRET`          | (required)                 | Min 32-char secret              |
| `JWT_ACCESS_EXPIRES_IN`  | `15m`                   | Access token lifetime           |
| `JWT_REFRESH_EXPIRES_IN` | `7d`                    | Refresh token lifetime          |
| `CACHE_TTL`           | `300`                      | Redis TTL in seconds            |
| `NODE_ENV`            | `development`              | Environment                     |

---

## What I'd Improve With More Time

1. **WebSocket notifications** — SSE or Socket.io to push status-change events to the assignee in real time (bonus feature skeleton exists via the analytics architecture).

2. **Cursor-based pagination** — Replace offset pagination with cursor/keyset pagination for stable results on large datasets and better performance at high page numbers.

3. **Request-level tracing** — Add correlation IDs (`x-request-id`) to all logs and responses for distributed tracing readiness.

4. **More granular cache invalidation** — Currently invalidates all of an assignee's cached pages on any write. A smarter strategy would tag cache entries with task IDs and invalidate only affected pages.

5. **Rate limiting per user** — Current global rate limiter doesn't distinguish users. Per-user limits (via Redis) would prevent a single abusive account from degrading service.

6. **E2E test suite** — The current tests mock the DB layer. A Docker-based test environment with a real test database would catch schema-level bugs.

7. **Password reset flow** — Email-based password reset with time-limited tokens.

8. **Audit log endpoint** — Expose `TaskStatusHistory` with richer filtering for compliance/reporting.
