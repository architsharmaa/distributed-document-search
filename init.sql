-- init.sql
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    rate_limit_refill_rate FLOAT DEFAULT 10.0,
    rate_limit_max_tokens FLOAT DEFAULT 100.0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    metadata JSONB,
    s3_key TEXT,
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Seed a tenant for testing (same UUID used in previous tests)
INSERT INTO tenants (id, name, rate_limit_refill_rate, rate_limit_max_tokens)
VALUES ('550e8400-e29b-41d4-a716-446655440000', 'Test Tenant', 5.0, 50.0)
ON CONFLICT DO NOTHING;

-- Row Level Security
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON documents 
    FOR ALL
    TO PUBLIC
    USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::UUID);
