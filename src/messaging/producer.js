const { producer } = require('./kafka');

const TOPIC_RAW_DOCUMENT = 'documents.raw';
const TOPIC_TOKENIZED = 'documents.tokenized';
const TOPIC_TEXT_PROCESSED = 'documents.processed';

/**
 * Publishes an event indicating a new or updated document is ready for tokenisation.
 */
async function publishDocumentUploaded(tenantId, documentId, title, s3Key) {
    await producer.send({
        topic: TOPIC_RAW_DOCUMENT,
        messages: [
            {
                key: tenantId, // Using tenantId as partition key ensures ordering per tenant
                value: JSON.stringify({
                    tenantId,
                    documentId,
                    title,
                    s3Key,
                    timestamp: new Date().toISOString()
                })
            }
        ]
    });
}

/**
 * Used by Tokenisation Worker
 */
async function publishTokenized(tenantId, documentId, title, tokens) {
    await producer.send({
        topic: TOPIC_TOKENIZED,
        messages: [
            {
                key: tenantId,
                value: JSON.stringify({ tenantId, documentId, title, tokens })
            }
        ]
    });
}

/**
 * Used by Text Processing Worker
 */
async function publishTextProcessed(tenantId, documentId, title, content) {
    await producer.send({
        topic: TOPIC_TEXT_PROCESSED,
        messages: [
            {
                key: tenantId,
                value: JSON.stringify({ tenantId, documentId, title, content })
            }
        ]
    });
}

module.exports = {
    publishDocumentUploaded,
    publishTokenized,
    publishTextProcessed,
    TOPIC_RAW_DOCUMENT,
    TOPIC_TOKENIZED,
    TOPIC_TEXT_PROCESSED
};
