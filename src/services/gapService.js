const db = require('../config/database');

async function findLargestGap(startDate, endDate) {
  const rangeStart = new Date(startDate);
  const rangeEnd = new Date(endDate);

  const events = await db('historical_events')
    .where('end_date', '>', startDate)
    .where('start_date', '<', endDate)
    .orderBy('start_date', 'asc')
    .select('event_id', 'event_name', 'start_date', 'end_date');

  if (!events.length) {
    return {
      largestGap: {
        startOfGap: rangeStart.toISOString(),
        endOfGap: rangeEnd.toISOString(),
        durationMinutes: minutes(rangeEnd - rangeStart),
        precedingEvent: null,
        succeedingEvent: null,
      },
      message: 'No events found in range — entire range is a gap.',
    };
  }
  console.log(`events: ${JSON.stringify(events)}`)
  // Merge overlapping intervals
  const merged = [];
  for (const e of events) {
    const start = new Date(Math.max(new Date(e.start_date), rangeStart));
    const end = new Date(Math.min(new Date(e.end_date), rangeEnd));
    if (!merged.length || start > merged[merged.length - 1].end) {
      merged.push({ start, end, first: e, last: e });
    } else {
      const last = merged[merged.length - 1];
      if (end > last.end) { last.end = end; last.last = e; }
    }
  }

  console.log(`merged array ${JSON.stringify(merged)}`)

  // Find largest gap
  let maxGap = 0;
  let result = null;

  const checkGap = (gapStart, gapEnd, prev, next) => {
    const gap = gapEnd - gapStart;
    if (gap > maxGap) {
      maxGap = gap;
      result = {
        startOfGap: gapStart.toISOString(),
        endOfGap: gapEnd.toISOString(),
        durationMinutes: minutes(gap),
        precedingEvent: prev ? { event_id: prev.event_id, event_name: prev.event_name, end_date: prev.end_date } : null,
        succeedingEvent: next ? { event_id: next.event_id, event_name: next.event_name, start_date: next.start_date } : null,
      };
    }
  };

  checkGap(rangeStart, merged[0].start, null, merged[0].first);
  for (let i = 1; i < merged.length; i++) {
    checkGap(merged[i - 1].end, merged[i].start, merged[i - 1].last, merged[i].first);
  }
  checkGap(merged[merged.length - 1].end, rangeEnd, merged[merged.length - 1].last, null);

  if (!result || result.durationMinutes <= 0) {
    return {
      largestGap: null,
      message: 'No significant temporal gaps found within the specified range.',
    };
  }

  return { largestGap: result, message: 'Largest temporal gap identified.' };
}

function minutes(ms) {
  return Math.round(ms / 60000);
}

module.exports = { findLargestGap };
