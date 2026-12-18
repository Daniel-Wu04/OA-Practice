const loanRepository = require('../repositories/loanRepository');
const memberRepository = require('../repositories/memberRepository');
const { NotFoundError } = require('../utils/errors');

// The member fields the API exposes, plus how many loans they currently hold.
async function toProfile(member) {
  const activeLoanCount = await loanRepository.countActiveByMember(member.id);
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    role: member.role,
    balanceCents: member.balanceCents,
    activeLoanCount,
  };
}

async function getProfile(member) {
  return toProfile(member);
}

async function getMember(id) {
  const member = await memberRepository.findById(id);
  if (!member) {
    throw new NotFoundError('Member not found');
  }
  return toProfile(member);
}

async function listMembers() {
  const members = await memberRepository.findAll();
  return Promise.all(members.map(toProfile));
}

// Adds a fee to the amount the member owes the library.
async function chargeFee(memberId, amountCents) {
  const member = await memberRepository.findById(memberId);
  if (!member) {
    throw new NotFoundError('Member not found');
  }
  return memberRepository.update(memberId, {
    balanceCents: member.balanceCents + amountCents,
  });
}

module.exports = { getProfile, getMember, listMembers, chargeFee };
