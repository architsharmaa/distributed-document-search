const redisClient = require('../db/redis');
const { queryWithTenant } = require('../db/postgres');

/**
 * Token bucket rate limiter applied per tenant.
 * Enriched by PostgreSQL (Tenant config) and backed by Redis.
 */
async function rateLimiter(req, res, next) {
    const tenantId = req.tenantId;

    if (!tenantId) {
        return next(); // Should be caught by tenant middleware, but safe fallback
    }

    const cacheKey = `ratelimit:${tenantId}`;
    const now = Date.now();
    
    try {
        // 1. Fetch Tenant Limits from Postgres (Enrichment)
        // In a high-traffic system, we would cache these tenant configs in a separate L1 cache.
        const tenantRes = await queryWithTenant(tenantId, 'SELECT rate_limit_refill_rate, rate_limit_max_tokens FROM tenants WHERE id = $1', [tenantId]);
        
        const config = tenantRes.rows[0] || { rate_limit_refill_rate: 10, rate_limit_max_tokens: 100 };
        const refillRate = config.rate_limit_refill_rate;
        const maxTokens = config.rate_limit_max_tokens;

        // 2. Token Bucket logic in Redis
        const bucket = await redisClient.hgetall(cacheKey);
        let tokens = maxTokens;
        let lastRefill = now;

        if (Object.keys(bucket).length > 0) {
            tokens = parseFloat(bucket.tokens);
            lastRefill = parseInt(bucket.lastRefill, 10);
            
            const elapsedTime = (now - lastRefill) / 1000;
            const newTokensToAdd = elapsedTime * refillRate;
            tokens = Math.min(maxTokens, tokens + newTokensToAdd);
        }

        if (tokens >= 1) {
            tokens -= 1;
            lastRefill = now;
            
            await redisClient.hset(cacheKey, {
                tokens: tokens.toString(),
                lastRefill: lastRefill.toString()
            });
            await redisClient.expire(cacheKey, Math.ceil(maxTokens / refillRate) + 60);

            res.setHeader('X-RateLimit-Remaining', Math.floor(tokens));
            return next();
        } else {
            return res.status(429).json({ error: 'Too Many Requests' });
        }
    } catch (err) {
        console.error('Rate limiting error:', err);
        return next();
    }
}

module.exports = rateLimiter;
