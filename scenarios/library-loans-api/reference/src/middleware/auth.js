const memberRepository = require('../repositories/memberRepository');
const { ForbiddenError, UnauthorizedError } = require('../utils/errors');
const { parseId } = require('../utils/validation');

// Identifies the caller from the x-member-id header and loads them onto
// req.member. There are no passwords in this service; an upstream gateway is
// responsible for setting the header.
async function authenticate(req, res, next) {
  const memberId = parseId(req.get('x-member-id'));
  if (memberId === null) {
    throw new UnauthorizedError('A valid x-member-id header is required');
  }

  const member = await memberRepository.findById(memberId);
  if (!member) {
    throw new UnauthorizedError('Unknown member');
  }

  req.member = member;
  next();
}

// Allows the request through only when the authenticated member has `role`.
function requireRole(role) {
  return function checkRole(req, res, next) {
    if (req.member.role !== role) {
      throw new ForbiddenError(`Only a ${role} can do that`);
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
