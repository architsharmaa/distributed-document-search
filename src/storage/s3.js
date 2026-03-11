const fs = require('fs');
const path = require('path');
const { promisify } = require('util');

const writeFileAsync = promisify(fs.writeFile);
const unlinkAsync = promisify(fs.unlink);
const mkdirAsync = promisify(fs.mkdir);

const STORAGE_DIR = path.join(__dirname, '..', '..', 'local_storage');

async function uploadRawDocument(key, body, contentType = 'application/octet-stream') {
    const filePath = path.join(STORAGE_DIR, key);
    const dir = path.dirname(filePath);
    
    // Ensure directory exists
    await mkdirAsync(dir, { recursive: true });
    
    // Write file
    await writeFileAsync(filePath, body);
    return true;
}

async function getDocumentDownloadUrl(key, expiresIn = 3600) {
    // For local mocking, we'll just return the simulated local path or a mock URL
    return `file://${path.join(STORAGE_DIR, key)}`;
}

async function deleteRawDocument(key) {
    const filePath = path.join(STORAGE_DIR, key);
    try {
        await unlinkAsync(filePath);
        return true;
    } catch (err) {
        if (err.code === 'ENOENT') {
            return false; // File didn't exist anyway
        }
        throw err;
    }
}

async function getRawDocumentContent(key) {
    const filePath = path.join(STORAGE_DIR, key);
    return await promisify(fs.readFile)(filePath, 'utf-8');
}

module.exports = {
    uploadRawDocument,
    getDocumentDownloadUrl,
    deleteRawDocument,
    getRawDocumentContent
};

async function initBucket() {
    try {
        await mkdirAsync(STORAGE_DIR, { recursive: true });
        console.log(`[Storage] Initialized local storage directory: ${STORAGE_DIR}`);
    } catch (err) {
        console.error('[Storage] Failed to initialize local storage directory', err);
    }
}

module.exports.initBucket = initBucket;
