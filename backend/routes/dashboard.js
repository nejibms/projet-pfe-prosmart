const express = require('express');
const router = express.Router();
const { getDashboardStats } = require('../controllers/dashboardController');
const { protect, requirePermission } = require('../middleware/auth');

// Dashboard accessible uniquement avec la permission view_dashboard
router.get('/stats', protect, requirePermission('view_dashboard'), getDashboardStats);

module.exports = router;
