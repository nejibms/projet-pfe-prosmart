require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const dns = require('dns');
const dnsPromises = require('dns/promises');

// Forcer la résolution DNS via Google DNS pour contourner le DNS local
const googleResolver = new dns.Resolver();
googleResolver.setServers(['8.8.8.8', '8.8.4.4']);

const googleResolverPromises = new dnsPromises.Resolver();
googleResolverPromises.setServers(['8.8.8.8', '8.8.4.4']);

// Patcher dns.lookup (callback)
const originalLookup = dns.lookup;
dns.lookup = function(hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  googleResolver.resolve4(hostname, (err, addresses) => {
    if (err) return originalLookup(hostname, options, callback);
    callback(null, addresses[0], 4);
  });
};

// Patcher dns.resolveSrv (callback)
dns.resolveSrv = function(hostname, callback) {
  googleResolver.resolveSrv(hostname, callback);
};

// Patcher dns.promises.resolveSrv (promises - utilisé par mongodb driver)
dnsPromises.resolveSrv = function(hostname) {
  return googleResolverPromises.resolveSrv(hostname);
};

// Patcher dns.promises.resolve4
dnsPromises.resolve4 = function(hostname, options) {
  return googleResolverPromises.resolve4(hostname, options);
};

// Patcher dns.promises.resolveTxt (requis par mongodb+srv)
dnsPromises.resolveTxt = function(hostname, options) {
  return googleResolverPromises.resolveTxt(hostname, options);
};

// Patcher dns.resolveTxt (callback)
dns.resolveTxt = function(hostname, callback) {
  googleResolver.resolveTxt(hostname, callback);
};

const mongoose = require('mongoose');
const User = require('./models/User');
const Project = require('./models/Project');
const Task = require('./models/Task');
const Notification = require('./models/Notification');

