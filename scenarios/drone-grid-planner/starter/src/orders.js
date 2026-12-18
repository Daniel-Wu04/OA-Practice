/**
 * Parses the text of an orders file: one order per line, written as
 * `<order-id> <row> <col>`. Blank lines and lines starting with `#` are skipped.
 *
 * @param {string} text
 * @returns {Array<{ id: string, row: number, col: number }>}
 */
function parseOrders(text) {
  const orders = [];
  text.split('\n').forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) return;

    const parts = line.split(/\s+/);
    if (parts.length !== 3 || !isInteger(parts[1]) || !isInteger(parts[2])) {
      throw new Error(`Orders line ${index + 1} should be "<id> <row> <col>", got "${line}"`);
    }
    const [id, row, col] = parts;
    orders.push({ id, row: Number(row), col: Number(col) });
  });
  return orders;
}

function isInteger(text) {
  return /^-?\d+$/.test(text);
}

module.exports = { parseOrders };
