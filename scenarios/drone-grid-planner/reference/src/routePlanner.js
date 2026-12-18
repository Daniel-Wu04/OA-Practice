/**
 * Route planning for a single drone.
 *
 * A drone moves one cell north, east, south or west per move. It may fly over
 * open cells and hubs, but never into a no-fly cell or off the map.
 */
const { cellKey, sameCell } = require('./position');

/**
 * Finds the shortest route from `from` to `to`.
 *
 * @param {{ grid: import('./grid').Grid, hubs: Array<{ id: number, row: number, col: number }> }} map
 * @param {{ row: number, col: number }} from
 * @param {{ row: number, col: number }} to
 * @returns {{ distance: number, path: Array<{ row: number, col: number }> } | null}
 *   `path` runs from `from` to `to`, both included, and `distance` is its number
 *   of moves; null when there is no route.
 */
function planRoute(map, from, to) {
  const { grid } = map;
  if (!grid.isOpen(from) || !grid.isOpen(to)) {
    return null;
  }

  // Breadth-first search from `from`. Each cell remembers the cell it was first
  // reached from. The queue is first-in first-out and neighbours come in N, E, S, W
  // order, so cells are reached in order of distance, and among equally short
  // routes the one whose earliest differing move comes first in that order wins.
  const cameFrom = new Map([[cellKey(from), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (sameCell(current, to)) {
      return buildRoute(cameFrom, to);
    }
    for (const next of grid.neighbours(current)) {
      const key = cellKey(next);
      if (!cameFrom.has(key)) {
        cameFrom.set(key, current);
        queue.push(next);
      }
    }
  }
  return null;
}

/** Follows the `cameFrom` links back from `to` and returns the route in travel order. */
function buildRoute(cameFrom, to) {
  const path = [];
  for (let current = to; current !== null; current = cameFrom.get(cellKey(current))) {
    path.push({ row: current.row, col: current.col });
  }
  path.reverse();
  return { distance: path.length - 1, path };
}

/**
 * Finds the hub that a drone at `cell` can reach in the fewest moves.
 *
 * @param {{ grid: import('./grid').Grid, hubs: Array<{ id: number, row: number, col: number }> }} map
 * @param {{ row: number, col: number }} cell
 * @returns {{ hubId: number, distance: number } | null} null when no hub can be reached
 */
function nearestHub(map, cell) {
  const { grid } = map;
  if (!grid.isOpen(cell)) {
    return null;
  }
  const hubIdByKey = new Map(map.hubs.map((hub) => [cellKey(hub), hub.id]));

  // Breadth-first search one distance ring at a time. The first ring that holds
  // a hub decides the distance; the lowest hub id in that ring wins the tie.
  const seen = new Set([cellKey(cell)]);
  let ring = [cell];
  for (let distance = 0; ring.length > 0; distance++) {
    let bestId = null;
    for (const current of ring) {
      const hubId = hubIdByKey.get(cellKey(current));
      if (hubId !== undefined && (bestId === null || hubId < bestId)) {
        bestId = hubId;
      }
    }
    if (bestId !== null) {
      return { hubId: bestId, distance };
    }

    const nextRing = [];
    for (const current of ring) {
      for (const next of grid.neighbours(current)) {
        const key = cellKey(next);
        if (!seen.has(key)) {
          seen.add(key);
          nextRing.push(next);
        }
      }
    }
    ring = nextRing;
  }
  return null;
}

module.exports = { planRoute, nearestHub };
