/**
 * Cells are plain `{ row, col }` objects. Row 0 is the north edge of a map and
 * column 0 is its west edge.
 */

/** The four moves a drone can make, in the order the planner considers them. */
const DIRECTIONS = Object.freeze([
  Object.freeze({ name: 'N', dRow: -1, dCol: 0 }),
  Object.freeze({ name: 'E', dRow: 0, dCol: 1 }),
  Object.freeze({ name: 'S', dRow: 1, dCol: 0 }),
  Object.freeze({ name: 'W', dRow: 0, dCol: -1 }),
]);

function cell(row, col) {
  return { row, col };
}

function sameCell(a, b) {
  return a.row === b.row && a.col === b.col;
}

/** A string key for storing cells in a Map or Set. */
function cellKey(c) {
  return `${c.row},${c.col}`;
}

/** The cell one move away from `c` in `direction`. */
function step(c, direction) {
  return cell(c.row + direction.dRow, c.col + direction.dCol);
}

/** The name of the move from `a` to the neighbouring cell `b`. */
function directionBetween(a, b) {
  const found = DIRECTIONS.find(
    (direction) => a.row + direction.dRow === b.row && a.col + direction.dCol === b.col,
  );
  if (!found) {
    throw new Error(`Cells ${formatCell(a)} and ${formatCell(b)} are not neighbours`);
  }
  return found.name;
}

/** Parses "row,col" as typed on the command line. */
function parseCell(text) {
  const match = /^\s*(-?\d+)\s*,\s*(-?\d+)\s*$/.exec(text ?? '');
  if (!match) {
    throw new Error(`Expected a cell written as "row,col", got "${text}"`);
  }
  return cell(Number(match[1]), Number(match[2]));
}

function formatCell(c) {
  return `(${c.row}, ${c.col})`;
}

module.exports = {
  DIRECTIONS,
  cell,
  sameCell,
  cellKey,
  step,
  directionBetween,
  parseCell,
  formatCell,
};
