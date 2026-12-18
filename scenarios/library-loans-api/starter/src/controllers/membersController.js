const memberService = require('../services/memberService');
const { requireId } = require('../utils/validation');

async function getCurrentMember(req, res) {
  const profile = await memberService.getProfile(req.member);
  res.json(profile);
}

async function getMember(req, res) {
  const id = requireId(req.params.id, 'id');
  const profile = await memberService.getMember(id);
  res.json(profile);
}

async function listMembers(req, res) {
  const profiles = await memberService.listMembers();
  res.json(profiles);
}

module.exports = { getCurrentMember, getMember, listMembers };
