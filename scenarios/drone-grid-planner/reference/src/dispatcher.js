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
    const { grid, hubs } = map;
    const cellCount = grid.width * grid.height;

    // For every cell: the hub that serves it (0 = none) and its distance (-1 = unreached).
    this.hubIds = new Int32Array(cellCount);
    this.distances = new Int32Array(cellCount).fill(-1);

    // One breadth-first search that starts from every hub at once. The queue is
    // first-in first-out, so cells are reached in order of distance. Hubs enter
    // the queue in id order, so when two hubs are equally far from a cell, the
    // one with the lower id reaches it first and keeps it.
    const queue = new Int32Array(cellCount);
    let tail = 0;
    for (const hub of hubs) {
      const index = hub.row * grid.width + hub.col;
      this.hubIds[index] = hub.id;
      this.distances[index] = 0;
      queue[tail++] = index;
    }

    for (let head = 0; head < tail; head++) {
      const index = queue[head];
      const row = Math.floor(index / grid.width);
      const col = index - row * grid.width;
      for (const next of grid.neighbours({ row, col })) {
        const nextIndex = next.row * grid.width + next.col;
        if (this.distances[nextIndex] === -1) {
          this.distances[nextIndex] = this.distances[index] + 1;
          this.hubIds[nextIndex] = this.hubIds[index];
          queue[tail++] = nextIndex;
        }
      }
    }
  }

  /**
   * @param {{ row: number, col: number }} cell where the order is delivered
   * @returns {{ hubId: number, distance: number } | null} null when no hub can serve it
   */
  assign(cell) {
    const { grid } = this.map;
    if (!grid.isOpen(cell)) {
      return null;
    }
    const index = cell.row * grid.width + cell.col;
    if (this.distances[index] === -1) {
      return null;
    }
    return { hubId: this.hubIds[index], distance: this.distances[index] };
  }
}

module.exports = { Dispatcher };
