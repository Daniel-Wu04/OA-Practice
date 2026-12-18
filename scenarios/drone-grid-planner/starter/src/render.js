const { directionBetween } = require('./position');

/** The moves along `path` as a string such as "EESN". */
function toMoves(path) {
  let moves = '';
  for (let i = 1; i < path.length; i++) {
    moves += directionBetween(path[i - 1], path[i]);
  }
  return moves;
}

/** The grid of `map` as text, one line per row. */
function renderMap(map) {
  return map.grid.rows.join('\n');
}

/** The grid of `map` with `path` drawn on it: `A` at the start, `B` at the end, `*` between. */
function renderRoute(map, path) {
  const rows = map.grid.rows.map((row) => row.split(''));
  path.forEach((c, index) => {
    let mark = '*';
    if (index === 0) mark = 'A';
    else if (index === path.length - 1) mark = 'B';
    rows[c.row][c.col] = mark;
  });
  return rows.map((row) => row.join('')).join('\n');
}

module.exports = { toMoves, renderMap, renderRoute };
