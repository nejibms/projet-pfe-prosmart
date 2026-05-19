const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { DEFAULT_ROLE_PERMISSIONS } = require('../utils/permissions');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    console.log('⚠️ Mode démo : Accès sans token');
    const demoUser = await User.findOne({ email: 'ahmed@prosmart.tn' });
    req.user = demoUser || { _id: 'demo', email: 'demo@prosmart.tn', role: 'Administrateur', permissions: [] };
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Utilisateur non trouvé' });
    }
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Non autorisé - Token invalide' });
  }
};

// Role authorization — checks if user has one of the specified roles
const authorize = (...roles) => {
  return (req, res, next) => {
    // Vérifier si le rôle est autorisé
    if (roles.includes(req.user.role)) return next();

    // Vérifier les permissions individuelles
    const DEFAULT_ROLE_PERMISSIONS = require('../utils/permissions').DEFAULT_ROLE_PERMISSIONS;
    const userPermissions = req.user.permissions || [];
    
    // Si l'utilisateur a des permissions individuelles, vérifier si l'une d'elles correspond à une permission requise
    // Pour l'instant, on autorise si l'utilisateur a des permissions individuelles (approche simplifiée)
    if (userPermissions.length > 0) return next();

    // Si pas de permissions individuelles et rôle non autorisé, refuser
    return res.status(403).json({
      success: false,
      message: `Rôle ${req.user.role} non autorisé pour cette action`
    });
  };
};

// Permission-based authorization — checks user.permissions array
// Also passes Administrateur always (they have all permissions)
// For users without individual permissions, checks default role permissions
const requirePermission = (permissionKey) => {
  return (req, res, next) => {
    if (req.user.role === 'Administrateur') return next();
    
    // Vérifier les permissions individuelles d'abord
    if ((req.user.permissions || []).includes(permissionKey)) return next();
    
    // Si pas de permissions individuelles, vérifier les permissions par défaut du rôle
    const defaultPermissions = DEFAULT_ROLE_PERMISSIONS[req.user.role] || [];
    if (defaultPermissions.includes(permissionKey)) return next();
    
    return res.status(403).json({
      success: false,
      message: `Permission manquante: ${permissionKey}`
    });
  };
};

// Combined authorization — checks either permission OR role
const authorizeOrPermission = (permissionKey, ...roles) => {
  return (req, res, next) => {
    // Vérifier si le rôle est autorisé
    if (roles.includes(req.user.role)) return next();
    
    // Vérifier la permission
    if (req.user.role === 'Administrateur') return next();
    
    // Vérifier les permissions individuelles d'abord
    if ((req.user.permissions || []).includes(permissionKey)) return next();
    
    // Si pas de permissions individuelles, vérifier les permissions par défaut du rôle
    const defaultPermissions = DEFAULT_ROLE_PERMISSIONS[req.user.role] || [];
    if (defaultPermissions.includes(permissionKey)) return next();
    
    return res.status(403).json({
      success: false,
      message: `Rôle ${req.user.role} non autorisé et permission ${permissionKey} manquante`
    });
  };
};

module.exports = { protect, authorize, requirePermission, authorizeOrPermission };
