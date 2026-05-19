const Project = require('../models/Project');
const Task = require('../models/Task');
const User = require('../models/User');
const { createNotification } = require('./notificationController');

// @desc    Get all projects (filtrés par rôle)
// @route   GET /api/projects
exports.getProjects = async (req, res) => {
  try {
    const { status, search } = req.query;
    let query = {};

    // Mettre à jour automatiquement les projets dont la deadline est dépassée
    await Project.updateMany(
      {
        deadline: { $lt: new Date() },
        status: { $nin: ['Terminé', 'Suspendu', 'En retard'] }
      },
      { $set: { status: 'En retard' } }
    );

    // Filtrage par rôle: seuls Admin/Chef/Direction voient tout
    const isManager = ['Administrateur', 'Chef projet', 'Direction'].includes(req.user.role);
    
    if (!isManager) {
      // Membres (Développeur, Designer, etc.) voient UNIQUEMENT leurs projets
      // (où ils sont manager OU membre)
      query.$or = [
        { manager: req.user._id }, 
        { members: { $in: [req.user._id] } }
      ];
    }
    // Les managers (isManager) ont query = {} donc voient tout

    if (status && status !== 'Tous les statuts') query.status = status;
    if (search) query.name = { $regex: search, $options: 'i' };

    const projects = await Project.find(query)
      .populate('manager', 'firstName lastName initials')
      .populate('members', 'firstName lastName initials')
      .sort({ updatedAt: -1 });

    res.json({ success: true, count: projects.length, data: projects });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single project
// @route   GET /api/projects/:id
exports.getProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('manager', 'firstName lastName initials email role')
      .populate('members', 'firstName lastName initials email role skills workload');

    if (!project) {
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    }

    res.json({ success: true, data: project });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create project (+ tasks si fournis)
// @route   POST /api/projects
exports.createProject = async (req, res) => {
  try {
    const { tasks: taskList, ...projectData } = req.body;

    // Créer le projet
    const project = await Project.create(projectData);

    // Créer les tâches si fournies
    if (Array.isArray(taskList) && taskList.length > 0) {
      const tasksToCreate = taskList
        .filter(t => t.title && t.title.trim())
        .map(t => ({
          title: t.title.trim(),
          project: project._id,
          assignee: t.assignee || undefined,
          priority: t.priority || 'Moyenne',
          status: 'todo',
          duration: Number(t.duration) || 1,
        }));

      if (tasksToCreate.length > 0) {
        await Task.insertMany(tasksToCreate);
        await Project.findByIdAndUpdate(project._id, { totalTasks: tasksToCreate.length });
      }
    }

    const populated = await Project.findById(project._id)
      .populate('manager', 'firstName lastName initials')
      .populate('members', 'firstName lastName initials');

    // Send notification to manager
    if (project.manager) {
      await createNotification(
        project.manager,
        'project_assigned',
        'Nouveau projet assigné',
        `Vous avez été assigné comme chef de projet: ${project.name}`,
        project._id,
        'Project'
      );
    }

    // Send notification to members
    if (project.members && project.members.length > 0) {
      for (const memberId of project.members) {
        if (memberId.toString() !== project.manager?.toString()) {
          await createNotification(
            memberId,
            'project_assigned',
            'Nouveau projet assigné',
            `Vous avez été ajouté au projet: ${project.name}`,
            project._id,
            'Project'
          );
        }
      }
    }

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update project
// @route   PUT /api/projects/:id
exports.updateProject = async (req, res) => {
  try {
    const project = await Project.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    })
      .populate('manager', 'firstName lastName initials')
      .populate('members', 'firstName lastName initials');

    if (!project) {
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    }

    res.json({ success: true, data: project });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete project
// @route   DELETE /api/projects/:id
exports.deleteProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    }

    // Delete all tasks associated with this project
    await Task.deleteMany({ project: req.params.id });

    // Remove project from members' workload (decrement projectCount)
    if (project.members && project.members.length > 0) {
      await User.updateMany(
        { _id: { $in: project.members } },
        { $inc: { workload: -10 } }
      );
    }

    // Send notification to manager
    if (project.manager) {
      await createNotification(
        project.manager,
        'project_deleted',
        'Projet supprimé',
        `Le projet "${project.name}" a été supprimé.`,
        project._id,
        'Project'
      );
    }

    // Send notification to members
    if (project.members && project.members.length > 0) {
      for (const memberId of project.members) {
        if (memberId.toString() !== project.manager?.toString()) {
          await createNotification(
            memberId,
            'project_deleted',
            'Projet supprimé',
            `Le projet "${project.name}" a été supprimé.`,
            project._id,
            'Project'
          );
        }
      }
    }

    await Project.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: 'Projet supprimé avec succès. Tâches et assignations supprimées.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delay prediction for a project (PFE 5.2 logic)
// @route   GET /api/projects/:id/delay-prediction
exports.getDelayPrediction = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    }
    if (!project.startDate || !project.deadline) {
      return res.status(400).json({ success: false, message: 'Le projet doit avoir une date de début et une deadline' });
    }

    const now = new Date();
    const start = new Date(project.startDate);
    const deadline = new Date(project.deadline);

    const totalDays = Math.max(1, Math.round((deadline - start) / (1000 * 60 * 60 * 24)));
    const passedDays = Math.max(1, Math.round((now - start) / (1000 * 60 * 60 * 24)));
    const daysLeft = Math.max(0, Math.round((deadline - now) / (1000 * 60 * 60 * 24)));

    // --- Compter les tâches réelles depuis MongoDB ---
    const totalTasks = Math.max(1, await Task.countDocuments({ project: project._id }));
    const doneTasks  = await Task.countDocuments({ project: project._id, status: 'done' });
    const blockedTasks = await Task.countDocuments({ project: project._id, status: 'blocked' });

    // Tâches en cours : pondérées par leur avancement réel (ex: 60% = 0.6 tâche "équivalente")
    const inprogressList = await Task.find({ project: project._id, status: 'inprogress' }).select('progress').lean();
    const weightedInprogress = inprogressList.reduce((sum, t) => sum + (t.progress || 0) / 100, 0);

    // Progression réelle = tâches terminées + équivalent pondéré des tâches en cours
    const weightedDone = doneTasks + weightedInprogress;
    const remainingEquivalent = totalTasks - weightedDone;

    const expectedProgress = Math.min(100, (passedDays / totalDays) * 100);
    const actualProgress   = Math.min(100, (weightedDone / totalTasks) * 100);
    const delay = expectedProgress - actualProgress;

    // Vélocité basée sur les tâches réellement terminées (tâches/jour)
    const velocity = doneTasks > 0 ? doneTasks / passedDays : 0;

    // Estimation jours restants pour finir les tâches restantes
    let estimatedDaysToFinish;
    if (velocity > 0) {
      estimatedDaysToFinish = remainingEquivalent / velocity;
    } else {
      // Pas encore de vélocité: fallback = jours restants calendaires
      estimatedDaysToFinish = daysLeft > 0 ? daysLeft : totalDays * 0.5;
    }
    const totalEstimatedDuration = Math.round(passedDays + estimatedDaysToFinish);

    // --- Niveau de risque ---
    // Facteur tâches bloquées: chaque tâche bloquée ajoute du risque
    const blockedRatio = blockedTasks / totalTasks;
    let riskLevel = 'LOW';
    if (delay > 20 || blockedRatio > 0.3) {
      riskLevel = 'HIGH';
    } else if (delay > 10 || blockedRatio > 0.15 || daysLeft < 5 && actualProgress < 90) {
      riskLevel = 'MEDIUM';
    }
    const riskColor = riskLevel === 'HIGH' ? 'red' : riskLevel === 'MEDIUM' ? 'yellow' : 'green';

    // --- Suggestions intelligentes ---
    const suggestions = [];
    if (riskLevel === 'HIGH') {
      suggestions.push('Action immédiate requise — réunion d\'urgence avec l\'équipe');
      if (blockedTasks > 0) suggestions.push(`${blockedTasks} tâche${blockedTasks > 1 ? 's' : ''} bloquée${blockedTasks > 1 ? 's' : ''} — utiliser la suggestion IA pour réaffecter`);
      suggestions.push('Réduire le périmètre ou prolonger la deadline si possible');
      suggestions.push('Prioriser les tâches critiques et suspendre les tâches non essentielles');
    } else if (riskLevel === 'MEDIUM') {
      suggestions.push('Surveiller l\'avancement quotidiennement');
      if (blockedTasks > 0) suggestions.push(`Débloquer les ${blockedTasks} tâche${blockedTasks > 1 ? 's' : ''} bloquée${blockedTasks > 1 ? 's' : ''} en priorité`);
      suggestions.push('Maintenir le rythme actuel pour rattraper le retard');
    } else {
      suggestions.push('Le projet est sur la bonne voie — continuer ainsi');
      if (velocity > 0) suggestions.push(`Vélocité actuelle de ${Math.round(velocity * 100) / 100} tâches/jour — bonne cadence`);
    }

    res.json({
      success: true,
      data: {
        projectName: project.name,
        totalDays,
        passedDays,
        daysLeft,
        totalTasks,
        doneTasks,
        blockedTasks,
        inprogressTasks: inprogressList.length,
        weightedInprogress: Math.round(weightedInprogress * 10) / 10,
        remainingTasks: totalTasks - doneTasks,
        expectedProgress: Math.round(expectedProgress * 10) / 10,
        actualProgress:   Math.round(actualProgress   * 10) / 10,
        delay:            Math.round(delay             * 10) / 10,
        velocity:         Math.round(velocity          * 100) / 100,
        estimatedDaysToFinish: Math.round(estimatedDaysToFinish * 10) / 10,
        totalEstimatedDuration,
        riskLevel,
        riskColor,
        suggestions,
        deadline:  project.deadline,
        startDate: project.startDate,
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get project stats
// @route   GET /api/projects/stats/overview
exports.getProjectStats = async (req, res) => {
  try {
    const total = await Project.countDocuments();
    const enCours = await Project.countDocuments({ status: 'En cours' });
    const enRetard = await Project.countDocuments({ status: 'En retard' });
    const termines = await Project.countDocuments({ status: 'Terminé' });
    const planifies = await Project.countDocuments({ status: 'Planifié' });
    const suspendus = await Project.countDocuments({ status: 'Suspendu' });

    res.json({
      success: true,
      data: { total, enCours, enRetard, termines, planifies, suspendus }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
