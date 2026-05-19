const Project = require('../models/Project');
const Task = require('../models/Task');
const User = require('../models/User');

// @desc    Get dashboard stats (filtré par rôle)
// @route   GET /api/dashboard/stats
exports.getDashboardStats = async (req, res) => {
  try {
    const userId = req.user._id;
    const userRole = req.user.role;
    const isManager = ['Administrateur', 'Chef projet', 'Direction'].includes(userRole);

    // Base queries selon le rôle
    const projectQuery = isManager ? {} : { members: userId };
    const taskQuery = isManager ? {} : { assignee: userId };

    // Project stats
    const now = new Date();
    const totalProjects = await Project.countDocuments(projectQuery);
    const activeProjects = await Project.countDocuments({ ...projectQuery, status: 'En cours' });

    // Retards réels : statut "En retard" OU deadline dépassée (hors Terminé/Suspendu)
    const delayedQuery = {
      ...projectQuery,
      $or: [
        { status: 'En retard' },
        { deadline: { $lt: now }, status: { $nin: ['Terminé', 'Suspendu'] } }
      ]
    };
    const delayedProjects = await Project.countDocuments(delayedQuery);

    // Tâches en retard : deadline dépassée et non terminées
    const delayedTasks = await Task.countDocuments({
      ...taskQuery,
      deadline: { $lt: now },
      status: { $ne: 'done' }
    });

    // Task stats
    const totalTasks = await Task.countDocuments(taskQuery);
    const tasksInProgress = await Task.countDocuments({ ...taskQuery, status: 'inprogress' });
    const tasksDone = await Task.countDocuments({ ...taskQuery, status: 'done' });

    // Team stats (toujours global pour contexte, mais membres actifs selon projets)
    let totalMembers, activeMembers;
    if (isManager) {
      totalMembers = await User.countDocuments();
      activeMembers = await User.countDocuments({ status: 'active' });
    } else {
      // Pour membre: compter les membres des projets auxquels il participe
      const userProjects = await Project.find(projectQuery).select('members');
      const memberIds = [...new Set(userProjects.flatMap(p => p.members.map(m => m.toString())))];
      totalMembers = memberIds.length;
      activeMembers = totalMembers; // Simplification
    }

    // Recent projects (filtrés)
    const recentProjects = await Project.find(projectQuery)
      .populate('manager', 'firstName lastName initials')
      .populate('members', 'firstName lastName initials')
      .sort({ updatedAt: -1 })
      .limit(4);

    // Recent activity (tâches filtrées)
    const recentTasks = await Task.find(taskQuery)
      .populate('assignee', 'firstName lastName initials')
      .populate('project', 'name')
      .sort({ updatedAt: -1 })
      .limit(5);

    // Tasks per day (last 7 days) - filtrées par assignee pour membres
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const weeklyMatchStage = isManager
      ? { updatedAt: { $gte: sevenDaysAgo } }
      : { updatedAt: { $gte: sevenDaysAgo }, assignee: userId };

    const weeklyTasks = await Task.aggregate([
      { $match: weeklyMatchStage },
      {
        $group: {
          _id: { $dayOfWeek: '$updatedAt' },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] }
          },
          created: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Status Distribution (filtrée) — enRetard inclut les deadlines dépassées
    const statusDistribution = {
      enCours: await Project.countDocuments({ ...projectQuery, status: 'En cours' }),
      planifie: await Project.countDocuments({ ...projectQuery, status: 'Planifié' }),
      enRetard: delayedProjects,
      suspendu: await Project.countDocuments({ ...projectQuery, status: 'Suspendu' }),
      termine: await Project.countDocuments({ ...projectQuery, status: 'Terminé' })
    };

    res.json({
      success: true,
      data: {
        stats: {
          totalProjects,
          activeProjects,
          delayedProjects,
          delayedTasks,
          totalTasks,
          tasksInProgress,
          tasksDone,
          totalMembers,
          activeMembers,
          alertsCount: delayedProjects
        },
        recentProjects,
        recentTasks,
        weeklyTasks,
        statusDistribution,
        userRole // Info pour le frontend
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
