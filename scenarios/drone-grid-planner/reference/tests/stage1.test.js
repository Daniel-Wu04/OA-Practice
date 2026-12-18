const { loadMap, parseMap } = require('../src');

let harbor;

beforeAll(() => {
  harbor = loadMap('harbor.map');
});

describe('map loader', () => {
  test('reads the name, size and hubs of the harbor map', () => {
    expect(harbor.name).toBe('Harbor District');
    expect(harbor.grid.width).toBe(12);
    expect(harbor.grid.height).toBe(7);
    expect(harbor.hubs).toEqual([
      { id: 1, row: 0, col: 0 },
      { id: 2, row: 2, col: 8 },
      { id: 3, row: 6, col: 4 },
    ]);
  });

  test('rejects a map whose rows do not match the declared size', () => {
    const text = ['name: Broken', 'size: 4x3', '---', '....', '...', '....'].join('\n');
    expect(() => parseMap(text)).toThrow('Map row 1 has 3 cells, expected 4');
  });
});

describe('grid neighbours', () => {
  test('lists the open neighbours of a cell in N, E, S, W order', () => {
    expect(harbor.grid.neighbours({ row: 2, col: 2 })).toEqual([
      { row: 1, col: 2 },
      { row: 2, col: 3 },
    ]);
    expect(harbor.grid.neighbours({ row: 4, col: 1 })).toEqual([
      { row: 4, col: 2 },
      { row: 4, col: 0 },
    ]);
  });

  test('lists the neighbours of a cell on the east edge', () => {
    expect(harbor.grid.neighbours({ row: 3, col: 11 })).toEqual([
      { row: 2, col: 11 },
      { row: 3, col: 10 },
    ]);
  });

  test('never lists cells outside the map', () => {
    expect(harbor.grid.neighbours({ row: 0, col: 0 })).toEqual([
      { row: 0, col: 1 },
      { row: 1, col: 0 },
    ]);
    expect(harbor.grid.neighbours({ row: 6, col: 0 })).toEqual([
      { row: 5, col: 0 },
      { row: 6, col: 1 },
    ]);
    expect(harbor.grid.neighbours({ row: 0, col: 11 })).toEqual([{ row: 1, col: 11 }]);
    expect(harbor.grid.neighbours({ row: 6, col: 11 })).toEqual([
      { row: 5, col: 11 },
      { row: 6, col: 10 },
    ]);
  });
});
