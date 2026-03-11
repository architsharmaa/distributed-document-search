const { publishTextProcessed, TOPIC_TEXT_PROCESSED } = require('../messaging/producer');
const { client: esClient } = require('../db/elasticsearch');
const { Kafka } = require('kafkajs');

const kafkaIndexProcessor = new Kafka({
    clientId: 'search_ms_indexer',
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9094').split(','),
});
const indexConsumer = kafkaIndexProcessor.consumer({ groupId: 'search-ms-indexer-group' });

/**
 * Consumes processed text and indexes it in Elasticsearch.
 */
async function startIndexWorker() {
    await indexConsumer.connect();
    await indexConsumer.subscribe({ topic: TOPIC_TEXT_PROCESSED, fromBeginning: true });

    await indexConsumer.run({
        eachMessage: async ({ topic, partition, message }) => {
            const data = JSON.parse(message.value.toString());
            console.log(`[Worker Indexing] Indexing doc ${data.documentId} into Elasticsearch`);
            
            try {
                await esClient.index({
                    index: 'documents',
                    id: data.documentId, // Use the same document ID for UPSERT logic
                    document: {
                        id: data.documentId,
                        tenantId: data.tenantId,
                        title: data.title,
                        content: data.content,
                        createdAt: new Date().toISOString()
                    }
                });
                console.log(`[Worker Indexing] Successfully indexed doc ${data.documentId}`);
            } catch (err) {
                console.error(`[Worker Indexing] Error indexing document:`, err);
            }
        },
    });
}

module.exports = startIndexWorker;
