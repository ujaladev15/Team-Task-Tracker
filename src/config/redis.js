const Redis = require('ioredis');
const logger = require('../utils/logger');

let redis;

function getRedis() {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: true,
    });

    redis.on('error', (err) => logger.error('Redis error', err));
    redis.on('connect', () => logger.info('Redis connected'));
    redis.on('reconnecting', () => logger.warn('Redis reconnecting...'));
  }
  return redis;
}

async function connectRedis() {
  const client = getRedis();
  await client.connect();
  return client;
}

// Cache key builders — centralised to prevent key drift
const CacheKeys = {
  tasksByAssignee: (assigneeId, query = '') =>
    `tasks:assignee:${assigneeId}:${query}`,
  taskById: (taskId) => `task:${taskId}`,
  userTasks: (userId) => `tasks:user:${userId}:*`,
};

const CACHE_TTL = parseInt(process.env.CACHE_TTL || '300', 10);

async function cacheGet(key) {
  try {
    const val = await getRedis().get(key);
    return val ? JSON.parse(val) : null;
  } catch (err) {
    logger.warn(`Cache GET failed for ${key}`, err.message);
    return null; // graceful degradation
  }
}

async function cacheSet(key, value, ttl = CACHE_TTL) {
  try {
    await getRedis().setex(key, ttl, JSON.stringify(value));
  } catch (err) {
    logger.warn(`Cache SET failed for ${key}`, err.message);
  }
}

async function cacheDelete(pattern) {
  try {
    const client = getRedis();
    if (pattern.includes('*')) {
      // Scan-based deletion for wildcard patterns (safe for production)
      let cursor = '0';
      do {
        const [nextCursor, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          await client.del(...keys);
        }
      } while (cursor !== '0');
    } else {
      await client.del(pattern);
    }
  } catch (err) {
    logger.warn(`Cache DELETE failed for ${pattern}`, err.message);
  }
}

module.exports = { getRedis, connectRedis, cacheGet, cacheSet, cacheDelete, CacheKeys };
