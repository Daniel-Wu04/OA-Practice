const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`wallet-transfers-api listening on http://localhost:${config.port}`);
});
