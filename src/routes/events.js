const express = require('express');
const multer = require('multer');
const path = require('path');
const { ingest, ingestionStatus, timeline, search } = require('../controllers/eventController');

const router = express.Router();

// Configure multer for file uploads
const upload = multer({
  dest: path.join(__dirname, '../../uploads/'),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB max
});

// POST /api/events/ingest
router.post('/ingest', upload.single('file'), ingest);

// GET /api/events/ingestion-status/:jobId
router.get('/ingestion-status/:jobId', ingestionStatus);

// GET /api/events/search
router.get('/search', search);

// GET /api/timeline/:rootEventId (mounted under /api/events but we need /api/timeline)
// This will be handled separately — see index.js

module.exports = router;
