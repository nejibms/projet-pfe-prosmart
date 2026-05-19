const express = require('express');
const router = express.Router();
const {
  getMembers,
  getMember,
  addMember,
  updateMember,
  deleteMember,
  getTeamStats
} = require('../controllers/teamController');
const { protect, authorize } = require('../middleware/auth');

// Tous les rôles peuvent consulter l'équipe
router.get('/stats/overview', protect, getTeamStats);
router.route('/')
  .get(protect, getMembers)
  .post(protect, authorize('Administrateur'), addMember);
router.route('/:id')
  .get(protect, getMember)
  .put(protect, authorize('Administrateur'), updateMember)
  .delete(protect, authorize('Administrateur'), deleteMember);

module.exports = router;
