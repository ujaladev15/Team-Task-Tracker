const { z } = require('zod');

// ── Auth ────────────────────────────────────────────────────────────────────

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain uppercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
  organizationName: z.string().min(2).max(100),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().uuid('Invalid refresh token format'),
});

// ── Tasks ───────────────────────────────────────────────────────────────────

const createTaskSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(5000).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  assigneeId: z.string().uuid().optional(),
  projectId: z.string().uuid(),
  dueDate: z
    .string()
    .datetime()
    .refine((d) => new Date(d) > new Date(), { message: 'due_date must be a future date' })
    .optional(),
});

const updateTaskSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  description: z.string().max(5000).optional().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  assigneeId: z.string().uuid().optional().nullable(),
  dueDate: z
    .string()
    .datetime()
    .refine((d) => new Date(d) > new Date(), { message: 'due_date must be a future date' })
    .optional()
    .nullable(),
});

const updateStatusSchema = z.object({
  status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED']),
});

const taskQuerySchema = z.object({
  status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  assigneeId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ── Projects ────────────────────────────────────────────────────────────────

const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
});

// ── Users ────────────────────────────────────────────────────────────────────

const updateUserSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']).optional(),
  isActive: z.boolean().optional(),
});

const uuidParam = z.object({ id: z.string().uuid('Invalid UUID') });

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
  createTaskSchema,
  updateTaskSchema,
  updateStatusSchema,
  taskQuerySchema,
  createProjectSchema,
  updateProjectSchema,
  updateUserSchema,
  uuidParam,
};
