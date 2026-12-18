const { loadMap, parseMap, planRoute, nearestHub, Dispatcher } = require('../src');

/** Builds a map from its grid rows. */
function mapOf(...rows) {
  return parseMap(['name: Test', `size: ${rows[0].length}x${rows.length}`, '---', ...rows].join('\n'));
}

let harbor;

beforeAll(() => {
  harbor = loadMap('harbor.map');
});

describe('edge cases (hidden)', () => {
  test('planRoute from a cell to itself is a zero-length route', () => {
    expect(planRoute(harbor, { row: 4, col: 5 }, { row: 4, col: 5 })).toEqual({
      distance: 0,
      path: [{ row: 4, col: 5 }],
    });
    expect(planRoute(harbor, { row: 2, col: 8 }, { row: 2, col: 8 })).toEqual({
      distance: 0,
      path: [{ row: 2, col: 8 }],
    });
  });

  test('planRoute returns null when either end is a no-fly cell or off the map', () => {
    expect(planRoute(harbor, { row: 0, col: 0 }, { row: 0, col: 3 })).toBeNull();
    expect(planRoute(harbor, { row: 0, col: 3 }, { row: 0, col: 2 })).toBeNull();
    expect(planRoute(harbor, { row: 0, col: 3 }, { row: 0, col: 3 })).toBeNull();
    expect(planRoute(harbor, { row: 0, col: 11 }, { row: 0, col: 12 })).toBeNull();
    expect(planRoute(harbor, { row: -1, col: 0 }, { row: 0, col: 0 })).toBeNull();
    expect(planRoute(harbor, { row: 6, col: 0 }, { row: 7, col: 0 })).toBeNull();
  });

  test('handles a one-row map and a one-cell map', () => {
    const strip = mapOf('..H.#..H.');
    expect(planRoute(strip, { row: 0, col: 0 }, { row: 0, col: 3 })).toEqual({
      distance: 3,
      path: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
        { row: 0, col: 3 },
      ],
    });
    expect(planRoute(strip, { row: 0, col: 0 }, { row: 0, col: 8 })).toBeNull();
    expect(nearestHub(strip, { row: 0, col: 3 })).toEqual({ hubId: 1, distance: 1 });
    expect(nearestHub(strip, { row: 0, col: 5 })).toEqual({ hubId: 2, distance: 2 });

    const single = mapOf('H');
    expect(planRoute(single, { row: 0, col: 0 }, { row: 0, col: 0 })).toEqual({
      distance: 0,
      path: [{ row: 0, col: 0 }],
    });
    expect(nearestHub(single, { row: 0, col: 0 })).toEqual({ hubId: 1, distance: 0 });
  });

  test('nearestHub picks the lowest hub id even when a higher id is reached first', () => {
    const map = mapOf('.....', '.....', 'H....', '...H.', '.....');
    expect(nearestHub(map, { row: 2, col: 2 })).toEqual({ hubId: 1, distance: 2 });
    expect(nearestHub(map, { row: 2, col: 3 })).toEqual({ hubId: 2, distance: 1 });
  });

  test('Dispatcher handles cells off the map, no-fly cells, ties and maps without hubs', () => {
    const dispatcher = new Dispatcher(harbor);
    expect(dispatcher.assign({ row: 0, col: 3 })).toBeNull();
    expect(dispatcher.assign({ row: -1, col: 0 })).toBeNull();
    expect(dispatcher.assign({ row: 0, col: 12 })).toBeNull();
    expect(dispatcher.assign({ row: 7, col: 0 })).toBeNull();

    const tie = new Dispatcher(mapOf('.....', '.....', 'H....', '...H.', '.....'));
    expect(tie.assign({ row: 2, col: 2 })).toEqual({ hubId: 1, distance: 2 });

    expect(new Dispatcher(mapOf('...', '.#.')).assign({ row: 0, col: 0 })).toBeNull();
    expect(new Dispatcher(mapOf('H')).assign({ row: 0, col: 0 })).toEqual({ hubId: 1, distance: 0 });
  });
});
