const { performance } = require('node:perf_hooks');
const { loadMap, loadOrders, Dispatcher } = require('../src');

/**
 * Creates a dispatcher for `map` and assigns every order, failing as soon as
 * `limitMs` is used up. Creating the dispatcher counts towards the limit.
 * Jest cannot stop a synchronous test that runs too long, so the limit is
 * checked between orders.
 */
function assignWithin(map, orders, limitMs) {
  const deadline = performance.now() + limitMs;
  const dispatcher = new Dispatcher(map);
  const results = [];
  for (const order of orders) {
    if (performance.now() > deadline) {
      throw new Error(`Time limit of ${limitMs} ms used up after ${results.length} of ${orders.length} orders`);
    }
    results.push(dispatcher.assign(order));
  }
  if (performance.now() > deadline) {
    throw new Error(`Time limit of ${limitMs} ms used up after all ${orders.length} orders`);
  }
  return results;
}

function summarize(results) {
  const served = results.filter((result) => result !== null);
  return {
    served: served.length,
    unserved: results.length - served.length,
    totalDistance: served.reduce((sum, result) => sum + result.distance, 0),
    hubIdTotal: served.reduce((sum, result) => sum + result.hubId, 0),
  };
}

let harbor;
let town;
let townOrders;
let metro;
let metroOrders;

beforeAll(() => {
  harbor = loadMap('harbor.map');
  town = loadMap('town.map');
  townOrders = loadOrders('town.orders');
  metro = loadMap('metro.map');
  metroOrders = loadOrders('metro.orders');
});

describe('Dispatcher', () => {
  test('assigns every cell of the harbor map to its nearest hub', () => {
    const dispatcher = new Dispatcher(harbor);
    const hubLines = [];
    const distanceLines = [];
    for (let row = 0; row < harbor.grid.height; row++) {
      let hubLine = '';
      let distanceLine = '';
      for (let col = 0; col < harbor.grid.width; col++) {
        const result = dispatcher.assign({ row, col });
        if (result === null) {
          // "#" for a no-fly cell, "?" for an open cell that no hub can reach.
          const mark = harbor.grid.rows[row][col] === '#' ? '#' : '?';
          hubLine += mark;
          distanceLine += mark;
        } else {
          hubLine += result.hubId;
          distanceLine += result.distance;
        }
      }
      hubLines.push(hubLine);
      distanceLines.push(distanceLine);
    }

    expect(hubLines).toEqual([
      '111#122222#2',
      '1#1#1####2#2',
      '1#111#222222',
      '1###1#2##222',
      '111#222#22##',
      '1#1###3#2#??',
      '111#333#2#??',
    ]);
    expect(distanceLines).toEqual([
      '012#876543#5',
      '1#3#7####2#4',
      '2#456#210123',
      '3###7#3##234',
      '456#654#43##',
      '5#7###3#5#??',
      '678#012#6#??',
    ]);
  });

  test('serves 2,000 orders on the town map within 1 second', () => {
    const results = assignWithin(town, townOrders, 1000);

    expect(summarize(results)).toEqual({
      served: 1845,
      unserved: 155,
      totalDistance: 28749,
      hubIdTotal: 14625,
    });
    expect(results.slice(0, 5)).toEqual([
      { hubId: 6, distance: 28 },
      { hubId: 8, distance: 14 },
      { hubId: 5, distance: 5 },
      { hubId: 6, distance: 24 },
      { hubId: 15, distance: 2 },
    ]);
  }, 5000);

  test('serves 20,000 orders on the metro map within 2 seconds', () => {
    const results = assignWithin(metro, metroOrders, 2000);

    expect(summarize(results)).toEqual({
      served: 18020,
      unserved: 1980,
      totalDistance: 2885663,
      hubIdTotal: 1484557,
    });
    expect(results.slice(0, 5)).toEqual([
      { hubId: 38, distance: 39 },
      { hubId: 144, distance: 207 },
      { hubId: 144, distance: 251 },
      { hubId: 144, distance: 387 },
      { hubId: 144, distance: 123 },
    ]);
  }, 10000);
});
