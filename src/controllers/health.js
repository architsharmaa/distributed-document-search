const { ping: pgPing } = require('../db/postgres');
const { ping: esPing } = require('../db/elasticsearch');
const redisClient = require('../db/redis');
const { ping: kafkaPing } = require('../messaging/kafka');

/**
 * Health check reporting individual sub-system status.
 * GET /health
 */
async function healthCheck(req, res) {
    const status = {
        postgres: 'down',
        elasticsearch: 'down',
        redis: 'down',
        kafka: 'down',
        overall: 'ok'
    };

    try {
        await pgPing();
        status.postgres = 'up';
    } catch (err) {
        status.overall = 'degraded';
    }

    try {
        await esPing();
        status.elasticsearch = 'up';
    } catch (err) {
        status.overall = 'degraded';
    }

    try {
        const pingsStr = await redisClient.ping();
        if (pingsStr === 'PONG') status.redis = 'up';
    } catch (err) {
        status.overall = 'degraded';
    }

    try {
        const isKafkaUp = await kafkaPing();
        if (isKafkaUp) status.kafka = 'up';
    } catch (err) {
        status.overall = 'degraded';
    }

    const httpCode = status.overall === 'ok' ? 200 : 503;
    return res.status(httpCode).json(status);
}

module.exports = { healthCheck };
