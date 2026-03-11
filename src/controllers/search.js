const { queryWithTenant } = require('../db/postgres');
const { getDocumentDownloadUrl, getRawDocumentContent } = require('../storage/s3');
const { client: esClient } = require('../db/elasticsearch');
const { getOrFetch } = require('../cache/index');

/**
 * Read Path: Search documents
 * GET /search?q={query}
 */
async function searchDocuments(req, res) {
    const tenantId = req.tenantId;
    const query = req.query.q;

    if (!query) {
        return res.status(400).json({ error: 'Query parameter q is required' });
    }

    const cacheKey = `search:${query}`;

    try {
        const startTime = Date.now();

        // 1. Coordinated Cache Lookup L1 -> L2 -> Elasticsearch
        const result = await getOrFetch(tenantId, cacheKey, async () => {
            
            // This closure runs only on a cache MISS
            const esResponse = await esClient.search({
                index: 'documents',
                query: {
                    bool: {
                        must: [
                            { match: { content: query } }
                        ],
                        filter: [
                            { term: { tenantId: tenantId } }
                        ]
                    }
                },
                highlight: {
                    fields: {
                        content: {}
                    }
                }
            });

            const hits = (esResponse.hits?.hits || []).map(hit => ({
                id: hit._source?.id,
                title: hit._source?.title,
                snippet: hit.highlight?.content ? hit.highlight.content.join(' ... ') : hit._source?.content?.substring(0, 150) + '...',
                score: hit._score
            }));

            const total = typeof esResponse.hits?.total === 'object' 
                ? esResponse.hits.total.value 
                : (esResponse.hits?.total || 0);

            return {
                query,
                total,
                hits
            };
        });

        const durationMs = Date.now() - startTime;
        
        // 2. Add dynamic properties and emit response
        const responsePayload = {
            ...result.data,
            durationMs
        };

        // Inject the cache status header
        res.setHeader('X-Cache', result.source);
        return res.status(200).json(responsePayload);

    } catch (err) {
        console.error('[Search Controller] Error executing search. Full error:', err);
        if (err.meta && err.meta.body) {
            console.error('[Search Controller] ES Error Body:', JSON.stringify(err.meta.body, null, 2));
        }
        return res.status(500).json({ error: 'Search failed' });
    }
}

/**
 * Fetch a single Document (Full Read from Source of Truth)
 * GET /documents/:id
 */
async function getDocument(req, res) {
    const tenantId = req.tenantId;
    const documentId = req.params.id;
    const cacheKey = `doc:${documentId}`;

    try {
        const result = await getOrFetch(tenantId, cacheKey, async () => {
            // MISS: Query PostgreSQL (Source of truth)
            const dbResult = await queryWithTenant(tenantId, `
                SELECT id, title, metadata, s3_key, created_at
                FROM documents
                WHERE id = $1
            `, [documentId]);

            if (dbResult.rows.length === 0) {
                return null;
            }

            const doc = dbResult.rows[0];
            
            // MISS: Fetch body link from S3
            // In a real system, we'd either redirect or fetch and return content. 
            // Often just returning the pre-signed URL is best for API bandwidth.
            const url = await getDocumentDownloadUrl(doc.s3_key);
            const body = await getRawDocumentContent(doc.s3_key);

            return {
                id: doc.id,
                title: doc.title,
                metadata: doc.metadata,
                createdAt: doc.created_at,
                bodyUrl: url,
                body: body
            };
        });

        if (!result.data) {
            return res.status(404).json({ error: 'Document not found' });
        }

        res.setHeader('X-Cache', result.source);
        return res.status(200).json(result.data);

    } catch (err) {
        console.error('[Search Controller] Error fetching document:', err);
        return res.status(500).json({ error: 'Failed to fetch document' });
    }
}

module.exports = {
    searchDocuments,
    getDocument
};
