const Task = require('../models/Task');
const Project = require('../models/Project');
const User = require('../models/User');
const { createNotification } = require('./notificationController');
const { VALID_TASK_TRANSITIONS } = require('../utils/permissions');
const { mailDeclarationSubmitted, mailDeclarationReviewed, mailTaskAssigned } = require('../utils/mailer');

// Recalcule et sauvegarde la progression d'un projet depuis ses tâches
const recalculateProjectProgress = async (projectId) => {
  if (!projectId) return;
  const total = await Task.countDocuments({ project: projectId });
  const completed = await Task.countDocuments({ project: projectId, status: 'done' });
  const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
  // Mise à jour status auto: Terminé si 100%, sinon synchronise avec état réel
  let status;
  if (progress === 100) {
    status = 'Terminé';
  } else {
    // Récupérer l'état réel des tâches restantes
    const remaining = await Task.findOne({ project: projectId, status: { $ne: 'done' } });
    status = remaining ? 'En cours' : 'Terminé';
  }
  await Project.findByIdAndUpdate(projectId, { progress, ...(status ? { status } : {}) });
};

// Recalcule et sauvegarde le workload réel d'un membre depuis ses tâches actives
const recalculateWorkload = async (userId) => {
  if (!userId) return;
  const activeTasks = await Task.countDocuments({
    assignee: userId,
    status: { $in: ['todo', 'inprogress', 'blocked'] }
  });
  const workload = Math.min(Math.round((activeTasks / 5) * 100), 100);
  await User.findByIdAndUpdate(userId, { workload });
};

