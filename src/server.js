require('dotenv').config();
const app = require('./app');
const { connectKafka } = require('./messaging/kafka');
const { initIndices } = require('./db/elasticsearch');
const { initBucket } = require('./storage/s3');
const startTokenisationWorker = require('./workers/tokenisationWorker');
const textProcessingWorker = require('./workers/textProcessingWorker');
const indexWorker = require('./workers/indexWorker');

const PORT = process.env.PORT || 3000;

async function startServer() {
    try {
        console.log('[search_ms] Initializing dependencies...');
        
        await initIndices();
        await connectKafka();
        await initBucket();
        
        // Start background workers (In production, these would be separate containers)
        await startTokenisationWorker();
        await textProcessingWorker();
        await indexWorker();

        app.listen(PORT, () => {
            console.log(`[search_ms] Server listening on port ${PORT}`);
        });

    } catch (err) {
        console.error('[search_ms] Failed to start server:', err);
        process.exit(1);
    }
}

startServer();
