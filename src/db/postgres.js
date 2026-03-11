const { Pool } = require('pg');

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

/**
 * Executes a query within the context of a specific tenant.
 * Uses PostgreSQL session variables to enable Row-Level Security (RLS).
 */
async function queryWithTenant(tenantId, text, params = []) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        // Set the session variable for RLS using set_config which supports parameters
        await client.query(`SELECT set_config('app.current_tenant', $1, true)`, [tenantId]);
        
        const res = await client.query(text, params);
        
        await client.query('COMMIT');
        return res;
    } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[Postgres] Error executing query: ${text}`, err);
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Health check ping
 */
async function ping() {
    await pool.query('SELECT 1');
    return true;
}

module.exports = {
    pool,
    queryWithTenant,
    ping
};
