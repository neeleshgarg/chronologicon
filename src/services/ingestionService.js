const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const redis = require('../config/redis');
const { validateLine } = require('../validators/eventValidator');

const JOB_TTL_SECONDS = 60 * 60; // 1 hour
const BATCH_SIZE = 100;

const jobKey = (jobId) => `ingest:job:${jobId}`;

async function createJob() {
  const jobId = `ingest-job-${uuidv4().slice(0, 13)}`;
  const job = {
    jobId,
    status: 'PENDING',
    processedLines: 0,
    errorLines: 0,
    totalLines: 0,
    errors: [],
    startTime: null,
    endTime: null,
  };
  await redis.set(jobKey(jobId), JSON.stringify(job), 'EX', JOB_TTL_SECONDS);
  return job;
}

async function getJob(jobId) {
  const data = await redis.get(jobKey(jobId));
  return data ? JSON.parse(data) : null;
}

async function saveJob(job) {
  await redis.set(jobKey(job.jobId), JSON.stringify(job), 'EX', JOB_TTL_SECONDS);
}

async function processFile(filePath, jobId) {
  const job = await getJob(jobId);
  if (!job) return;

  job.status = 'PROCESSING';
  job.startTime = new Date().toISOString();

  const lines = fs.readFileSync(filePath, 'utf-8').split(/\r?\n/);
  const seenIds = new Set();
  const batch = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    // Skip header
    if (i === 0 && trimmed.toLowerCase().startsWith('eventid')) continue;

    job.totalLines++;
    const lineNumber = i + 1;
    const result = validateLine(trimmed, lineNumber);

    if (!result.valid) {
      job.errorLines++;
      job.errors.push(result.error);
      continue;
    }

    if (seenIds.has(result.event.event_id)) {
      job.errorLines++;
      job.errors.push(`Line ${lineNumber}: Duplicate event_id within file: '${result.event.event_id}'`);
      continue;
    }

    seenIds.add(result.event.event_id);
    result.event._lineNumber = lineNumber;
    batch.push(result.event);

    if (batch.length >= BATCH_SIZE) {
      await insertBatch(batch, job);
      batch.length = 0;
    }
  }

  if (batch.length > 0) await insertBatch(batch, job);

  job.status = 'COMPLETED';
  job.endTime = new Date().toISOString();
  await saveJob(job);
}

/**
 * Insert a batch by temporarily nulling out parent_event_id to avoid FK
 * ordering issues, then restoring them in a single bulk update.
 */
async function insertBatch(batch, job) {
  const idToLine = new Map(batch.map((e) => [e.event_id, e._lineNumber]));
  const parentMap = new Map(
    batch.filter((e) => e.parent_event_id).map((e) => [e.event_id, e.parent_event_id])
  );

  // Insert all rows with parent_event_id = null to avoid FK constraint ordering issues
  const rows = batch.map((e) => toDbRow({ ...e, parent_event_id: null }));

  try {
    const inserted = await db('historical_events')
      .insert(rows)
      .onConflict('event_id')
      .ignore()
      .returning('event_id');

    const insertedIds = new Set(inserted.map((r) => r.event_id ?? r));
    job.processedLines += insertedIds.size;

    for (const [id, line] of idToLine) {
      if (!insertedIds.has(id)) {
        job.errorLines++;
        job.errors.push(`Line ${line}: event_id already exists in database: '${id}'`);
        parentMap.delete(id); // Don't try to restore parent for skipped rows
      }
    }

    // Bulk restore parent references for successfully inserted rows
    if (parentMap.size > 0) {
      await Promise.all(
        [...parentMap.entries()].map(([eventId, parentId]) =>
          db('historical_events').where('event_id', eventId).update({ parent_event_id: parentId })
        )
      );
    }
  } catch (err) {
    console.error('Batch insert error:', err.message);
    job.errors.push(`Batch insert error: ${err.message}`);
    job.errorLines += batch.length;
  }
}

function toDbRow(event) {
  return {
    event_id: event.event_id,
    event_name: event.event_name,
    description: event.description,
    start_date: event.start_date,
    end_date: event.end_date,
    duration_minutes: event.duration_minutes,
    parent_event_id: event.parent_event_id,
    metadata: JSON.stringify(event.metadata),
  };
}

module.exports = { createJob, getJob, saveJob, processFile };
