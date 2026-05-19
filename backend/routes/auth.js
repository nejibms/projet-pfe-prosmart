const express = require('express');
const router = express.Router();
const { register, login, getMe, getUsersByRole } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/users-by-role', getUsersByRole);
router.get('/me', protect, getMe);

module.exports = router;
