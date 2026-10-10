// In-memory data layer. A real app would talk to a database here.
let tasks = [];
let nextId = 1;

function reset() {
  tasks = [];
  nextId = 1;
}

function list({ completed } = {}) {
  if (completed === undefined) return tasks;
  return tasks.filter((task) => task.completed === completed);
}

function findById(id) {
  return tasks.find((task) => task.id === id) || null;
}

function create({ title }) {
  const task = { id: nextId++, title, completed: false };
  tasks.push(task);
  return task;
}

module.exports = { reset, list, findById, create };
