const userRepository = require('../repositories/userRepository');
const { ForbiddenError, UnauthorizedError } = require('../utils/errors');
const { parseId } = require('../utils/validation');

// Demo authentication: the client sends its user id in the x-user-id header.
// A production deployment would verify a signed session token here instead.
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

// Use after authenticate. Rejects signed-in users without the given role.
function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
      throw new ForbiddenError(`Only ${role}s can do this`);
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
