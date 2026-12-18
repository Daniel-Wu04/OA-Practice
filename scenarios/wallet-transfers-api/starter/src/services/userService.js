const config = require('../config');
const userRepository = require('../repositories/userRepository');
const { BadRequestError, NotFoundError } = require('../utils/errors');
const { parseId } = require('../utils/validation');

// Other users only ever see an id and a name, never an email address.
function toPublicUser(user) {
  return { id: user.id, name: user.name };
}

async function getUser(userId) {
  const id = parseId(userId);
  const user = id ? await userRepository.findById(id) : null;
  if (!user) {
    throw new NotFoundError('User not found');
  }
  return toPublicUser(user);
}

// People the signed-in user can pay: active accounts other than their own,
// sorted by name.
async function searchUsers(search, currentUser) {
  const term = typeof search === 'string' ? search.trim().toLowerCase() : '';
  if (term.length < config.minSearchLength) {
    throw new BadRequestError(`search must be at least ${config.minSearchLength} characters`);
  }

  const users = await userRepository.search(term);
  return users
    .filter((user) => user.id !== currentUser.id && user.status === 'active')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(toPublicUser);
}

module.exports = { toPublicUser, getUser, searchUsers };
