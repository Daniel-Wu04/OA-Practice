/**
 * Decides which hub serves each order on one map. A dispatcher is created once
 * per map and then asked about many orders. Its answers follow the same rules
 * as `nearestHub` in routePlanner.js.
 */
class Dispatcher {
  /**
   * @param {{ grid: import('./grid').Grid, hubs: Array<{ id: number, row: number, col: number }> }} map
   */
  constructor(map) {
    this.map = map;
  }

  /**
   * @param {{ row: number, col: number }} cell where the order is delivered
   * @returns {{ hubId: number, distance: number } | null} null when no hub can serve it
   */
  assign(cell) {
    throw new Error('Not implemented');
  }
}

module.exports = { Dispatcher };
