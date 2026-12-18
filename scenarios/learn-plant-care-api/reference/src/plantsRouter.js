const express = require('express');
const plantService = require('./plantService');

// Handlers turn HTTP requests into service calls. Errors thrown here (or in
// the service) reach the error handler in app.js automatically in Express 5.

const router = express.Router();

// A plant id from the URL as a number, or null when it is not a positive whole number.
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

router.get('/', async (req, res) => {
  const plants = await plantService.listPlants({ room: req.query.room });
  res.json(plants);
});

router.get('/:id', async (req, res) => {
  const plant = await plantService.getPlant(parseId(req.params.id));
  res.json(plant);
});

router.post('/', async (req, res) => {
  const plant = await plantService.addPlant(req.body ?? {});
  res.status(201).json(plant);
});

router.post('/:id/water', async (req, res) => {
  const plant = await plantService.waterPlant(parseId(req.params.id));
  res.json(plant);
});

module.exports = router;
