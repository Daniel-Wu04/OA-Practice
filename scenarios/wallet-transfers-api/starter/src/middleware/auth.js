const userRepository = require('../repositories/userRepository');
const { ForbiddenError, UnauthorizedError } = require('../utils/errors');
const { parseId } = require('../utils/validation');

// Demo authentication: the client sends its user id in the x-user-id header.
// In production the API gateway verifies the session and sets this header.
async function authenticate(req, res, next) {
  const userId = parseId(req.get('x-user-id'));
  if (!userId) {
    throw new UnauthorizedError('Missing or invalid x-user-id header');
  }

  const user = await userRepository.findById(userId);
  if (!user) {
    throw new UnauthorizedError('Unknown user');
  }

  req.user = user;
  next();
}

// Use after authenticate. Suspended accounts can still look at their wallet
// and history, but cannot move money in or out.
function requireActiveAccount(req, res, next) {
  if (req.user.status !== 'active') {
    throw new ForbiddenError('This account is suspended');
  }
  next();
}

module.exports = { authenticate, requireActiveAccount };
