const { consumer } = require('../messaging/kafka');
const { publishTextProcessed, TOPIC_TOKENIZED } = require('../messaging/producer');

/**
 * Consumes tokenized documents and performs linguistic processing 
 * (e.g. lemmatization, stemming), outputting a processed normalized string.
 */
async function startTextProcessingWorker() {
    // Note: To avoid consumer group conflicts in a single app for this demo, 
    // we should ideally use different consumer instances or groups.
    // However, kafkajs allows multiple subscriptions on the same consumer.
    
    // For simplicity of this architecture implementation, we assume `consumer` 
    // is shared but we subscribe to multiple topics and route by topic.
    // In a real environment, each worker would be its own autonomous process.
    
    await consumer.subscribe({ topic: TOPIC_TOKENIZED, fromBeginning: true });

    // Since we handle both in one Node process for this simulation, 
    // we will merge the eachMessage handlers in a central place if needed,
    // or we define separate consumer instances. 
    // Wait, let's create a dedicated consumer for text processing to be safe.
}

// Rewriting slightly for autonomous instances:
const { Kafka } = require('kafkajs');
const kafkaTextProcessor = new Kafka({
    clientId: 'search_ms_processor',
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9094').split(','),
});
const textConsumer = kafkaTextProcessor.consumer({ groupId: 'search-ms-text-group' });

async function runStandaloneTextProcessor() {
    await textConsumer.connect();
    await textConsumer.subscribe({ topic: TOPIC_TOKENIZED, fromBeginning: true });

    await textConsumer.run({
        eachMessage: async ({ topic, partition, message }) => {
            const data = JSON.parse(message.value.toString());
            console.log(`[Worker TextProcessing] Processing doc ${data.documentId}`);
            
            try {
                // Text Processing Logic (Simulated Stemming / Lowercasing)
                const processedContent = data.tokens.map(t => t.toLowerCase()).join(' ');
                
                await publishTextProcessed(data.tenantId, data.documentId, data.title, processedContent);
            } catch (err) {
                console.error(`[Worker TextProcessing] Error:`, err);
            }
        },
    });
}

module.exports = runStandaloneTextProcessor;
