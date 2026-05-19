const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { protect, authorize } = require('../middleware/auth');

// Estimation durée : Chef projet + Admin
router.post('/predict-duration', protect, authorize('Administrateur', 'Chef projet'), aiController.getEstimatedDuration);
router.post('/predict/duration',  protect, authorize('Administrateur', 'Chef projet'), aiController.getEstimatedDuration);

// Score risque : Chef projet + Admin + Direction
router.post('/risk-score',   protect, authorize('Administrateur', 'Chef projet', 'Direction'), aiController.getRiskScore);
router.post('/predict/risk', protect, authorize('Administrateur', 'Chef projet', 'Direction'), aiController.getRiskScore);

// Optimiser répartition : Chef projet + Admin
router.post('/suggest-reassignment',  protect, authorize('Administrateur', 'Chef projet'), aiController.getReassignmentSuggestions);
router.post('/optimize/reassignment', protect, authorize('Administrateur', 'Chef projet'), aiController.getReassignmentSuggestions);

module.exports = router;
