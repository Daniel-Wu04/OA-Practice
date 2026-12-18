const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`event-tickets-api listening on http://localhost:${config.port}`);
});
