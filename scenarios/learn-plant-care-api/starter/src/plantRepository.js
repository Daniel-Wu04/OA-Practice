// In-memory plant store standing in for a database table. Records are copied
// on the way in and out, the same way a database driver returns rows.

const SAMPLE_PLANTS = [
  { id: 1, name: 'Monstera', room: 'living room', waterEveryDays: 7, lastWatered: '2026-10-01' },
  { id: 2, name: 'Basil', room: 'kitchen', waterEveryDays: 2, lastWatered: '2026-10-08' },
  { id: 3, name: 'Snake plant', room: 'bedroom', waterEveryDays: 14, lastWatered: '2026-09-28' },
];

let plants = [];
let nextId = 1;

function copy(plant) {
  return { ...plant };
}

// Restores the sample plants. Used at startup and before each test.
function reset() {
  plants = SAMPLE_PLANTS.map(copy);
  nextId = plants.length + 1;
}

// Supported filters: room.
async function findAll(filter = {}) {
  return plants.filter((plant) => filter.room === undefined || plant.room === filter.room).map(copy);
}

async function findById(id) {
  const plant = plants.find((candidate) => candidate.id === id);
  return plant ? copy(plant) : undefined;
}

async function create(data) {
  const plant = { id: nextId, ...data };
  nextId += 1;
  plants.push(plant);
  return copy(plant);
}

async function update(id, changes) {
  const plant = plants.find((candidate) => candidate.id === id);
  if (!plant) {
    return undefined;
  }
  Object.assign(plant, changes);
  return copy(plant);
}

reset();

module.exports = { reset, findAll, findById, create, update };
