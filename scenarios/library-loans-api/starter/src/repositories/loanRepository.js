// In-memory store for loans. Reads return snapshots of the stored records, so
// callers cannot change stored data by accident. The store starts empty.
let loans = [];
let nextId = 1;

function reset() {
  loans = [];
  nextId = 1;
}

async function findAll({ memberId } = {}) {
  return loans
    .filter((loan) => memberId === undefined || loan.memberId === memberId)
    .map((loan) => ({ ...loan }));
}

async function findById(id) {
  const found = loans.find((loan) => loan.id === id);
  return found ? { ...found } : null;
}

async function countActiveByMember(memberId) {
  return loans.filter((loan) => loan.memberId === memberId && loan.returnedAt === null).length;
}

async function create({ memberId, bookId, copyId, borrowedAt, dueAt }) {
  const loan = {
    id: nextId,
    memberId,
    bookId,
    copyId,
    borrowedAt,
    dueAt,
    returnedAt: null,
    feeCents: 0,
  };
  nextId += 1;
  loans.push(loan);
  return { ...loan };
}

async function update(id, changes) {
  const index = loans.findIndex((loan) => loan.id === id);
  if (index === -1) {
    return null;
  }
  loans[index] = { ...loans[index], ...changes, id };
  return { ...loans[index] };
}

module.exports = { reset, findAll, findById, countActiveByMember, create, update };
