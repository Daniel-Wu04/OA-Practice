const express = require('express');
const repo = require('./tasksRepository');

const app = express();
app.use(express.json());

app.get('/tasks', (req, res) => {
  const { completed } = req.query;
  const filter = completed === undefined ? {} : { completed: completed !== 'true' };
  res.json(repo.list(filter));
});

app.get('/tasks/:id', (req, res) => {
  const task = repo.findById(Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(task);
});

app.post('/tasks', (req, res) => {
  const task = repo.create({ title: req.body.title });
  res.status(201).json(task);
});

module.exports = app;
