const db = require('../config/database');

/**
 * Returns the full hierarchical timeline for any event.
 * Single recursive query:
 *   - Walks UP to find root
 *   - Walks DOWN to fetch entire tree
 */
async function getTimeline(eventId) {
  const exists = await db('historical_events').where('event_id', eventId).first('event_id');
  if (!exists) return null;

  const result = await db.raw(
    `
    WITH RECURSIVE
    ancestors AS (
      SELECT event_id, parent_event_id, 1 AS depth
      FROM historical_events
      WHERE event_id = ?
      UNION ALL
      SELECT he.event_id, he.parent_event_id, a.depth + 1
      FROM historical_events he
      INNER JOIN ancestors a ON he.event_id = a.parent_event_id
      WHERE a.depth < 100
    ),
    root AS (
      SELECT event_id AS root_id
      FROM ancestors
      WHERE parent_event_id IS NULL
      LIMIT 1
    ),
    event_tree AS (
      SELECT he.event_id, he.event_name, he.description,
             he.start_date, he.end_date, he.duration_minutes,
             he.parent_event_id, 1 AS depth
      FROM historical_events he
      INNER JOIN root r ON he.event_id = r.root_id
      UNION ALL
      SELECT he.event_id, he.event_name, he.description,
             he.start_date, he.end_date, he.duration_minutes,
             he.parent_event_id, et.depth + 1
      FROM historical_events he
      INNER JOIN event_tree et ON he.parent_event_id = et.event_id
      WHERE et.depth < 100
    )
    SELECT et.event_id, et.event_name, et.description,
           et.start_date, et.end_date, et.duration_minutes,
           et.parent_event_id,
           (SELECT root_id FROM root) AS root_id
    FROM event_tree et
    `,
    [eventId]
  );

  const rows = result.rows;
  if (!rows.length) return null;

  const rootId = rows[0].root_id || rows[0].event_id;
  return buildTree(rows, rootId);
}

/**
 * Builds a nested tree in O(n), with children sorted by start_date.
 */
function buildTree(events, rootId) {
  const map = new Map();

  for (const e of events) {
    map.set(e.event_id, {
      event_id: e.event_id,
      event_name: e.event_name,
      description: e.description,
      start_date: e.start_date,
      end_date: e.end_date,
      duration_minutes: e.duration_minutes,
      parent_event_id: e.parent_event_id ?? null,
      children: [],
    });
  }

  let root = null;
  for (const [id, node] of map) {
    if (id === rootId) {
      root = node;
    } else if (node.parent_event_id && map.has(node.parent_event_id)) {
      map.get(node.parent_event_id).children.push(node);
    }
  }

  sortTree(root);
  return root;
}

function sortTree(node) {
  if (!node) return;
  node.children.sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
  for (const child of node.children) sortTree(child);
}

module.exports = { getTimeline };
