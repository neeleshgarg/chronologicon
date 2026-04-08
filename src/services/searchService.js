const db = require('../config/database');

const ALLOWED_SORT_FIELDS = ['start_date', 'end_date', 'event_name', 'duration_minutes'];

/**
 * Searches events with optional filtering, pagination, and sorting.
 */
async function searchEvents({ name, start_date_after, end_date_before, sortBy, sortOrder, page, limit }) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
  const offset = (pageNum - 1) * limitNum;

  const sort = ALLOWED_SORT_FIELDS.includes(sortBy) ? sortBy : 'start_date';
  const order = sortOrder === 'desc' ? 'desc' : 'asc';

  let query = db('historical_events');
  let countQuery = db('historical_events');

  // Apply filters
  if (name) {
    query = query.whereRaw('LOWER(event_name) LIKE ?', [`%${name.toLowerCase()}%`]);
    countQuery = countQuery.whereRaw('LOWER(event_name) LIKE ?', [`%${name.toLowerCase()}%`]);
  }

  if (start_date_after) {
    query = query.where('start_date', '>', start_date_after);
    countQuery = countQuery.where('start_date', '>', start_date_after);
  }

  if (end_date_before) {
    query = query.where('end_date', '<', end_date_before);
    countQuery = countQuery.where('end_date', '<', end_date_before);
  }

  const [{ count }] = await countQuery.count('* as count');
  const totalEvents = parseInt(count, 10);

  const events = await query
    .select('event_id', 'event_name')
    .orderBy(sort, order)
    .limit(limitNum)
    .offset(offset);

  return {
    totalEvents,
    page: pageNum,
    limit: limitNum,
    events,
  };
}

module.exports = { searchEvents };
