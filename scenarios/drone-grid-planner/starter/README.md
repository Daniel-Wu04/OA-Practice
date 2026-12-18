# Drone grid planner

A delivery company flies drones out of hubs across a city. This project loads
city maps, plans drone routes and decides which hub serves each delivery order.

Work through the stages in order; the current stage is shown in the app.

## Maps

Map files live in `data/` and look like this:

```
name: Harbor District
size: 12x7
---
H..#......#.
.#.#.####.#.
.#...#..H...
.###.#.##...
...#...#..##
.#.###.#.#..
...#H..#.#..
```

- The header is a list of `key: value` lines ending with `---`. `size` is `<width>x<height>`.
- After the header come exactly `height` rows of `width` symbols:
  - `.` open air
  - `#` no-fly zone
  - `H` drone hub (drones can fly over hubs)
- A cell is written `{ row, col }`, counting from 0. Row 0 is the north edge and column 0 is the west edge.
- Hubs are numbered 1, 2, 3, … in reading order: left to right along a row, rows from top to bottom.
- A drone moves one cell north, east, south or west per move. It can't enter a no-fly cell or leave the map.

## Orders

Orders files (`data/*.orders`) hold one order per line, `<order-id> <row> <col>`, where the cell is the delivery address. Lines starting with `#` are comments.

## Code

| File | Contents |
| --- | --- |
| `src/position.js` | Cell helpers and the four move directions |
| `src/grid.js` | `Grid`: map symbols, bounds and neighbouring cells |
| `src/mapParser.js` | `parseMap(text)` returns `{ name, grid, hubs }` |
| `src/orders.js` | `parseOrders(text)` |
| `src/mapLoader.js` | `loadMap(file)` and `loadOrders(file)`, which read from `data/` |
| `src/render.js` | Text output: `toMoves(path)`, `renderMap(map)`, `renderRoute(map, path)` |
| `src/routePlanner.js` | `planRoute` and `nearestHub` |
| `src/dispatcher.js` | `Dispatcher` |
| `src/cli.js` | Command-line entry point |
| `src/index.js` | Re-exports everything above |

Tests live in `tests/`, one file per stage.

## Running

Run the tests with the **Run tests** button.

```
node src/cli.js show harbor.map                  # print a map
node src/cli.js route harbor.map 0,0 3,11        # plan a route
node src/cli.js nearest harbor.map 3,11          # nearest hub to a cell
node src/cli.js dispatch metro.map metro.orders  # assign a batch of orders
```

Don't edit this README or anything in `tests/` or `data/`.
