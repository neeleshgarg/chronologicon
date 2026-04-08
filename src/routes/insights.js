const express = require('express');
const { overlappingEvents, temporalGaps, eventInfluence } = require('../controllers/insightController');
const { timeline } = require('../controllers/eventController');

const router = express.Router();

// GET /api/timeline/:rootEventId
router.get('/timeline/:rootEventId', timeline);

// GET /api/insights/overlapping-events
router.get('/insights/overlapping-events', overlappingEvents);

// GET /api/insights/temporal-gaps
router.get('/insights/temporal-gaps', temporalGaps);

// GET /api/insights/event-influence
router.get('/insights/event-influence', eventInfluence);

module.exports = router;
