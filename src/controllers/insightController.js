const { findOverlappingEvents } = require('../services/overlapService');
const { findLargestGap } = require('../services/gapService');
const { findShortestPath } = require('../services/influenceService');
const { isUUID } = require('../validators/eventValidator');

async function overlappingEvents(req, res) {
  try {
    const { startDate, endDate } = req.query;
    const result = await findOverlappingEvents({ startDate, endDate });
    return res.json(result);
  } catch (err) {
    console.error('Overlap error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function temporalGaps(req, res) {
  const { startDate, endDate } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({
      error: 'Missing required query parameters: startDate and endDate',
    });
  }

  if (isNaN(new Date(startDate).getTime()) || isNaN(new Date(endDate).getTime())) {
    return res.status(400).json({ error: 'Invalid date format. Use ISO 8601.' });
  }

  try {
    const result = await findLargestGap(startDate, endDate);
    return res.json(result);
  } catch (err) {
    console.error('Gap analysis error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function eventInfluence(req, res) {
  const { sourceEventId, targetEventId } = req.query;

  if (!sourceEventId || !targetEventId) {
    return res.status(400).json({
      error: 'Missing required query parameters: sourceEventId and targetEventId',
    });
  }

  if (!isUUID(sourceEventId) || !isUUID(targetEventId)) {
    return res.status(400).json({ error: 'Invalid UUID format for sourceEventId or targetEventId' });
  }

  try {
    const result = await findShortestPath(sourceEventId, targetEventId);
    if (!result) {
      return res.status(404).json({ error: 'One or both events not found' });
    }
    return res.json(result);
  } catch (err) {
    console.error('Influence error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { overlappingEvents, temporalGaps, eventInfluence };
