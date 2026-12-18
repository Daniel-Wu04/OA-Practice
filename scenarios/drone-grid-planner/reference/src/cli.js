/**
 * Command-line entry point.
 *
 *   node src/cli.js show <map>
 *   node src/cli.js route <map> <row,col> <row,col>
 *   node src/cli.js nearest <map> <row,col>
 *   node src/cli.js dispatch <map> <orders>
 *
 * Map and orders files are looked up in data/ unless an absolute path is given.
 */
const { performance } = require('node:perf_hooks');
const { loadMap, loadOrders } = require('./mapLoader');
const { parseCell, formatCell } = require('./position');
const { planRoute, nearestHub } = require('./routePlanner');
const { Dispatcher } = require('./dispatcher');
const { renderMap, renderRoute, toMoves } = require('./render');

const USAGE = `Usage:
  node src/cli.js show <map>
  node src/cli.js route <map> <row,col> <row,col>
  node src/cli.js nearest <map> <row,col>
  node src/cli.js dispatch <map> <orders>`;

function main(args) {
  const [command, ...rest] = args;
  switch (command) {
    case 'show':
      return show(...rest);
    case 'route':
      return route(...rest);
    case 'nearest':
      return nearest(...rest);
    case 'dispatch':
      return dispatch(...rest);
    default:
      console.log(USAGE);
      return command === undefined ? 0 : 1;
  }
}

function show(mapFile) {
  const map = loadMap(requireArg(mapFile, 'map'));
  console.log(`${map.name}: ${map.grid.width} x ${map.grid.height}, ${map.hubs.length} hubs`);
  console.log(renderMap(map));
  return 0;
}

function route(mapFile, fromText, toText) {
  const map = loadMap(requireArg(mapFile, 'map'));
  const from = parseCell(fromText);
  const to = parseCell(toText);

  const result = planRoute(map, from, to);
  if (result === null) {
    console.log(`No route from ${formatCell(from)} to ${formatCell(to)}`);
    return 0;
  }
  console.log(`Distance ${result.distance}, moves ${toMoves(result.path) || '(none)'}`);
  console.log(renderRoute(map, result.path));
  return 0;
}

function nearest(mapFile, cellText) {
  const map = loadMap(requireArg(mapFile, 'map'));
  const cell = parseCell(cellText);

  const result = nearestHub(map, cell);
  if (result === null) {
    console.log(`No hub can reach ${formatCell(cell)}`);
  } else {
    console.log(`Hub ${result.hubId}, ${result.distance} moves away`);
  }
  return 0;
}

function dispatch(mapFile, ordersFile) {
  const map = loadMap(requireArg(mapFile, 'map'));
  const orders = loadOrders(requireArg(ordersFile, 'orders'));

  const started = performance.now();
  const dispatcher = new Dispatcher(map);
  const results = orders.map((order) => dispatcher.assign(order));
  const elapsedMs = performance.now() - started;

  const ordersPerHub = new Map();
  let unserved = 0;
  for (const result of results) {
    if (result === null) unserved++;
    else ordersPerHub.set(result.hubId, (ordersPerHub.get(result.hubId) ?? 0) + 1);
  }

  console.log(`${orders.length} orders on ${map.name} in ${Math.round(elapsedMs)} ms`);
  console.log(`${orders.length - unserved} served by ${ordersPerHub.size} hubs, ${unserved} unserved`);
  const busiest = [...ordersPerHub.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 5);
  for (const [hubId, count] of busiest) {
    console.log(`  hub ${hubId}: ${count} orders`);
  }
  return 0;
}

function requireArg(value, name) {
  if (value === undefined) {
    throw new Error(`Missing <${name}> argument\n${USAGE}`);
  }
  return value;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { main };
