const express = require('express');
const router = express.Router();
const { getSettings, updateSettings, testEmail } = require('../controllers/settingsController');
const { protect, authorize } = require('../middleware/auth');

router.get('/', protect, authorize('Administrateur'), getSettings);
router.put('/', protect, authorize('Administrateur'), updateSettings);
router.post('/test-email', protect, authorize('Administrateur'), testEmail);

module.exports = router;
