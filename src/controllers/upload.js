const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { queryWithTenant } = require('../db/postgres');
const { uploadRawDocument, deleteRawDocument } = require('../storage/s3');
const { publishDocumentUploaded } = require('../messaging/producer');
const { invalidateTenant } = require('../cache/index');
const { client: esClient } = require('../db/elasticsearch');

const fs = require('fs');
const { promisify } = require('util');
const readFileAsync = promisify(fs.readFile);

/**
 * Write Path: Index a new document (from Multipart File)
 * POST /documents
 */
async function uploadDocument(req, res) {
    const tenantId = req.tenantId;
    const { title, tags, metadata } = req.body;
    const file = req.file;

    if (!title || !file) {
        return res.status(400).json({ error: 'title and file are required' });
    }

    const documentId = uuidv4();
    const s3Key = `${tenantId}/${documentId}${path.extname(file.originalname) || '.txt'}`;

    try {
        console.log(`[Upload] Starting file upload for tenant ${tenantId}, doc ${documentId}.`);
        
        // 1. Read file content (In a massive scale system, we'd stream directly to storage)
        const fileContent = await readFileAsync(file.path, 'utf-8');

        // 2. Upload to storage layer (Local/S3)
        await uploadRawDocument(s3Key, fileContent, file.mimetype);
        
        // Cleanup temp file
        fs.unlink(file.path, () => {});

        // 3. Persist metadata to PostgreSQL
        const tagList = tags ? tags.split(',').map(t => t.trim()) : [];
        const metaObj = metadata ? JSON.parse(metadata) : {};
        const combinedMetadata = { ...metaObj, tags: tagList };
        
        await queryWithTenant(tenantId, `
            INSERT INTO documents (id, tenant_id, title, metadata, s3_key)
            VALUES ($1, $2, $3, $4, $5)
        `, [documentId, tenantId, title, combinedMetadata, s3Key]);

        // 4. Publish to Kafka
        await publishDocumentUploaded(tenantId, documentId, title, s3Key);

        // 5. Invalidate Cache
        await invalidateTenant(tenantId);

        return res.status(201).json({
            id: documentId,
            title,
            createdAt: new Date().toISOString()
        });
    } catch (err) {
        console.error('[Upload Controller] Failed to upload document:', err);
        return res.status(500).json({ error: 'Internal server error while uploading document' });
    }
}


/**
 * Remove a document
 * DELETE /documents/:id
 */
async function deleteDocument(req, res) {
    const tenantId = req.tenantId;
    const documentId = req.params.id;

    try {
        // 1. Delete from PostgreSQL (Source of Truth)
        const result = await queryWithTenant(tenantId, `
            DELETE FROM documents WHERE id = $1 RETURNING s3_key
        `, [documentId]);

        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Document not found' });
        }

        const s3Key = result.rows[0].s3_key;

        // 2. Delete from Document Store (S3/LocalStorage)
        await deleteRawDocument(s3Key);

        // 3. Delete from Elasticsearch
        try {
            await esClient.delete({
                index: 'documents',
                id: documentId
            });
        } catch (esErr) {
            console.warn('[Delete] Document not found in Elasticsearch during cleanup:', esErr.message);
        }

        // 4. Invalidate Cache
        await invalidateTenant(tenantId);

        return res.status(204).send();
    } catch (err) {
        console.error('[Upload Controller] Failed to delete document:', err);
        return res.status(500).json({ error: 'Internal server error deleting document' });
    }
}

module.exports = {
    uploadDocument,
    deleteDocument
};
