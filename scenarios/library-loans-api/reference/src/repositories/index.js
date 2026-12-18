const bookRepository = require('./bookRepository');
const copyRepository = require('./copyRepository');
const loanRepository = require('./loanRepository');
const memberRepository = require('./memberRepository');

// Restores every store to the seed data. Tests call this before each case.
function resetAll() {
  bookRepository.reset();
  copyRepository.reset();
  loanRepository.reset();
  memberRepository.reset();
}

module.exports = {
  bookRepository,
  copyRepository,
  loanRepository,
  memberRepository,
  resetAll,
};
