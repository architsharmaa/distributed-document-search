const { Client } = require('@elastic/elasticsearch');

const client = new Client({
    node: process.env.ELASTIC_NODE || 'http://localhost:9200',
    // In production, we would use proper auth here
});

/**
 * Check if cluster is up
 */
async function ping() {
    const { body } = await client.info();
    return body;
}

/**
 * Initialize indices with proper mappings
 */
async function initIndices() {
    const indexName = 'documents';
    
    // Check if index exists
    const exists = await client.indices.exists({ index: indexName });
    
    if (!exists) {
        await client.indices.create({
            index: indexName,
            body: {
                settings: {
                    highlight: {
                        max_analyzed_offset: 10000000 // Support highlighting for docs up to 10MB
                    }
                },
                mappings: {
                    properties: {
                        id: { type: 'keyword' },
                        tenantId: { type: 'keyword' }, // Used for isolated searching
                        title: { type: 'text' },
                        content: { type: 'text' }, // Raw text content
                        createdAt: { type: 'date' }
                    }
                }
            }
        });
        console.log(`[Elasticsearch] Created index - ${indexName}`);
    }
}

module.exports = {
    client,
    ping,
    initIndices
};