// @desc    Get all tasks (with filters, filtré par rôle)
// @route   GET /api/tasks
exports.getTasks = async (req, res) => {
  try {
    const { status, project, assignee, priority, search } = req.query;
    let query = {};

    // Filtrage par rôle: seuls Admin/Chef/Direction voient tout
    const isManager = ['Administrateur', 'Chef projet', 'Direction'].includes(req.user.role);
    
    if (!isManager) {
      // Membres voient UNIQUEMENT leurs tâches assignées
      query.assignee = req.user._id;
    }
    // Les managers ont query = {} donc voient tout

    if (status) query.status = status;
    if (project) query.project = project;
    if (assignee && isManager) query.assignee = assignee;
    if (priority) query.priority = priority;
    if (search) query.title = { $regex: search, $options: 'i' };

    const tasks = await Task.find(query)
      .populate('project', 'name shortCode color')
      .populate('assignee', 'firstName lastName initials')
      .populate('dependencies', 'title status')
      .sort({ priority: 1, updatedAt: -1 });

    res.json({ success: true, count: tasks.length, data: tasks });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get tasks grouped by status (for Kanban, filtré par rôle)
// @route   GET /api/tasks/kanban
exports.getTasksKanban = async (req, res) => {
  try {
    const { project } = req.query;
    let query = {};

    // Filtrage par rôle: seuls Admin/Chef/Direction voient tout
    const isManager = ['Administrateur', 'Chef projet', 'Direction'].includes(req.user.role);
    
    if (!isManager) {
      // Membres voient UNIQUEMENT leurs tâches assignées
      query.assignee = req.user._id;
    }
    // Les managers ont query = {} donc voient tout

    if (project) query.project = project;

    const tasks = await Task.find(query)
      .populate('project', 'name shortCode')
      .populate('assignee', 'firstName lastName initials')
      .sort({ priority: 1, createdAt: -1 });

    const kanban = {
      todo: tasks.filter(t => t.status === 'todo'),
      inprogress: tasks.filter(t => t.status === 'inprogress'),
      blocked: tasks.filter(t => t.status === 'blocked'),
      done: tasks.filter(t => t.status === 'done')
    };

    res.json({ success: true, data: kanban });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single task
// @route   GET /api/tasks/:id
exports.getTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate('project', 'name shortCode color')
      .populate('assignee', 'firstName lastName initials email')
      .populate('dependencies', 'title status');

    if (!task) {
      return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    }

    res.json({ success: true, data: task });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create task
// @route   POST /api/tasks
exports.createTask = async (req, res) => {
  try {
    if (!req.body.project) {
      return res.status(400).json({ success: false, message: 'Le projet est requis' });
    }
    if (!req.body.title || !req.body.title.trim()) {
      return res.status(400).json({ success: false, message: 'Le titre est requis' });
    }
    const task = await Task.create(req.body);

    // Recalculate project progress after task creation
    await recalculateProjectProgress(task.project);

    const populated = await Task.findById(task._id)
      .populate('project', 'name shortCode')
      .populate('assignee', 'firstName lastName initials');

    // Recalculate workload + notifications pour le membre assigné
    if (task.assignee) {
      await recalculateWorkload(task.assignee);

      // Notification in-app
      await createNotification(
        task.assignee,
        'task_assigned',
        'Nouvelle tâche assignée',
        `Vous avez reçu une nouvelle tâche : "${task.title}"`,
        task._id,
        'Task'
      );

      // Email via n8n (non-bloquant)
      const assigneeMember = await User.findById(task.assignee).select('firstName lastName email contactEmail').lean();
      if (assigneeMember) {
        mailTaskAssigned({
          taskId:            task._id,
          taskTitle:         task.title,
          priority:          task.priority,
          category:          task.category,
          deadline:          task.deadline,
          memberName:        `${assigneeMember.firstName} ${assigneeMember.lastName}`,
          memberContactEmail: assigneeMember.contactEmail || '',
          memberEmail: assigneeMember.email,
          assignedBy: req.user.firstName + ' ' + req.user.lastName,
        });
      }
    }

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update task (avec notifications lors du changement d'assignee)
// @route   PUT /api/tasks/:id
exports.updateTask = async (req, res) => {
  try {
    const oldTask = await Task.findById(req.params.id);
    if (!oldTask) {
      return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    }

    const oldAssignee = oldTask.assignee ? oldTask.assignee.toString() : null;

    const task = await Task.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    })
      .populate('project', 'name shortCode')
      .populate('assignee', 'firstName lastName initials');

    // Recalculate workload for old and new assignees if changed
    const newAssignee = req.body.assignee ? req.body.assignee.toString() : oldAssignee;
    if (oldAssignee && oldAssignee !== newAssignee) {
      await recalculateWorkload(oldAssignee);
    }
    if (newAssignee) {
      await recalculateWorkload(newAssignee);
    }

    // Recalculate project progress if status changed
    if (req.body.status && req.body.status !== oldTask.status) {
      await recalculateProjectProgress(oldTask.project);
    }

    // Notification + Email pour le nouvel assigné (si changement d'assigné)
    if (req.body.assignee && newAssignee !== oldAssignee) {
      await createNotification(
        newAssignee,
        'task_assigned',
        'Nouvelle tâche assignée',
        `Vous avez été assigné à la tâche : "${task.title}"`,
        task._id,
        'Task'
      );

      const assigneeMember = await User.findById(newAssignee).select('firstName lastName email contactEmail').lean();
      if (assigneeMember) {
        mailTaskAssigned({
          taskId:             task._id,
          taskTitle:          task.title,
          priority:           task.priority,
          category:           task.category,
          deadline:           task.deadline,
          memberName:         `${assigneeMember.firstName} ${assigneeMember.lastName}`,
          memberContactEmail: assigneeMember.contactEmail || '',
          memberEmail:        assigneeMember.email,
          assignedBy:         `${req.user.firstName} ${req.user.lastName}`,
        });
      }
    }

    res.json({ success: true, data: task });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update task status (Kanban drag & drop)
// @route   PUT /api/tasks/:id/status
exports.updateTaskStatus = async (req, res) => {
  try {
    const { status, blockedBy } = req.body;
    const oldTask = await Task.findById(req.params.id);

    if (!oldTask) {
      return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    }

    // Enforce one-way task flow
    const allowed = VALID_TASK_TRANSITIONS[oldTask.status] || [];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Transition invalide: ${oldTask.status} → ${status}. Transitions autorisées: ${allowed.join(', ') || 'aucune (état final)'}`
      });
    }

    const wasNotDone = oldTask.status !== 'done';
    const isNowDone = status === 'done';

    // Update task status (+ blockedBy si fourni)
    const updates = { status };
    if (blockedBy !== undefined) updates.blockedBy = blockedBy;
    if (isNowDone) {
      updates.progress = 100;
    }

    const task = await Task.findByIdAndUpdate(req.params.id, updates, { new: true })
      .populate('project', 'name shortCode')
      .populate('assignee', 'firstName lastName initials');

    // Recalculate project progress after status change
    await recalculateProjectProgress(task.project._id || task.project);

    // Recalculate workload after status change
    if (task.assignee) {
      await recalculateWorkload(task.assignee._id || task.assignee);
    }

    res.json({ success: true, data: task });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete task
// @route   DELETE /api/tasks/:id
exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    }

    const assigneeId = task.assignee;
    const projectId = task.project;
    await Task.findByIdAndDelete(req.params.id);

    // Recalculate project progress after deletion
    await recalculateProjectProgress(projectId);

    // Decrement workload for the assignee
    if (assigneeId) {
      await User.findByIdAndUpdate(assigneeId, { $inc: { workload: -5 } });
      
      // Send notification to assignee
      await createNotification(
        assigneeId,
        'task_deleted',
        'Tâche supprimée',
        `La tâche "${task.title}" a été supprimée.`,
        task._id,
        'Task'
      );
    }

    res.json({ success: true, message: 'Tâche supprimée avec succès. Workload mis à jour.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get task stats
// @route   GET /api/tasks/stats/overview
exports.getTaskStats = async (req, res) => {
  try {
    const total = await Task.countDocuments();
    const todo = await Task.countDocuments({ status: 'todo' });
    const inprogress = await Task.countDocuments({ status: 'inprogress' });
    const blocked = await Task.countDocuments({ status: 'blocked' });
    const done = await Task.countDocuments({ status: 'done' });

    res.json({
      success: true,
      data: { total, todo, inprogress, blocked, done }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a declaration for a task
// @route   POST /api/tasks/:id/declaration
exports.createDeclaration = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'La raison de la déclaration est requise' });
    }

    const task = await Task.findById(req.params.id).populate('project', 'manager');
    if (!task) {
      return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    }

    // Check if the user is the assignee
    if (!task.assignee || task.assignee.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Vous n\'êtes pas assigné à cette tâche' });
    }

    // Check if task is in todo status
    if (task.status !== 'todo') {
      return res.status(400).json({ success: false, message: 'La déclaration n\'est possible que pour les tâches à faire' });
    }

    // Check if a declaration already exists
    if (task.declarationStatus !== 'none') {
      return res.status(400).json({ success: false, message: 'Une déclaration existe déjà pour cette tâche' });
    }

    // Update task with declaration
    task.declaration = reason.trim();
    task.declarationStatus = 'pending';
    task.declaredBy = req.user._id;
    task.declaredAt = new Date();
    await task.save();

    // Send notification to admin and project manager
    const project = await Project.findById(task.project).populate('manager');
    
    // Notify project manager
    if (project && project.manager) {
      await createNotification(
        project.manager._id,
        'task_declaration',
        'Nouvelle déclaration de tâche',
        `${req.user.fullName} a fait une déclaration pour la tâche "${task.title}"`,
        task._id,
        'Task'
      );
    }

    // Notify all admins
    const admins = await User.find({ role: 'Administrateur' });
    for (const admin of admins) {
      if (admin._id.toString() !== project?.manager?._id.toString()) {
        await createNotification(
          admin._id,
          'task_declaration',
          'Nouvelle déclaration de tâche',
          `${req.user.fullName} a fait une déclaration pour la tâche "${task.title}"`,
          task._id,
          'Task'
        );
      }
    }

    // Email via n8n aux admins (non-bloquant)
    mailDeclarationSubmitted({
      taskId:             task._id,
      taskTitle:          task.title,
      memberName:         `${req.user.firstName} ${req.user.lastName}`,
      memberEmail:        req.user.email,
      memberContactEmail: req.user.contactEmail || '',
      reason:             reason.trim(),
    });

    res.json({ success: true, message: 'Déclaration envoyée avec succès' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Review a declaration (accept/reject)
// @route   PUT /api/tasks/:id/declaration/review
exports.reviewDeclaration = async (req, res) => {
  try {
    const { status, reviewComment } = req.body;
    
    if (!status || !['accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Statut invalide (accepted ou rejected requis)' });
    }

    const task = await Task.findById(req.params.id).populate('project', 'manager').populate('declaredBy', 'firstName lastName');
    if (!task) {
      return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    }

    // Check if declaration exists and is pending
    if (task.declarationStatus !== 'pending') {
      return res.status(400).json({ success: false, message: 'Aucune déclaration en attente pour cette tâche' });
    }

    // Check if user is admin or project manager
    const project = await Project.findById(task.project).populate('manager');
    const isAdmin = req.user.role === 'Administrateur';
    const isProjectManager = project && project.manager && project.manager._id?.toString() === req.user._id.toString();

    if (!isAdmin && !isProjectManager) {
      return res.status(403).json({ success: false, message: 'Vous n\'avez pas la permission de revoir cette déclaration' });
    }

    // Update task with review
    task.declarationStatus = status;
    task.reviewedBy = req.user._id;
    task.reviewedAt = new Date();
    task.reviewComment = reviewComment || '';
    await task.save();

    // Send notification to the member who made the declaration
    const notificationTitle = status === 'accepted' 
      ? 'Déclaration acceptée' 
      : 'Déclaration refusée';
    const notificationMessage = status === 'accepted'
      ? `Votre déclaration pour la tâche "${task.title}" a été acceptée.`
      : `Votre déclaration pour la tâche "${task.title}" a été refusée. ${reviewComment ? 'Raison: ' + reviewComment : ''}`;

    const declaredById = task.declaredBy?._id || task.declaredBy;
    if (declaredById) {
      // Notification in-app
      await createNotification(
        declaredById,
        status === 'accepted' ? 'declaration_accepted' : 'declaration_rejected',
        notificationTitle,
        notificationMessage,
        task._id,
        'Task'
      );

      // Email via n8n au membre (non-bloquant)
      const declaredByUser = await User.findById(declaredById).select('firstName lastName email contactEmail').lean();
      if (declaredByUser) {
        mailDeclarationReviewed({
          taskId:             task._id,
          taskTitle:          task.title,
          status,
          memberName:         `${declaredByUser.firstName} ${declaredByUser.lastName}`,
          memberEmail:        declaredByUser.email,
          memberContactEmail: declaredByUser.contactEmail || '',
          reviewComment: reviewComment || '',
          reviewedBy:   `${req.user.firstName} ${req.user.lastName}`,
        });
      }
    }

    res.json({ success: true, message: `Déclaration ${status === 'accepted' ? 'acceptée' : 'refusée'} avec succès` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
