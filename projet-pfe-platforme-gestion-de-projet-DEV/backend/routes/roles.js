const express = require('express');
const router = express.Router();
const { getRoles, getPermissions, createRole, updateRole, deleteRole } = require('../controllers/roleController');
const { protect, authorize } = require('../middleware/auth');

router.get('/permissions', protect, getPermissions);
router.route('/')
  .get(protect, getRoles)
  .post(protect, authorize('Administrateur'), createRole);
router.route('/:id')
  .put(protect, authorize('Administrateur'), updateRole)
  .delete(protect, authorize('Administrateur'), deleteRole);

module.exports = router;