const seed = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connecté à MongoDB');

    // 1. Garder les utilisateurs existants
    const users = await User.find();
    console.log(`👥 ${users.length} utilisateurs trouvés`);

    if (users.length === 0) {
      console.log('❌ Aucun utilisateur trouvé. Créez d\'abord des utilisateurs.');
      process.exit(1);
    }

    // Identifier les rôles
    const admins = users.filter(u => u.role === 'Administrateur');
    const chefs = users.filter(u => u.role === 'Chef projet');
    const devs = users.filter(u => u.role === 'Développeur');
    const directions = users.filter(u => u.role === 'Direction');

    console.log(`   Admins: ${admins.length}, Chefs: ${chefs.length}, Devs: ${devs.length}, Direction: ${directions.length}`);

    // 2. Supprimer projets, tâches et notifications
    await Project.deleteMany({});
    await Task.deleteMany({});
    await Notification.deleteMany({});
    console.log('🗑️  Projets, tâches et notifications supprimés');

    // Reset workload des utilisateurs
    await User.updateMany({}, { workload: 0 });
    console.log('🔄 Workload réinitialisé');

    // 3. Créer des projets
    const manager1 = chefs.length > 0 ? chefs[0]._id : admins[0]._id;
    const manager2 = chefs.length > 1 ? chefs[1]._id : (devs.length > 0 ? devs[0]._id : admins[0]._id);

    const memberIds = devs.slice(0, 4).map(d => d._id);
    const allMemberIds = [manager1, ...memberIds];

    const projects = await Project.insertMany([
      {
        name: 'Application E-Commerce',
        description: 'Développement d\'une plateforme e-commerce complète avec panier, paiement et gestion des commandes',
        shortCode: 'ECO',
        status: 'En cours',
        priority: 'Haute',
        progress: 35,
        budget: 75000,
        deadline: new Date('2026-08-15'),
        startDate: new Date('2026-03-01'),
        manager: manager1,
        members: allMemberIds,
        color: '#6EE7B7',
        completedTasks: 5,
        totalTasks: 14
      },
      {
        name: 'Système de Gestion RH',
        description: 'Application de gestion des ressources humaines : congés, paie, évaluations, recrutement',
        shortCode: 'RH',
        status: 'En cours',
        priority: 'Moyenne',
        progress: 20,
        budget: 50000,
        deadline: new Date('2026-09-30'),
        startDate: new Date('2026-04-01'),
        manager: manager2,
        members: allMemberIds,
        color: '#93C5FD',
        completedTasks: 2,
        totalTasks: 10
      },
      {
        name: 'Mobile App Dashboard',
        description: 'Application mobile de tableau de bord pour le suivi en temps réel des KPIs et métriques',
        shortCode: 'MAD',
        status: 'Planifié',
        priority: 'Basse',
        progress: 0,
        budget: 30000,
        deadline: new Date('2026-12-31'),
        startDate: new Date('2026-06-01'),
        manager: manager1,
        members: memberIds.slice(0, 2),
        color: '#FCA5A5',
        completedTasks: 0,
        totalTasks: 8
      },
      {
        name: 'Portail Client',
        description: 'Portail self-service pour les clients : suivi des commandes, support, facturation',
        shortCode: 'PCL',
        status: 'En retard',
        priority: 'Haute',
        progress: 10,
        budget: 45000,
        deadline: new Date('2026-05-01'),
        startDate: new Date('2026-01-15'),
        manager: manager2,
        members: allMemberIds,
        color: '#FDE68A',
        completedTasks: 1,
        totalTasks: 12
      }
    ]);
    console.log(`📦 ${projects.length} projets créés`);

    // 4. Créer des tâches
    const assignee1 = devs.length > 0 ? devs[0]._id : admins[0]._id;
    const assignee2 = devs.length > 1 ? devs[1]._id : admins[0]._id;
    const assignee3 = devs.length > 2 ? devs[2]._id : admins[0]._id;
    const assignee4 = devs.length > 3 ? devs[3]._id : admins[0]._id;

    const tasks = [
      // Projet E-Commerce (index 0)
      { title: 'Conception base de données', description: 'Modéliser la base de données pour les produits, commandes et utilisateurs', status: 'done', priority: 'Haute', category: 'Database', progress: 100, project: projects[0]._id, assignee: assignee1, duration: 5, deadline: new Date('2026-03-20'), startDate: new Date('2026-03-01') },
      { title: 'API Authentification', description: 'Développer les endpoints d\'inscription, connexion et gestion des tokens JWT', status: 'done', priority: 'Haute', category: 'Backend', progress: 100, project: projects[0]._id, assignee: assignee2, duration: 4, deadline: new Date('2026-03-25'), startDate: new Date('2026-03-05') },
      { title: 'Page d\'accueil', description: 'Créer la page d\'accueil avec carrousel, produits vedettes et catégories', status: 'inprogress', priority: 'Moyenne', category: 'Design', progress: 60, project: projects[0]._id, assignee: assignee3, duration: 6, deadline: new Date('2026-04-15'), startDate: new Date('2026-03-15') },
      { title: 'Système de panier', description: 'Implémenter le panier d\'achat avec ajout, suppression et calcul du total', status: 'inprogress', priority: 'Haute', category: 'Dev', progress: 40, project: projects[0]._id, assignee: assignee1, duration: 7, deadline: new Date('2026-04-20'), startDate: new Date('2026-03-20') },
      { title: 'Intégration paiement', description: 'Intégrer Stripe pour le paiement en ligne des commandes', status: 'todo', priority: 'Haute', category: 'Backend', progress: 0, project: projects[0]._id, assignee: assignee2, duration: 8, deadline: new Date('2026-05-10'), startDate: new Date('2026-04-01') },
      { title: 'Gestion des commandes', description: 'Développer le back-office pour la gestion et le suivi des commandes', status: 'todo', priority: 'Moyenne', category: 'Dev', progress: 0, project: projects[0]._id, assignee: assignee4, duration: 6, deadline: new Date('2026-05-15'), startDate: new Date('2026-04-10') },
      { title: 'Tests unitaires API', description: 'Écrire les tests unitaires pour tous les endpoints de l\'API', status: 'todo', priority: 'Moyenne', category: 'Test', progress: 0, project: projects[0]._id, assignee: assignee3, duration: 5, deadline: new Date('2026-05-20'), startDate: new Date('2026-04-15') },
      { title: 'Documentation technique', description: 'Rédiger la documentation technique de l\'API et des composants', status: 'todo', priority: 'Basse', category: 'Documentation', progress: 0, project: projects[0]._id, assignee: assignee1, duration: 4, deadline: new Date('2026-06-01'), startDate: new Date('2026-05-01') },
      { title: 'Optimisation SEO', description: 'Optimiser le référencement des pages produits et de l\'accueil', status: 'blocked', priority: 'Basse', category: 'Dev', progress: 10, project: projects[0]._id, assignee: assignee4, duration: 3, deadline: new Date('2026-05-30'), startDate: new Date('2026-04-20'), blockedBy: 'En attente de la finalisation du design' },
      { title: 'Système de recherche', description: 'Implémenter la recherche avancée avec filtres et autocomplete', status: 'todo', priority: 'Moyenne', category: 'Dev', progress: 0, project: projects[0]._id, assignee: assignee2, duration: 5, deadline: new Date('2026-05-25'), startDate: new Date('2026-04-25') },
      { title: 'Notifications push', description: 'Ajouter les notifications push pour les mises à jour de commande', status: 'todo', priority: 'Basse', category: 'Dev', progress: 0, project: projects[0]._id, assignee: assignee3, duration: 4, deadline: new Date('2026-06-10'), startDate: new Date('2026-05-10') },
      { title: 'Panel Admin', description: 'Créer le tableau de bord d\'administration avec statistiques', status: 'inprogress', priority: 'Haute', category: 'Dev', progress: 30, project: projects[0]._id, assignee: assignee1, duration: 10, deadline: new Date('2026-05-30'), startDate: new Date('2026-04-01') },
      { title: 'Système d\'avis clients', description: 'Développer le système de notation et d\'avis sur les produits', status: 'todo', priority: 'Basse', category: 'Feature', progress: 0, project: projects[0]._id, assignee: assignee4, duration: 4, deadline: new Date('2026-06-15'), startDate: new Date('2026-05-15') },
      { title: 'Déploiement production', description: 'Configurer le serveur de production et déployer l\'application', status: 'todo', priority: 'Haute', category: 'DevOps', progress: 0, project: projects[0]._id, assignee: assignee2, duration: 3, deadline: new Date('2026-07-01'), startDate: new Date('2026-06-20') },

      // Projet RH (index 1)
      { title: 'Modèle de données RH', description: 'Concevoir le schéma de base de données pour les employés, congés et paie', status: 'done', priority: 'Haute', category: 'Database', progress: 100, project: projects[1]._id, assignee: assignee1, duration: 4, deadline: new Date('2026-04-15'), startDate: new Date('2026-04-01') },
      { title: 'Module de congés', description: 'Développer le module de demande et validation des congés', status: 'inprogress', priority: 'Haute', category: 'Dev', progress: 50, project: projects[1]._id, assignee: assignee2, duration: 8, deadline: new Date('2026-05-15'), startDate: new Date('2026-04-10') },
      { title: 'Calcul de paie', description: 'Implémenter le moteur de calcul de la paie avec charges sociales', status: 'todo', priority: 'Haute', category: 'Backend', progress: 0, project: projects[1]._id, assignee: assignee3, duration: 10, deadline: new Date('2026-06-30'), startDate: new Date('2026-05-01') },
      { title: 'Interface évaluations', description: 'Créer l\'interface de gestion des évaluations annuelles', status: 'todo', priority: 'Moyenne', category: 'Design', progress: 0, project: projects[1]._id, assignee: assignee4, duration: 6, deadline: new Date('2026-07-15'), startDate: new Date('2026-05-15') },
      { title: 'Module recrutement', description: 'Développer le module de suivi des candidatures et recrutement', status: 'todo', priority: 'Moyenne', category: 'Feature', progress: 0, project: projects[1]._id, assignee: assignee1, duration: 7, deadline: new Date('2026-08-01'), startDate: new Date('2026-06-01') },
      { title: 'Tableau de bord RH', description: 'Créer le tableau de bord avec KPIs et statistiques RH', status: 'todo', priority: 'Basse', category: 'Dev', progress: 0, project: projects[1]._id, assignee: assignee2, duration: 5, deadline: new Date('2026-08-15'), startDate: new Date('2026-06-15') },
      { title: 'Export PDF fiches de paie', description: 'Générer les fiches de paie en format PDF', status: 'done', priority: 'Moyenne', category: 'Dev', progress: 100, project: projects[1]._id, assignee: assignee3, duration: 3, deadline: new Date('2026-05-10'), startDate: new Date('2026-04-20') },
      { title: 'Notifications email', description: 'Configurer les notifications par email pour les événements RH', status: 'todo', priority: 'Basse', category: 'Dev', progress: 0, project: projects[1]._id, assignee: assignee4, duration: 4, deadline: new Date('2026-07-30'), startDate: new Date('2026-06-10') },
      { title: 'Tests d\'intégration', description: 'Écrire les tests d\'intégration pour tous les modules RH', status: 'todo', priority: 'Moyenne', category: 'Test', progress: 0, project: projects[1]._id, assignee: assignee1, duration: 5, deadline: new Date('2026-09-01'), startDate: new Date('2026-08-01') },
      { title: 'Documentation utilisateur', description: 'Rédiger le manuel d\'utilisation pour les employés et RH', status: 'todo', priority: 'Basse', category: 'Documentation', progress: 0, project: projects[1]._id, assignee: assignee2, duration: 4, deadline: new Date('2026-09-15'), startDate: new Date('2026-08-15') },

      // Projet Mobile App (index 2)
      { title: 'Maquettes UI/UX', description: 'Créer les maquettes Figma pour l\'application mobile', status: 'todo', priority: 'Haute', category: 'Design', progress: 0, project: projects[2]._id, assignee: assignee3, duration: 5, deadline: new Date('2026-06-30'), startDate: new Date('2026-06-01') },
      { title: 'Architecture mobile', description: 'Définir l\'architecture technique de l\'application mobile', status: 'todo', priority: 'Haute', category: 'Dev', progress: 0, project: projects[2]._id, assignee: assignee1, duration: 3, deadline: new Date('2026-06-20'), startDate: new Date('2026-06-01') },
      { title: 'Écran de connexion', description: 'Développer l\'écran de connexion et d\'authentification', status: 'todo', priority: 'Moyenne', category: 'Dev', progress: 0, project: projects[2]._id, assignee: assignee2, duration: 4, deadline: new Date('2026-07-15'), startDate: new Date('2026-06-15') },
      { title: 'Widgets KPIs', description: 'Créer les widgets de visualisation des KPIs', status: 'todo', priority: 'Moyenne', category: 'Feature', progress: 0, project: projects[2]._id, assignee: assignee4, duration: 6, deadline: new Date('2026-08-01'), startDate: new Date('2026-07-01') },
      { title: 'Graphiques temps réel', description: 'Implémenter les graphiques de données en temps réel', status: 'todo', priority: 'Haute', category: 'Dev', progress: 0, project: projects[2]._id, assignee: assignee1, duration: 7, deadline: new Date('2026-09-01'), startDate: new Date('2026-07-15') },
      { title: 'Notifications push mobile', description: 'Configurer les notifications push sur iOS et Android', status: 'todo', priority: 'Basse', category: 'Dev', progress: 0, project: projects[2]._id, assignee: assignee3, duration: 4, deadline: new Date('2026-09-15'), startDate: new Date('2026-08-01') },
      { title: 'Mode hors-ligne', description: 'Implémenter le mode hors-ligne avec synchronisation', status: 'todo', priority: 'Moyenne', category: 'Feature', progress: 0, project: projects[2]._id, assignee: assignee2, duration: 5, deadline: new Date('2026-10-01'), startDate: new Date('2026-08-15') },
      { title: 'Tests sur appareils', description: 'Effectuer les tests sur différents appareils mobiles', status: 'todo', priority: 'Moyenne', category: 'Test', progress: 0, project: projects[2]._id, assignee: assignee4, duration: 4, deadline: new Date('2026-11-01'), startDate: new Date('2026-10-01') },

      // Projet Portail Client (index 3) - En retard
      { title: 'Analyse des besoins', description: 'Recueillir et analyser les besoins des clients pour le portail', status: 'done', priority: 'Haute', category: 'Documentation', progress: 100, project: projects[3]._id, assignee: assignee1, duration: 3, deadline: new Date('2026-02-01'), startDate: new Date('2026-01-15') },
      { title: 'Design du portail', description: 'Créer le design UI/UX du portail client', status: 'inprogress', priority: 'Haute', category: 'Design', progress: 25, project: projects[3]._id, assignee: assignee3, duration: 6, deadline: new Date('2026-03-01'), startDate: new Date('2026-02-01') },
      { title: 'Module de suivi', description: 'Développer le module de suivi des commandes en temps réel', status: 'todo', priority: 'Haute', category: 'Dev', progress: 0, project: projects[3]._id, assignee: assignee2, duration: 8, deadline: new Date('2026-03-15'), startDate: new Date('2026-02-15') },
      { title: 'Système de tickets', description: 'Implémenter le système de support et tickets clients', status: 'todo', priority: 'Moyenne', category: 'Feature', progress: 0, project: projects[3]._id, assignee: assignee4, duration: 7, deadline: new Date('2026-04-01'), startDate: new Date('2026-03-01') },
      { title: 'Facturation en ligne', description: 'Développer le module de facturation et paiement en ligne', status: 'todo', priority: 'Haute', category: 'Backend', progress: 0, project: projects[3]._id, assignee: assignee1, duration: 6, deadline: new Date('2026-04-10'), startDate: new Date('2026-03-10') },
      { title: 'Chat en direct', description: 'Intégrer un chat en direct avec les agents du support', status: 'todo', priority: 'Moyenne', category: 'Feature', progress: 0, project: projects[3]._id, assignee: assignee3, duration: 5, deadline: new Date('2026-04-15'), startDate: new Date('2026-03-15') },
      { title: 'FAQ intelligente', description: 'Créer une FAQ avec recherche intelligente et suggestions', status: 'todo', priority: 'Basse', category: 'Dev', progress: 0, project: projects[3]._id, assignee: assignee2, duration: 4, deadline: new Date('2026-04-20'), startDate: new Date('2026-03-20') },
      { title: 'Espace documents', description: 'Développer l\'espace de téléchargement et gestion des documents', status: 'todo', priority: 'Moyenne', category: 'Dev', progress: 0, project: projects[3]._id, assignee: assignee4, duration: 5, deadline: new Date('2026-04-25'), startDate: new Date('2026-03-25') },
      { title: 'Profil client', description: 'Créer la page de profil et préférences du client', status: 'todo', priority: 'Basse', category: 'Design', progress: 0, project: projects[3]._id, assignee: assignee1, duration: 3, deadline: new Date('2026-04-30'), startDate: new Date('2026-04-01') },
      { title: 'API portail client', description: 'Développer les API REST pour le portail client', status: 'blocked', priority: 'Haute', category: 'Backend', progress: 15, project: projects[3]._id, assignee: assignee2, duration: 6, deadline: new Date('2026-03-20'), startDate: new Date('2026-02-10'), blockedBy: 'En attente de validation du design par le client' },
      { title: 'Tests d\'acceptation', description: 'Réaliser les tests d\'acceptation avec les clients pilotes', status: 'todo', priority: 'Moyenne', category: 'Test', progress: 0, project: projects[3]._id, assignee: assignee3, duration: 4, deadline: new Date('2026-05-01'), startDate: new Date('2026-04-15') },
      { title: 'Déploiement et formation', description: 'Déployer le portail et former les utilisateurs', status: 'todo', priority: 'Haute', category: 'DevOps', progress: 0, project: projects[3]._id, assignee: assignee4, duration: 3, deadline: new Date('2026-05-01'), startDate: new Date('2026-04-25') },
    ];

    const createdTasks = await Task.insertMany(tasks);
    console.log(`✅ ${createdTasks.length} tâches créées`);

    // 5. Ajouter des déclarations sur quelques tâches
    const todoTasks = createdTasks.filter(t => t.status === 'todo');
    if (todoTasks.length > 0 && devs.length > 0) {
      // Première déclaration en attente
      await Task.findByIdAndUpdate(todoTasks[0]._id, {
        declaration: 'Je n\'ai pas les compétences techniques nécessaires pour cette tâche, elle devrait être assignée à un développeur plus expérimenté.',
        declarationStatus: 'pending',
        declaredBy: devs[0]._id,
        declaredAt: new Date()
      });
      console.log('📝 Déclaration en attente ajoutée sur: ' + todoTasks[0].title);

      // Deuxième déclaration acceptée
      if (todoTasks.length > 1) {
        await Task.findByIdAndUpdate(todoTasks[1]._id, {
          declaration: 'Je suis déjà surchargé de travail avec 3 tâches en cours, je ne peux pas en prendre une autre.',
          declarationStatus: 'accepted',
          declaredBy: devs.length > 1 ? devs[1]._id : devs[0]._id,
          declaredAt: new Date('2026-04-20'),
          reviewedBy: admins[0]._id,
          reviewedAt: new Date('2026-04-21'),
          reviewComment: 'Déclaration acceptée. La tâche sera réassignée.'
        });
        console.log('📝 Déclaration acceptée ajoutée sur: ' + todoTasks[1].title);
      }

      // Troisième déclaration refusée
      if (todoTasks.length > 2) {
        await Task.findByIdAndUpdate(todoTasks[2]._id, {
          declaration: 'Cette tâche ne correspond pas à mon domaine d\'expertise.',
          declarationStatus: 'rejected',
          declaredBy: devs.length > 2 ? devs[2]._id : devs[0]._id,
          declaredAt: new Date('2026-04-18'),
          reviewedBy: admins[0]._id,
          reviewedAt: new Date('2026-04-19'),
          reviewComment: 'Cette tâche fait partie de vos responsabilités. Veuillez la compléter.'
        });
        console.log('📝 Déclaration refusée ajoutée sur: ' + todoTasks[2].title);
      }
    }

    // 6. Créer des notifications
    const notifications = [];
    // Notifications pour les admins
    for (const admin of admins) {
      notifications.push(
        { recipient: admin._id, type: 'task_assigned', title: 'Nouvelle tâche assignée', message: 'La tâche "Intégration paiement" vous a été assignée', relatedType: 'Task', read: false },
        { recipient: admin._id, type: 'project_assigned', title: 'Nouveau projet', message: 'Vous avez été ajouté au projet "Application E-Commerce"', relatedType: 'Project', read: false },
      );
    }
    // Notifications pour les chefs
    for (const chef of chefs) {
      notifications.push(
        { recipient: chef._id, type: 'task_assigned', title: 'Déclaration en attente', message: 'Un membre a fait une déclaration sur la tâche "Intégration paiement"', relatedType: 'Task', read: false },
      );
    }
    // Notifications pour les devs
    for (const dev of devs) {
      notifications.push(
        { recipient: dev._id, type: 'task_assigned', title: 'Tâche assignée', message: 'Une nouvelle tâche vous a été assignée dans le projet E-Commerce', relatedType: 'Task', read: Math.random() > 0.5 },
      );
    }

    if (notifications.length > 0) {
      await Notification.insertMany(notifications);
      console.log(`🔔 ${notifications.length} notifications créées`);
    }

    // 7. Mettre à jour le workload des utilisateurs
    const userTaskCounts = {};
    for (const task of createdTasks) {
      if (task.assignee && task.status !== 'done') {
        const aid = task.assignee.toString();
        userTaskCounts[aid] = (userTaskCounts[aid] || 0) + 1;
      }
    }
    for (const [uid, count] of Object.entries(userTaskCounts)) {
      const workload = Math.min(100, count * 15);
      await User.findByIdAndUpdate(uid, { workload });
    }
    console.log('📊 Workload mis à jour pour les utilisateurs');

    console.log('\n🎉 SEED TERMINÉ AVEC SUCCÈS !');
    console.log('==========================================');
    console.log(`📦 Projets:    ${projects.length}`);
    console.log(`✅ Tâches:     ${createdTasks.length}`);
    console.log(`🔔 Notifications: ${notifications.length}`);
    console.log(`👥 Utilisateurs:  ${users.length} (conservés)`);
    console.log('==========================================');

    process.exit(0);
  } catch (error) {
    console.error('❌ Erreur:', error);
    process.exit(1);
  }
};

seed();
