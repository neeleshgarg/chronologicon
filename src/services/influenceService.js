const db = require('../config/database');

class MinHeap {
  constructor() { this.heap = []; }

  push(item) {
    this.heap.push(item);
    this._bubbleUp(this.heap.length - 1);
  }

  pop() {
    if (!this.heap.length) return null;
    const min = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length) { this.heap[0] = last; this._sinkDown(0); }
    return min;
  }

  get size() { return this.heap.length; }

  _bubbleUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.heap[parent].cost <= this.heap[i].cost) break;
      [this.heap[parent], this.heap[i]] = [this.heap[i], this.heap[parent]];
      i = parent;
    }
  }

  _sinkDown(i) {
    const n = this.heap.length;
    while (true) {
      let min = i;
      const l = 2 * i + 1, r = 2 * i + 2;
      if (l < n && this.heap[l].cost < this.heap[min].cost) min = l;
      if (r < n && this.heap[r].cost < this.heap[min].cost) min = r;
      if (min === i) break;
      [this.heap[min], this.heap[i]] = [this.heap[i], this.heap[min]];
      i = min;
    }
  }
}

async function findShortestPath(sourceId, targetId) {
  const [source, target] = await Promise.all([getEvent(sourceId), getEvent(targetId)]);
  if (!source || !target) return null;

  const dist = new Map();
  const prev = new Map();
  const visited = new Set();
  const cache = new Map([[sourceId, source], [targetId, target]]);

  dist.set(sourceId, source.duration_minutes);
  const pq = new MinHeap();
  pq.push({ id: sourceId, cost: source.duration_minutes });

  while (pq.size) {
    const { id: current, cost } = pq.pop();
    if (visited.has(current)) continue;
    visited.add(current);
    if (current === targetId) break;

    const currEvent = cache.get(current) || await getEvent(current);
    cache.set(current, currEvent);

    const neighbors = await getNeighbors(current, currEvent.parent_event_id);
    for (const neighborId of neighbors) {
      if (visited.has(neighborId)) continue;
      const neighbor = cache.get(neighborId) || await getEvent(neighborId);
      if (!neighbor) continue;
      cache.set(neighborId, neighbor);
      const newCost = cost + neighbor.duration_minutes;
      if (newCost < (dist.get(neighborId) ?? Infinity)) {
        dist.set(neighborId, newCost);
        prev.set(neighborId, current);
        pq.push({ id: neighborId, cost: newCost });
      }
    }
  }

  if (!dist.has(targetId)) {
    return {
      sourceEventId: sourceId,
      targetEventId: targetId,
      shortestPath: [],
      totalDurationMinutes: 0,
      message: 'No temporal path found from source to target event.',
    };
  }

  const path = [];
  let curr = targetId;
  while (curr) { path.unshift(curr); curr = prev.get(curr); }

  return {
    sourceEventId: sourceId,
    targetEventId: targetId,
    shortestPath: path.map((id) => {
      const e = cache.get(id);
      return { event_id: e.event_id, event_name: e.event_name, duration_minutes: e.duration_minutes };
    }),
    totalDurationMinutes: dist.get(targetId),
    message: 'Shortest temporal path found from source to target event.',
  };
}

async function getEvent(id) {
  const rows = await db('historical_events')
    .select('event_id', 'event_name', 'duration_minutes', 'parent_event_id')
    .where('event_id', id)
    .limit(1);
  return rows[0] || null;
}

async function getNeighbors(eventId, parentId) {
  const neighbors = parentId ? [parentId] : [];
  const children = await db('historical_events').select('event_id').where('parent_event_id', eventId);
  for (const c of children) neighbors.push(c.event_id);
  return neighbors;
}

module.exports = { findShortestPath };
