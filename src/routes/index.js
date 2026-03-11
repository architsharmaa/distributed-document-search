const express = require('express');
const router = express.Router();

const upload = require('../middleware/multer');
const { uploadDocument, deleteDocument } = require('../controllers/upload');
const { searchDocuments, getDocument } = require('../controllers/search');
const { healthCheck } = require('../controllers/health');
const rateLimiter = require('../middleware/rateLimiter');
const tenantMiddleware = require('../middleware/tenant');

// Public endpoints (no tenant logic)
router.get('/health', healthCheck);

// All subsequent routes require Tenant ID
router.use(tenantMiddleware);

// Write Path (using multipart)
router.post('/documents', upload.single('file'), uploadDocument);
router.delete('/documents/:id', deleteDocument);

// Read Path (Rate Limited)
router.get('/search', rateLimiter, searchDocuments);
router.get('/documents/:id', rateLimiter, getDocument);

module.exports = router;
