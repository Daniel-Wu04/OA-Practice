/**
 * Route planning for a single drone.
 *
 * A drone moves one cell north, east, south or west per move. It may fly over
 * open cells and hubs, but never into a no-fly cell or off the map.
 */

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
  throw new Error('Not implemented');
}

/**
 * Finds the hub that a drone at `cell` can reach in the fewest moves.
 *
 * @param {{ grid: import('./grid').Grid, hubs: Array<{ id: number, row: number, col: number }> }} map
 * @param {{ row: number, col: number }} cell
 * @returns {{ hubId: number, distance: number } | null} null when no hub can be reached
 */
function nearestHub(map, cell) {
  throw new Error('Not implemented');
}

module.exports = { planRoute, nearestHub };
