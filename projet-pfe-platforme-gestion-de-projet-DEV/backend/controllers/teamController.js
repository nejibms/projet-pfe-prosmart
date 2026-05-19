const User = require('../models/User');
const Task = require('../models/Task');
const Project = require('../models/Project');
const { createNotification } = require('./notificationController');
const Role = require('../models/Role');
const { DEFAULT_ROLE_PERMISSIONS } = require('../utils/permissions');
const { sendWelcomeEmail } = require('../utils/sendEmail');

// @desc    Get all team members
// @route   GET /api/teams
exports.getMembers = async (req, res) => {
  try {
    const { role, search, status } = req.query;
    let query = {};

    if (role && role !== 'Tous les rôles') query.role = role;
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }

    const members = await User.find(query).select('-password').sort({ workload: -1 });

    // Enrich with real task + project counts
    const enriched = await Promise.all(members.map(async (member) => {
      const [activeTasks, blockedTasks, projectCount] = await Promise.all([
        Task.countDocuments({ assignee: member._id, status: { $in: ['todo', 'inprogress', 'blocked'] } }),
        Task.countDocuments({ assignee: member._id, status: 'blocked' }),
        Project.countDocuments({ $or: [{ manager: member._id }, { members: member._id }] })
      ]);
      // Recalculate real workload from active tasks (1 task = 20%, max 100%)
      const realWorkload = Math.min(100, activeTasks * 20);
      return {
        ...member.toObject(),
        workload: realWorkload,
        activeTasks,
        blockedTasks,
        projectCount
      };
    }));

    res.json({ success: true, count: enriched.length, data: enriched });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single member
// @route   GET /api/teams/:id
exports.getMember = async (req, res) => {
  try {
    const member = await User.findById(req.params.id).select('-password');
    if (!member) {
      return res.status(404).json({ success: false, message: 'Membre non trouvé' });
    }

    const activeTasks = await Task.countDocuments({
      assignee: member._id,
      status: { $in: ['todo', 'inprogress', 'blocked'] }
    });

    res.json({
      success: true,
      data: { ...member.toObject(), activeTasks }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add team member
// @route   POST /api/teams
exports.addMember = async (req, res) => {
  try {
    const { firstName, lastName, email, contactEmail, role, skills, availability, password, permissions } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Cet email est déjà utilisé' });
    }

    // Tout rôle sauf Administrateur est autorisé (inclut les rôles personnalisés)
    const memberRole = (role && role !== 'Administrateur') ? role : 'Développeur';

    // Determine permissions: si des permissions sont spécifiées, les utiliser
    // Sinon, utiliser les permissions par défaut du rôle
    let memberPermissions = [];
    if (permissions && Array.isArray(permissions) && permissions.length > 0) {
      memberPermissions = permissions;
    } else {
      memberPermissions = DEFAULT_ROLE_PERMISSIONS[memberRole] || [];
      if (!DEFAULT_ROLE_PERMISSIONS[memberRole]) {
        const customRole = await Role.findOne({ name: memberRole });
        if (customRole) memberPermissions = customRole.permissions;
      }
    }

    const plainPassword = password || 'password123';

    const user = await User.create({
      firstName,
      lastName,
      email,
      contactEmail: contactEmail || '',
      password: plainPassword,
      role: memberRole,
      permissions: memberPermissions,
      skills: Array.isArray(skills) ? skills : (skills ? skills.split(',').map(s => s.trim()) : []),
      availability
    });

    // Send welcome email with credentials (fire-and-forget)
    const emailDest = contactEmail || email;
    sendWelcomeEmail({
      toEmail: emailDest,
      firstName,
      loginEmail: email,
      password: plainPassword,
    });

    res.status(201).json({
      success: true,
      data: {
        ...user.toObject(),
        password: undefined
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update member
// @route   PUT /api/teams/:id
exports.updateMember = async (req, res) => {
  try {
    const { permissions, ...otherUpdates } = req.body;
    const updates = { ...otherUpdates };
    
    // Si des permissions sont spécifiées, les mettre à jour
    if (permissions && Array.isArray(permissions)) {
      updates.permissions = permissions;
    }
    
    delete updates.password; // Don't allow password updates here

    const member = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    }).select('-password');

    if (!member) {
      return res.status(404).json({ success: false, message: 'Membre non trouvé' });
    }

    res.json({ success: true, data: member });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete member
// @route   DELETE /api/teams/:id
exports.deleteMember = async (req, res) => {
  try {
    const member = await User.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Membre non trouvé' });
    }

    const memberId = member._id;
    const memberSkills = member.skills || [];
    let replacementMemberName = null;

    // Réassigner automatiquement au meilleur membre (mêmes compétences, workload le plus bas)
    const allMembers = await User.find({ _id: { $ne: memberId }, status: 'active' }).select('_id firstName lastName skills workload');

    const findBestMember = (requiredSkills) => {
      let bestMember = null;
      let lowestWorkload = 100;

      allMembers.forEach(m => {
        const hasMatchingSkill = requiredSkills.some(skill =>
          m.skills && m.skills.some(s => s.toLowerCase().includes(skill.toLowerCase()))
        );

        if (hasMatchingSkill && m.workload < lowestWorkload) {
          bestMember = m;
          lowestWorkload = m.workload;
        }
      });

      return bestMember;
    };

    const tasksToReassign = await Task.find({ assignee: memberId });
    const bestMemberForTasks = findBestMember(memberSkills.length > 0 ? memberSkills : ['General']);
    if (bestMemberForTasks) {
      replacementMemberName = `${bestMemberForTasks.firstName} ${bestMemberForTasks.lastName}`;
      for (const task of tasksToReassign) {
        await Task.findByIdAndUpdate(task._id, { assignee: bestMemberForTasks._id });
      }
      // Send notification to replacement member about reassigned tasks
      await createNotification(
        bestMemberForTasks._id,
        'member_reassigned',
        'Tâches réassignées',
        `Vous avez reçu ${tasksToReassign.length} tâches réassignées suite à la suppression d'un membre.`
      );
    } else {
      for (const task of tasksToReassign) {
        await Task.findByIdAndUpdate(task._id, { $unset: { assignee: 1 } });
      }
    }

    const projectsToReassignManager = await Project.find({ manager: memberId });
    const bestMemberForProjects = findBestMember(memberSkills.length > 0 ? memberSkills : ['Project Management']);
    if (bestMemberForProjects) {
      if (!replacementMemberName) {
        replacementMemberName = `${bestMemberForProjects.firstName} ${bestMemberForProjects.lastName}`;
      }
      for (const project of projectsToReassignManager) {
        await Project.findByIdAndUpdate(project._id, { manager: bestMemberForProjects._id });
      }
    } else {
      for (const project of projectsToReassignManager) {
        await Project.findByIdAndUpdate(project._id, { $unset: { manager: 1 } });
      }
    }

    // Retirer ce membre de la liste des membres de tous les projets
    await Project.updateMany(
      { members: memberId },
      { $pull: { members: memberId } }
    );

    await User.findByIdAndDelete(req.params.id);

    let message = 'Membre supprimé avec succès. Tâches et projets réassignés.';
    if (replacementMemberName) {
      message += ` Réassigné à ${replacementMemberName}.`;
    }

    res.json({ success: true, message, replacementMember: replacementMemberName });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get team stats
// @route   GET /api/teams/stats/overview
exports.getTeamStats = async (req, res) => {
  try {
    const total = await User.countDocuments();
    const active = await User.countDocuments({ status: 'active' });
    const congé = await User.countDocuments({ status: 'congé' });

    // Calculate average workload
    const workloadAgg = await User.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: null, avgWorkload: { $avg: '$workload' } } }
    ]);
    const avgWorkload = workloadAgg[0]?.avgWorkload || 0;

    // Overloaded members (workload > 85%)
    const overloaded = await User.countDocuments({ workload: { $gt: 85 } });

    res.json({
      success: true,
      data: { total, active, congé, avgWorkload: Math.round(avgWorkload), overloaded }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
