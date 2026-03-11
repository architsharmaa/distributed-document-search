const { Kafka } = require('kafkajs');

const kafka = new Kafka({
    clientId: 'search_ms',
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9094').split(','),
});

const producer = kafka.producer({
    maxMessageBytes: 50000000 // 50MB
});
const consumer = kafka.consumer({ 
    groupId: 'search-ms-pipeline-group',
    maxBytes: 50000000 // 50MB
});

let isProducerConnected = false;

async function connectKafka() {
    await producer.connect();
    isProducerConnected = true;
    console.log('[Kafka] Producer connected');
    
    // Ensure topics exist with replication factor 1 (since we only have 1 broker)
    const admin = kafka.admin();
    await admin.connect();
    
    const existingTopics = await admin.listTopics();
    const topicsToCreate = [
        { topic: 'documents.raw', numPartitions: 1, replicationFactor: 1 },
        { topic: 'documents.tokenized', numPartitions: 1, replicationFactor: 1 },
        { topic: 'documents.processed', numPartitions: 1, replicationFactor: 1 }
    ].filter(t => !existingTopics.includes(t.topic));
    
    if (topicsToCreate.length > 0) {
        await admin.createTopics({
            waitForLeaders: true,
            topics: topicsToCreate,
        });
        console.log(`[Kafka] Created topics: ${topicsToCreate.map(t => t.topic).join(', ')}`);
    }
    
    await admin.disconnect();
}

async function ping() {
    return isProducerConnected; // simplistic check, kafkajs manages reconnections
}

module.exports = {
    kafka,
    producer,
    consumer,
    connectKafka,
    ping
};
