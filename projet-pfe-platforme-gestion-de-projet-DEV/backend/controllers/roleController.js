const Role = require('../models/Role');
const { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } = require('../utils/permissions');

// @desc    Get all roles
// @route   GET /api/roles
exports.getRoles = async (req, res) => {
  try {
    const roles = await Role.find().sort({ isDefault: -1, name: 1 });
    res.json({ success: true, data: roles });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all available permissions
// @route   GET /api/roles/permissions
exports.getPermissions = async (req, res) => {
  res.json({ success: true, data: ALL_PERMISSIONS });
};

// @desc    Create custom role
// @route   POST /api/roles
exports.createRole = async (req, res) => {
  try {
    const { name, description, permissions, color } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Nom du rôle requis' });

    const existing = await Role.findOne({ name });
    if (existing) return res.status(400).json({ success: false, message: 'Ce rôle existe déjà' });

    const role = await Role.create({ name, description, permissions: permissions || [], color: color || '#6EE7B7', isDefault: false });
    res.status(201).json({ success: true, data: role });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update role permissions (all roles including default)
// @route   PUT /api/roles/:id
exports.updateRole = async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Rôle non trouvé' });

    // Prevent renaming the Administrateur role
    if (role.name === 'Administrateur' && req.body.name && req.body.name !== 'Administrateur') {
      return res.status(400).json({ success: false, message: 'Le rôle Administrateur ne peut pas être renommé' });
    }

    const updated = await Role.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete custom role (not default system roles)
// @route   DELETE /api/roles/:id
exports.deleteRole = async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Rôle non trouvé' });

    const protectedRoles = ['Administrateur', 'Chef projet', 'Direction', 'Membre', 'Développeur', 'Designer', 'Data Engineer', 'DevOps'];
    if (protectedRoles.includes(role.name)) {
      return res.status(400).json({ success: false, message: `Le rôle "${role.name}" est un rôle système et ne peut pas être supprimé` });
    }

    await Role.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Rôle supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
