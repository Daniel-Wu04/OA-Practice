const { Grid, SYMBOLS } = require('./grid');

const HEADER_END = '---';
const KNOWN_SYMBOLS = new Set(Object.values(SYMBOLS));

/**
 * Parses the text of a map file.
 *
 *   name: Harbor District
 *   size: 12x7            <- width x height
 *   ---
 *   H..#......#.          <- exactly `height` rows of `width` symbols
 *   ...
 *
 * Hubs are numbered 1, 2, 3, ... in reading order: left to right along each
 * row, rows from top to bottom.
 *
 * @param {string} text
 * @returns {{ name: string, grid: Grid, hubs: Array<{ id: number, row: number, col: number }> }}
 */
function parseMap(text) {
  const lines = text.split('\n').map((line) => line.trimEnd());
  const headerEnd = lines.indexOf(HEADER_END);
  if (headerEnd === -1) {
    throw new Error(`Map has no "${HEADER_END}" line after its header`);
  }

  const header = parseHeader(lines.slice(0, headerEnd));
  const { width, height } = parseSize(header.size);

  const rows = lines.slice(headerEnd + 1);
  while (rows.length > 0 && rows[rows.length - 1] === '') {
    rows.pop();
  }
  if (rows.length !== height) {
    throw new Error(`Map declares ${height} rows but has ${rows.length}`);
  }
  rows.forEach((row, index) => {
    if (row.length !== width) {
      throw new Error(`Map row ${index} has ${row.length} cells, expected ${width}`);
    }
    for (const symbol of row) {
      if (!KNOWN_SYMBOLS.has(symbol)) {
        throw new Error(`Map row ${index} contains unknown symbol "${symbol}"`);
      }
    }
  });

  return {
    name: header.name ?? 'Untitled',
    grid: new Grid(rows),
    hubs: findHubs(rows),
  };
}

/** Reads `key: value` lines. Blank lines are skipped. */
function parseHeader(lines) {
  const header = {};
  for (const line of lines) {
    if (line.trim() === '') continue;
    const colon = line.indexOf(':');
    if (colon === -1) {
      throw new Error(`Map header line "${line}" is not "key: value"`);
    }
    header[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return header;
}

/** Reads a size such as "12x7" (width x height). */
function parseSize(text) {
  const match = /^(\d+)x(\d+)$/.exec(text ?? '');
  if (!match) {
    throw new Error(`Map size must look like "12x7" (width x height), got "${text}"`);
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 1 || height < 1) {
    throw new Error(`Map size must be at least 1x1, got "${text}"`);
  }
  return { width, height };
}

function findHubs(rows) {
  const hubs = [];
  rows.forEach((row, rowIndex) => {
    for (let col = row.indexOf(SYMBOLS.HUB); col !== -1; col = row.indexOf(SYMBOLS.HUB, col + 1)) {
      hubs.push({ id: hubs.length + 1, row: rowIndex, col });
    }
  });
  return hubs;
}

module.exports = { parseMap };
