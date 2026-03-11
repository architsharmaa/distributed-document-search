const { LRUCache } = require('lru-cache');
const redisClient = require('../db/redis');

// L1: In-Memory Cache (Per-Pod)
// Stores up to 1000 items, expires in 10 seconds.
const l1Cache = new LRUCache({
    max: 1000,
    ttl: 1000 * 10, // 10 seconds
});

const L2_TTL_SECONDS = 60; // Redis TTL for search queries

/**
 * Coordinated caching wrapper for search queries or document fetches.
 * @param {string} tenantId 
 * @param {string} cacheKey 
 * @param {function} fetchFn Function to execute if both caches miss. Must return data.
 */
async function getOrFetch(tenantId, cacheKey, fetchFn) {
    const namespacedKey = `${tenantId}:${cacheKey}`;

    // 1. Check L1 Cache
    const l1Result = l1Cache.get(namespacedKey);
    if (l1Result) {
        return { data: l1Result, source: 'HIT' };
    }

    // 2. Check L2 Cache (Redis)
    try {
        const l2ResultStr = await redisClient.get(namespacedKey);
        if (l2ResultStr) {
            const data = JSON.parse(l2ResultStr);
            // Backfill L1
            l1Cache.set(namespacedKey, data);
            return { data, source: 'HIT' };
        }
    } catch (err) {
        console.error('[Cache L2] Error reading from Redis:', err);
    }

    // 3. Cache Miss: Fetch from source
    const data = await fetchFn();

    // 4. Populate Caches
    l1Cache.set(namespacedKey, data);
    try {
        await redisClient.setex(namespacedKey, L2_TTL_SECONDS, JSON.stringify(data));
        await redisClient.sadd(`tenant_keys:${tenantId}`, namespacedKey);
    } catch (err) {
        console.error('[Cache L2] Error writing to Redis:', err);
    }

    return { data, source: 'MISS' };
}

/**
 * Invalidates all cached data for a specific tenant.
 * Triggered on document created/updated/deleted.
 */
async function invalidateTenant(tenantId) {
    // 1. Clear locally (L1) - We can just clear all, or iterate specifically.
    // LRUCache doesn't have an easy "delete by prefix", but since it's 10s TTL,
    // we can either clear the whole L1 or just wait it out. Let's do a best-effort prefix clear.
    for (const key of l1Cache.keys()) {
        if (key.startsWith(`${tenantId}:`)) {
            l1Cache.delete(key);
        }
    }

    // 2. Clear Redis (L2)
    try {
        const tenantKeysSet = `tenant_keys:${tenantId}`;
        const keys = await redisClient.smembers(tenantKeysSet);
        if (keys.length > 0) {
            await redisClient.del(...keys);
            await redisClient.del(tenantKeysSet);
        }
    } catch (err) {
        console.error('[Cache Invalidation] Error clearing Redis:', err);
    }
}

module.exports = {
    getOrFetch,
    invalidateTenant
};
