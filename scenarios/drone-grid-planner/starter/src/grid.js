const { DIRECTIONS, step } = require('./position');

/** The symbols a map grid is drawn with. */
const SYMBOLS = Object.freeze({
  OPEN: '.',
  NO_FLY: '#',
  HUB: 'H',
});

/**
 * A rectangular grid of map symbols, stored as one string per row.
 * Cells outside the grid count as no-fly.
 */
class Grid {
  /**
   * @param {string[]} rows one string per row, all of the same length
   */
  constructor(rows) {
    if (rows.length === 0) {
      throw new Error('A grid needs at least one row');
    }
    const width = rows[0].length;
    rows.forEach((row, index) => {
      if (row.length !== width) {
        throw new Error(`Grid row ${index} has ${row.length} cells, expected ${width}`);
      }
    });
    this.rows = rows;
    this.width = width;
    this.height = rows.length;
  }

  /** True when `cell` lies on the grid. */
  inBounds({ row, col }) {
    return row >= 0 && row < this.width && col >= 0 && col < this.height;
  }

  /** The symbol at `cell`, or undefined when the cell is off the grid. */
  symbolAt(cell) {
    return this.inBounds(cell) ? this.rows[cell.row][cell.col] : undefined;
  }

  /** True when a drone may fly through `cell`: it is on the grid and not a no-fly cell. */
  isOpen(cell) {
    const symbol = this.symbolAt(cell);
    return symbol !== undefined && symbol !== SYMBOLS.NO_FLY;
  }

  /** The open cells one move away from `cell`, in N, E, S, W order. */
  neighbours(cell) {
    const result = [];
    for (const direction of DIRECTIONS) {
      const next = step(cell, direction);
      if (this.isOpen(next)) {
        result.push(next);
      }
    }
    return result;
  }
}

module.exports = { Grid, SYMBOLS };
