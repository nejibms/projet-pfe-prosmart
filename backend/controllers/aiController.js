const Task = require('../models/Task');
const Project = require('../models/Project');
const User = require('../models/User');
const { computeDuration, computeRisk, computeReassignment } = require('../services/aiService');

// Estimation de la durée d'une tâche
exports.getEstimatedDuration = async (req, res) => {
  try {
    console.log('IA Request body:', req.body);
    const { task_id } = req.body;
    const estimatedHours = computeDuration(req.body);
    console.log('IA Calculated hours:', estimatedHours);

    if (task_id) {
      await Task.findByIdAndUpdate(task_id, { aiDurationEstimate: estimatedHours });
    }

    res.json({
      success: true,
      estimated_hours: estimatedHours
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Score de risque pour une tâche
exports.getRiskScore = async (req, res) => {
  try {
    const { project_id } = req.body;
    const { riskScore, delayProbability, earlyAlerts } = computeRisk(req.body);

    if (project_id) {
      await Project.findByIdAndUpdate(project_id, {
        aiRiskScore: riskScore,
        aiDelayProbability: delayProbability,
        aiAlerts: earlyAlerts
      });
    }

    res.json({
      success: true,
      risk_score: riskScore,
      delay_probability: delayProbability,
      early_alerts: earlyAlerts
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Dictionnaires de domaines pour la similarité sémantique
const DOMAIN_KEYWORDS = {
  'Data Science': ['data', 'machine', 'learning', 'python', 'pandas', 'analytics', 'dataset', 'modèle', 'model', 'scikit', 'tensorflow', 'ia', 'intelligence', 'ml', 'statistique', 'prédiction', 'classification', 'regression', 'neural', 'deep', 'analyse', 'notebook', 'jupyter', 'feature', 'algorithme', 'entraînement', 'training'],
  'DevOps': ['devops', 'docker', 'kubernetes', 'ci', 'cd', 'pipeline', 'déploiement', 'deploy', 'infrastructure', 'terraform', 'ansible', 'monitoring', 'helm', 'jenkins', 'gitlab', 'cloud', 'aws', 'azure', 'nginx', 'container', 'cluster', 'serveur'],
  'Frontend': ['frontend', 'react', 'vue', 'angular', 'css', 'html', 'interface', 'ui', 'ux', 'javascript', 'typescript', 'responsive', 'composant', 'component', 'design', 'page', 'formulaire', 'affichage', 'animation'],
  'Backend': ['backend', 'api', 'node', 'express', 'django', 'spring', 'rest', 'graphql', 'serveur', 'base', 'données', 'sql', 'nosql', 'mongodb', 'postgres', 'endpoint', 'route', 'controller', 'middleware', 'authentification', 'token'],
  'Design': ['design', 'figma', 'wireframe', 'prototype', 'visuel', 'graphique', 'maquette', 'logo', 'charte', 'illustration', 'mockup', 'layout', 'typographie', 'couleur'],
};

// Suggestion d'aide — basée sur les compétences du membre actuel assigné à la tâche
exports.getReassignmentSuggestions = async (req, res) => {
  try {
    const { task_id } = req.body;

    let taskTitle = '';
    let taskCategory = '';
    let currentAssigneeId = null;

    if (task_id) {
      const task = await Task.findById(task_id).populate('assignee', '_id');
      if (task) {
        taskTitle = task.title || '';
        taskCategory = task.category || '';
        if (task.assignee) {
          currentAssigneeId = task.assignee._id.toString();
        }
      }
    }

    // --- Construire le profil de référence : le membre actuellement assigné ---
    let referenceProfile = '';
    let referenceRole = '';
    let referenceSkills = [];
    let referenceDomain = null;

    if (currentAssigneeId) {
      const assignee = await User.findById(currentAssigneeId).select('role skills').lean();
      if (assignee) {
        referenceRole = (assignee.role || '').toLowerCase();
        referenceSkills = assignee.skills || [];
        const assigneeSkillsText = referenceSkills.join(' ').toLowerCase();

        // Historique des tâches de l'assignee pour enrichir son profil
        const assigneeTasks = await Task.find({ assignee: currentAssigneeId })
          .select('description title category').limit(15).lean();
        const assigneeTaskText = assigneeTasks
          .map(t => `${t.title || ''} ${t.description || ''} ${t.category || ''}`)
          .join(' ').toLowerCase();

        referenceProfile = `${referenceRole} ${assigneeSkillsText} ${assigneeTaskText} ${taskTitle} ${taskCategory}`.toLowerCase();

        // Détecter le domaine du membre assigné
        let maxDomainMatches = 0;
        for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
          const matches = keywords.filter(kw => referenceProfile.includes(kw)).length;
          if (matches > maxDomainMatches) {
            maxDomainMatches = matches;
            referenceDomain = domain;
          }
        }
      }
    }

    // Si pas d'assignee, utiliser la description de la tâche comme fallback
    if (!referenceProfile) {
      referenceProfile = `${taskTitle} ${taskCategory}`.toLowerCase();
      let maxDomainMatches = 0;
      for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
        const matches = keywords.filter(kw => referenceProfile.includes(kw)).length;
        if (matches > maxDomainMatches) {
          maxDomainMatches = matches;
          referenceDomain = domain;
        }
      }
    }

    const referenceWords = referenceProfile.split(/\s+/).filter(w => w.length > 2);

    // Charger tous les membres actifs (sauf l'assignee actuel)
    const allMembers = await User.find({
      status: 'active',
      ...(currentAssigneeId ? { _id: { $ne: currentAssigneeId } } : {})
    }).select('_id firstName lastName role skills workload');

    const membersWithScore = await Promise.all(
      allMembers.map(async (m) => {
        // Tâches actives réelles
        const activeTasks = await Task.countDocuments({
          assignee: m._id,
          status: { $in: ['todo', 'inprogress', 'blocked'] }
        });
        const realWorkload = Math.min(100, activeTasks * 20);

        // Profil du candidat: rôle + compétences + historique tâches
        const candidateSkills = (m.skills || []).join(' ').toLowerCase();
        const candidateRole = m.role.toLowerCase();
        const candidateTasks = await Task.find({ assignee: m._id })
          .select('description title category').limit(15).lean();
        const candidateTaskText = candidateTasks
          .map(t => `${t.title || ''} ${t.description || ''} ${t.category || ''}`)
          .join(' ').toLowerCase();

        const candidateProfile = `${candidateRole} ${candidateSkills} ${candidateTaskText}`;
        const candidateWords = candidateProfile.split(/\s+/).filter(w => w.length > 2);

        // Similarité: compétences du candidat vs profil de référence (assignee actuel)
        let similarityScore = 0;
        const matchedWords = [];
        referenceWords.forEach(word => {
          if (candidateWords.some(cw => cw === word || cw.includes(word) || word.includes(cw))) {
            similarityScore += 1;
            if (!matchedWords.includes(word)) matchedWords.push(word);
          }
        });

        // Bonus domaine: même domaine que l'assignee actuel = forte compatibilité
        if (referenceDomain) {
          const domainKws = DOMAIN_KEYWORDS[referenceDomain];
          const domainMatches = domainKws.filter(kw => candidateProfile.includes(kw)).length;
          if (domainMatches > 0) {
            similarityScore += domainMatches * 3; // Bonus fort: même domaine
          }
        }

        // Bonus compétences communes directes avec l'assignee
        if (referenceSkills.length > 0) {
          const candidateSkillsList = (m.skills || []).map(s => s.toLowerCase());
          const sharedSkills = referenceSkills.filter(s =>
            candidateSkillsList.some(cs => cs.includes(s.toLowerCase()) || s.toLowerCase().includes(cs))
          );
          similarityScore += sharedSkills.length * 4; // Bonus très fort: même compétences exactes
          sharedSkills.forEach(s => { if (!matchedWords.includes(s)) matchedWords.push(s); });
        }

        return {
          id: m._id.toString(),
          name: `${m.firstName} ${m.lastName}`,
          role: m.role,
          skills: m.skills || [],
          workload: realWorkload,
          activeTasks,
          similarityScore,
          matchedWords: matchedWords.slice(0, 6)
        };
      })
    );

    // Trier: similarité d'abord, puis disponibilité
    membersWithScore.sort((a, b) => {
      if (b.similarityScore !== a.similarityScore) return b.similarityScore - a.similarityScore;
      return a.activeTasks - b.activeTasks;
    });

    const candidates = membersWithScore;

    const { rankedSuggestions, overloadDetected } = computeReassignment({
      current_members: candidates
    });

    // Enrichir les suggestions avec les infos de similarité
    const suggestionsWithMatch = rankedSuggestions.map(s => {
      const candidate = candidates.find(m => m.id === s.id);
      return {
        ...s,
        skills: candidate?.skills || [],
        similarity_score: candidate?.similarityScore ?? 0,
        matched_words: candidate?.matchedWords ?? [],
        description_based: true
      };
    });

    if (task_id) {
      await Task.findByIdAndUpdate(task_id, {
        aiSuggestions: rankedSuggestions,
        overloadWarning: overloadDetected
      });
    }

    res.json({
      success: true,
      ranked_suggestions: suggestionsWithMatch,
      overload_detected: overloadDetected,
      filter_applied: 'assignee_skills_similarity',
      reference_domain: referenceDomain,
      reference_role: referenceRole,
      reference_skills: referenceSkills,
      matched_count: candidates.filter(m => m.similarityScore > 0).length
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
