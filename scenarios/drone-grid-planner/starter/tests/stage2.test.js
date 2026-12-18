const { loadMap, parseMap, planRoute, nearestHub, toMoves } = require('../src');

/** Builds a map from its grid rows. */
function mapOf(...rows) {
  return parseMap(['name: Test', `size: ${rows[0].length}x${rows.length}`, '---', ...rows].join('\n'));
}

let harbor;

beforeAll(() => {
  harbor = loadMap('harbor.map');
});

describe('planRoute', () => {
  test('finds the shortest route around no-fly zones', () => {
    const from = { row: 0, col: 0 };
    const to = { row: 3, col: 11 };
    const route = planRoute(harbor, from, to);

    expect(route.distance).toBe(18);
    expect(route.path).toHaveLength(19);
    expect(route.path[0]).toEqual(from);
    expect(route.path[route.path.length - 1]).toEqual(to);
    expect(toMoves(route.path)).toBe('EESSEENNEEEEESSEES');
  });

  test('prefers N, then E, then S, then W when routes tie', () => {
    const open = mapOf('...', '...', '...');

    expect(toMoves(planRoute(open, { row: 2, col: 0 }, { row: 0, col: 2 }).path)).toBe('NNEE');
    expect(toMoves(planRoute(open, { row: 0, col: 2 }, { row: 2, col: 0 }).path)).toBe('SSWW');
    expect(toMoves(planRoute(open, { row: 2, col: 2 }, { row: 0, col: 0 }).path)).toBe('NNWW');
  });

  test('returns null when the target is walled off', () => {
    expect(planRoute(harbor, { row: 0, col: 0 }, { row: 6, col: 11 })).toBeNull();
    expect(planRoute(harbor, { row: 5, col: 10 }, { row: 2, col: 8 })).toBeNull();
  });
});

describe('nearestHub', () => {
  test('finds the closest hub and the distance to it', () => {
    expect(nearestHub(harbor, { row: 3, col: 11 })).toEqual({ hubId: 2, distance: 4 });
    expect(nearestHub(harbor, { row: 6, col: 0 })).toEqual({ hubId: 1, distance: 6 });
    expect(nearestHub(harbor, { row: 5, col: 6 })).toEqual({ hubId: 3, distance: 3 });
  });

  test('breaks ties by the lowest hub id', () => {
    const twoHubs = mapOf('..H..', '.....', '....H', '.....', '.....');

    expect(nearestHub(twoHubs, { row: 2, col: 2 })).toEqual({ hubId: 1, distance: 2 });
    expect(nearestHub(harbor, { row: 3, col: 4 })).toEqual({ hubId: 1, distance: 7 });
  });

  test('returns null when no hub can be reached', () => {
    expect(nearestHub(harbor, { row: 5, col: 10 })).toBeNull();
    expect(nearestHub(harbor, { row: 6, col: 11 })).toBeNull();
  });
});
