const fs = require('node:fs');
const path = require('node:path');
const { parseMap } = require('./mapParser');
const { parseOrders } = require('./orders');

const DATA_DIR = path.join(__dirname, '..', 'data');

/** File names are looked up in data/ unless an absolute path is given. */
function resolveDataFile(fileName) {
  return path.isAbsolute(fileName) ? fileName : path.join(DATA_DIR, fileName);
}

/** Loads and parses a map file, e.g. `loadMap('harbor.map')`. */
function loadMap(fileName) {
  return parseMap(fs.readFileSync(resolveDataFile(fileName), 'utf8'));
}

/** Loads and parses an orders file, e.g. `loadOrders('town.orders')`. */
function loadOrders(fileName) {
  return parseOrders(fs.readFileSync(resolveDataFile(fileName), 'utf8'));
}

module.exports = { DATA_DIR, loadMap, loadOrders };
