const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`movie-watchlist-api listening on http://localhost:${config.port}`);
});
