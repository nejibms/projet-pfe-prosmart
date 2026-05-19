const express = require('express');
const router = express.Router();
const {
  getProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  getProjectStats,
  getDelayPrediction
} = require('../controllers/projectController');
const { protect, authorize, authorizeOrPermission } = require('../middleware/auth');

// Routes avec permissions spécifiques
router.get('/stats/overview', protect, getProjectStats);
router.get('/:id/delay-prediction', protect, authorizeOrPermission('use_ai', 'Administrateur', 'Chef projet', 'Direction'), getDelayPrediction);
router.route('/')
  .get(protect, getProjects)
  .post(protect, authorizeOrPermission('create_project', 'Administrateur', 'Chef projet'), createProject);
router.route('/:id')
  .get(protect, getProject)
  .put(protect, authorizeOrPermission('delete_project', 'Administrateur', 'Chef projet'), updateProject)
  .delete(protect, authorizeOrPermission('delete_project', 'Administrateur', 'Chef projet'), deleteProject);

module.exports = router;
