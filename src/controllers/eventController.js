const fs = require('fs');
const path = require('path');
const { createJob, getJob, processFile, saveJob } = require('../services/ingestionService');
const { getTimeline } = require('../services/timelineService');
const { searchEvents } = require('../services/searchService');
const { isUUID } = require('../validators/eventValidator');

async function ingest(req, res) {
  try {
    let filePath;

    if (req.file) {
      // Multipart file upload
      filePath = req.file.path;
    } else if (req.body.filePath) {
      // JSON body with server file path
      filePath = path.resolve(req.body.filePath);
    } else {
      return res.status(400).json({ error: 'No file provided. Send a file or filePath.' });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(400).json({ error: `File not found at path: ${filePath}` });
    }

    const job = await createJob();

    // Process asynchronously
    processFile(filePath, job.jobId).catch(async (err) => {
      console.error(`Ingestion job ${job.jobId} failed:`, err);
      const j = await getJob(job.jobId);
      if (j) {
        j.status = 'FAILED';
        j.endTime = new Date().toISOString();
        j.errors.push(`Fatal error: ${err.message}`);
        await saveJob(j);
      }
    });

    return res.status(202).json({
      status: 'Ingestion initiated',
      jobId: job.jobId,
      message: `Check /api/events/ingestion-status/${job.jobId} for updates.`,
    });
  } catch (err) {
    console.error('Ingest error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function ingestionStatus(req, res) {
  const { jobId } = req.params;
  const job = getJob(jobId);

  if (!job) {
    return res.status(404).json({ error: 'Ingestion job not found' });
  }

  return res.json(job);
}

async function timeline(req, res) {
  const { rootEventId } = req.params;

  if (!isUUID(rootEventId)) {
    return res.status(400).json({ error: 'Invalid UUID format for rootEventId' });
  }

  try {
    const tree = await getTimeline(rootEventId);
    if (!tree) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.json(tree);
  } catch (err) {
    console.error('Timeline error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function search(req, res) {
  try {
    const result = await searchEvents(req.query);
    return res.json(result);
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { ingest, ingestionStatus, timeline, search };
