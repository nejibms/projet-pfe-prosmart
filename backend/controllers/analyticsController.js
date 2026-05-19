const Project = require('../models/Project');
const Task = require('../models/Task');

// @desc    Get global analytics data
// @route   GET /api/analytics
exports.getAnalytics = async (req, res) => {
  try {
    // Get all projects without role filtering
    const allProjects = await Project.find()
      .populate('manager', 'firstName lastName initials')
      .populate('members', 'firstName lastName initials')
      .sort({ updatedAt: -1 });

    // Get all tasks without role filtering
    const allTasks = await Task.find()
      .populate('project', 'name shortCode')
      .populate('assignee', 'firstName lastName initials')
      .sort({ priority: 1, updatedAt: -1 });

    // Calculate statistics
    const projectStats = {
      total: allProjects.length,
      enCours: allProjects.filter(p => p.status === 'En cours').length,
      enRetard: allProjects.filter(p => p.status === 'En retard').length,
      termine: allProjects.filter(p => p.status === 'Terminé').length,
      planifie: allProjects.filter(p => p.status === 'Planifié').length,
      suspendu: allProjects.filter(p => p.status === 'Suspendu').length,
    };

    const taskStats = {
      total: allTasks.length,
      todo: allTasks.filter(t => t.status === 'todo').length,
      inprogress: allTasks.filter(t => t.status === 'inprogress').length,
      blocked: allTasks.filter(t => t.status === 'blocked').length,
      done: allTasks.filter(t => t.status === 'done').length,
    };

    const completionRate = allTasks.length > 0 
      ? Math.round((taskStats.done / allTasks.length) * 100) 
      : 0;

    res.json({
      success: true,
      data: {
        projects: allProjects,
        tasks: allTasks,
        projectStats,
        taskStats,
        completionRate
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
