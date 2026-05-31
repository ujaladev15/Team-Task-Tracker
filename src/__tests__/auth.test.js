/**
 * Integration tests — Auth flow
 * Uses supertest against the Express app with mocked Prisma & Redis.
 */

process.env.JWT_SECRET = 'test-secret-min-32-chars-long-here';
process.env.NODE_ENV = 'test';

const request = require('supertest');

// ── Mocks ─────────────────────────────────────────────────────────────────

jest.mock('../config/redis', () => ({
  connectRedis: jest.fn().mockResolvedValue(undefined),
  cacheGet: jest.fn().mockResolvedValue(null),
  cacheSet: jest.fn().mockResolvedValue(undefined),
  cacheDelete: jest.fn().mockResolvedValue(undefined),
  CacheKeys: { tasksByAssignee: () => 'key', userTasks: () => 'key' },
}));

const mockUser = {
  id: 'user-uuid-1',
  email: 'test@example.com',
  password: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj2oF1rCO4W.', // "Password123!"
  name: 'Test User',
  role: 'MEMBER',
  organizationId: 'org-uuid-1',
  isActive: true,
};

const mockOrg = { id: 'org-uuid-1', name: 'Test Org' };

const mockRefreshToken = {
  id: 'rt-uuid-1',
  token: 'valid-refresh-token-uuid',
  userId: mockUser.id,
  expiresAt: new Date(Date.now() + 86400000),
  user: { ...mockUser },
};

jest.mock('../config/database', () => ({
  prisma: {
    user: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    organization: {
      upsert: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    $connect: jest.fn(),
    $on: jest.fn(),
  },
}));

const app = require('../app');
const { prisma } = require('../config/database');

// ── Tests ─────────────────────────────────────────────────────────────────

describe('POST /api/v1/auth/register', () => {
  beforeEach(() => jest.clearAllMocks());

  it('registers a new user and returns tokens', async () => {
    prisma.organization.upsert.mockResolvedValue(mockOrg);
    prisma.user.create.mockResolvedValue(mockUser);
    prisma.refreshToken.create.mockResolvedValue({});

    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Test User',
        email: 'test@example.com',
        password: 'Password123!',
        organizationName: 'Test Org',
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('accessToken');
    expect(res.body.data).toHaveProperty('refreshToken');
    expect(res.body.data.user.email).toBe('test@example.com');
  });

  it('returns 400 for weak password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'T', email: 'a@b.com', password: 'weak', organizationName: 'X' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for missing required fields', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'test@example.com' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/v1/auth/login', () => {
  beforeEach(() => jest.clearAllMocks());

  it('logs in with correct credentials', async () => {
    prisma.user.findUnique.mockResolvedValue(mockUser);
    prisma.refreshToken.create.mockResolvedValue({});

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'test@example.com', password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('accessToken');
    expect(res.body.data.user).not.toHaveProperty('password');
  });

  it('returns 401 for wrong password', async () => {
    prisma.user.findUnique.mockResolvedValue(mockUser);

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'test@example.com', password: 'WrongPass1!' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for non-existent user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password123!' });

    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/auth/refresh', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rotates tokens with valid refresh token', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue(mockRefreshToken);
    prisma.refreshToken.delete.mockResolvedValue({});
    prisma.refreshToken.create.mockResolvedValue({});

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: 'valid-refresh-token-uuid' });

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('accessToken');
    expect(res.body.data).toHaveProperty('refreshToken');
    // New refresh token should differ from old one
    expect(res.body.data.refreshToken).not.toBe('valid-refresh-token-uuid');
  });

  it('returns 401 for invalid refresh token', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: '00000000-0000-0000-0000-000000000000' });

    expect(res.status).toBe(401);
  });
});
