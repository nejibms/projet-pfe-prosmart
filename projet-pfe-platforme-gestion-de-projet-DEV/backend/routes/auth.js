const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { register, login, getMe, getUsersByRole, updateProfile, uploadAvatar } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const avatarStorage = multer.diskStorage({
  destination: './uploads',
  filename: (req, file, cb) => {
    cb(null, `avatar-${req.user.id}-${Date.now()}${path.extname(file.originalname)}`);
  }
});
const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    if (allowed.test(path.extname(file.originalname).toLowerCase()) && allowed.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Seules les images sont acceptées (jpg, png, gif, webp)'));
    }
  }
});

router.post('/register', register);
router.post('/login', login);
router.get('/users-by-role', getUsersByRole);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.post('/avatar', protect, avatarUpload.single('avatar'), uploadAvatar);

module.exports = router;
