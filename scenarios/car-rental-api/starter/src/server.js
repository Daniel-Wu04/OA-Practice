const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`car-rental-api listening on http://localhost:${config.port}`);
});
