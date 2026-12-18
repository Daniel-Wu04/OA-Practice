const userService = require('../services/userService');

// Controllers translate HTTP requests into service calls. Errors thrown here
// or in the services reach the error handler on their own in Express 5.

// GET /users?search=: find someone to pay.
async function searchUsers(req, res) {
  const users = await userService.searchUsers(req.query.search, req.user);
  res.json(users);
}

async function getUser(req, res) {
  const user = await userService.getUser(req.params.id);
  res.json(user);
}

module.exports = { searchUsers, getUser };
