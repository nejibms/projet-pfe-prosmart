const User = require('../models/User');
const { DEFAULT_ROLE_PERMISSIONS } = require('../utils/permissions');
const path = require('path');
const fs = require('fs');

// @desc    Register user
// @route   POST /api/auth/register
exports.register = async (req, res) => {
  try {
    const { firstName, lastName, email, password, role } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Cet email est déjà utilisé' });
    }

    const user = await User.create({ firstName, lastName, email, password, role });
    const token = user.getSignedJwtToken();

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        initials: user.initials,
        fullName: user.fullName
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email et mot de passe requis' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Identifiants invalides' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Identifiants invalides' });
    }

    const token = user.getSignedJwtToken();

    // Ensure permissions are set (backfill for existing users without permissions)
    const permissions = (user.permissions && user.permissions.length > 0)
      ? user.permissions
      : (DEFAULT_ROLE_PERMISSIONS[user.role] || []);

    // Backfill to DB if missing
    if (!user.permissions || user.permissions.length === 0) {
      await User.findByIdAndUpdate(user._id, { permissions });
    }

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        permissions,
        initials: user.initials,
        fullName: user.fullName
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get users by role (public - for demo login)
// @route   GET /api/auth/users-by-role?role=xxx
exports.getUsersByRole = async (req, res) => {
  try {
    const { role } = req.query;
    const query = role ? { role } : {};
    const users = await User.find(query)
      .select('firstName lastName email role initials')
      .sort({ firstName: 1 });
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get current user
// @route   GET /api/auth/me
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update profile (contactEmail, skills)
// @route   PUT /api/auth/profile
exports.updateProfile = async (req, res) => {
  try {
    const allowed = ['contactEmail', 'skills'];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }
    const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true });
    const userData = {
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      contactEmail: user.contactEmail,
      role: user.role,
      permissions: user.permissions,
      avatar: user.avatar,
      skills: user.skills,
      initials: user.initials,
      fullName: user.fullName,
    };
    res.json({ success: true, user: userData });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Upload avatar
// @route   POST /api/auth/avatar
exports.uploadAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Aucun fichier fourni' });
    }

    const currentUser = await User.findById(req.user.id);
    // Delete old avatar file if it exists
    if (currentUser.avatar) {
      const oldPath = path.join(__dirname, '..', 'uploads', path.basename(currentUser.avatar));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    const avatarUrl = `/uploads/${req.file.filename}`;
    const user = await User.findByIdAndUpdate(req.user.id, { avatar: avatarUrl }, { new: true });
    const userData = {
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      contactEmail: user.contactEmail,
      role: user.role,
      permissions: user.permissions,
      avatar: user.avatar,
      skills: user.skills,
      initials: user.initials,
      fullName: user.fullName,
    };
    res.json({ success: true, user: userData });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
