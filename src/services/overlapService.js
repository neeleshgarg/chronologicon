const db = require('../config/database');

/**
 * Returns all distinct pairs of events that overlap in time.
 * Supports optional filtering by a time window.
 */
async function findOverlappingEvents({ startDate, endDate } = {}) {
  const rows = await db('historical_events as a')
    .join('historical_events as b', function () {
      this.on('a.event_id', '<', 'b.event_id') // distinct pairs
        .andOn('a.start_date', '<', 'b.end_date')
        .andOn('b.start_date', '<', 'a.end_date');
    })
    .modify((qb) => {
      if (startDate && endDate) {
        qb.where(function () {
          this.where('a.end_date', '>=', startDate).andWhere('a.start_date', '<=', endDate);
        }).andWhere(function () {
          this.where('b.end_date', '>=', startDate).andWhere('b.start_date', '<=', endDate);
        });
      } else if (startDate) {
        qb.where('a.end_date', '>=', startDate).andWhere('b.end_date', '>=', startDate);
      } else if (endDate) {
        qb.where('a.start_date', '<=', endDate).andWhere('b.start_date', '<=', endDate);
      }
    })
    .select(
      'a.event_id as a_event_id',
      'a.event_name as a_event_name',
      'a.start_date as a_start_date',
      'a.end_date as a_end_date',
      'b.event_id as b_event_id',
      'b.event_name as b_event_name',
      'b.start_date as b_start_date',
      'b.end_date as b_end_date'
    )
    .orderBy('a.start_date', 'asc');

  return rows.map((row) => {
    const overlapStart = Math.max(
      new Date(row.a_start_date).getTime(),
      new Date(row.b_start_date).getTime()
    );
    const overlapEnd = Math.min(
      new Date(row.a_end_date).getTime(),
      new Date(row.b_end_date).getTime()
    );
    const overlapMinutes = Math.max(0, Math.round((overlapEnd - overlapStart) / 60000));

    return {
      overlappingEventPairs: [
        { event_id: row.a_event_id, event_name: row.a_event_name, start_date: row.a_start_date, end_date: row.a_end_date },
        { event_id: row.b_event_id, event_name: row.b_event_name, start_date: row.b_start_date, end_date: row.b_end_date },
      ],
      overlap_duration_minutes: overlapMinutes,
    };
  });
}

module.exports = { findOverlappingEvents };
