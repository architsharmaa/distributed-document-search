/**
 * Middleware to ensure the X-Tenant-ID header is present.
 */
function tenantMiddleware(req, res, next) {
    const tenantId = req.headers['x-tenant-id'] || req.query.tenant;
    
    if (!tenantId) {
        return res.status(401).json({ error: 'Missing tenant identity. Provide X-Tenant-ID header or ?tenant= query parameter.' });
    }

    req.tenantId = tenantId;
    next();
}

module.exports = tenantMiddleware;
