const express = require('express');
const repo = require('./tasksRepository');

const app = express();
app.use(express.json());

app.get('/tasks', (req, res) => {
  const { completed } = req.query;
  const filter = completed === undefined ? {} : { completed: completed === 'true' };
  res.json(repo.list(filter));
});

app.get('/tasks/:id', (req, res) => {
  const task = repo.findById(req.params.id);
  res.json(task);
});

app.post('/tasks', (req, res) => {
  const task = repo.create({ title: req.body.title });
  res.json(task);
});

module.exports = app;
