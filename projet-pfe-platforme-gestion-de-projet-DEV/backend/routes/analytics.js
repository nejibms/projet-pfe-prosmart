const express = require('express');
const router = express.Router();
const { getAnalytics } = require('../controllers/analyticsController');
const { protect, requirePermission } = require('../middleware/auth');

// Analytics accessible uniquement avec la permission view_analytics
router.get('/', protect, requirePermission('view_analytics'), getAnalytics);

module.exports = router;
