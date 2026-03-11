const { consumer } = require('../messaging/kafka');
const { publishTokenized, TOPIC_RAW_DOCUMENT } = require('../messaging/producer');
const { getDocumentDownloadUrl } = require('../storage/s3');
const https = require('https');

const fs = require('fs');
const { promisify } = require('util');
const readFileAsync = promisify(fs.readFile);

/**
 * Consumes raw documents, fetches their content from local storage, 
 * tokenises the text, and passes it to the next queue.
 */
async function startTokenisationWorker() {
    await consumer.connect();
    await consumer.subscribe({ topic: TOPIC_RAW_DOCUMENT, fromBeginning: true });

    await consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
            const data = JSON.parse(message.value.toString());
            console.log(`[Worker Tokenisation] Processing doc ${data.documentId} for tenant ${data.tenantId}`);
            
            try {
                // Fetch raw body from local storage simulated URL (file://...)
                const fileUrl = await getDocumentDownloadUrl(data.s3Key);
                const filePath = fileUrl.replace('file://', '');
                const rawBody = await readFileAsync(filePath, 'utf-8');

                // Tokenisation Logic (Simulated)
                // In reality, this would split text, remove stop words, etc.
                const words = rawBody.split(/\W+/).filter(w => w.length > 0);
                
                await publishTokenized(data.tenantId, data.documentId, data.title, words);
                console.log(`[Worker Tokenisation] Tokenised doc ${data.documentId}: ${words.length} tokens.`);
            } catch (err) {
                console.error(`[Worker Tokenisation] Failed processing doc ${data.documentId}:`, err);
            }
        },
    });
}

module.exports = startTokenisationWorker;
