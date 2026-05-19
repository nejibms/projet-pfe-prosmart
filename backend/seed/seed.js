const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: __dirname + '/../.env' });

const User = require('../models/User');
const Project = require('../models/Project');
const Task = require('../models/Task');

const connectDB = async () => {
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 30000,
    socketTimeoutMS: 45000,
    connectTimeoutMS: 30000,
  });
  console.log('MongoDB connecté pour le seeding...');
};

const seed = async () => {
  try {
    await connectDB();

    // Clear existing data
    await User.deleteMany({});
    await Project.deleteMany({});
    await Task.deleteMany({});
    console.log('Données existantes supprimées');

    // Create users
    const users = await User.create([
      {
        firstName: 'Ahmed', lastName: 'Mansouri', email: 'ahmed@prosmart.tn',
        password: 'password123', role: 'Administrateur',
        skills: ['Management', 'Architecture', 'Full Stack'], workload: 55, status: 'active'
      },
      {
        firstName: 'Sarah', lastName: 'Ben Ali', email: 'sarah@prosmart.tn',
        password: 'password123', role: 'Chef projet',
        skills: ['React', 'TypeScript', 'Tailwind', 'Figma'], workload: 94, status: 'active'
      },
      {
        firstName: 'Karim', lastName: 'Mekki', email: 'karim@prosmart.tn',
        password: 'password123', role: 'Développeur',
        skills: ['Laravel', 'React', 'MySQL', 'Docker'], workload: 65, status: 'active'
      },
      {
        firstName: 'Leila', lastName: 'Trabelsi', email: 'leila@prosmart.tn',
        password: 'password123', role: 'Développeur',
        skills: ['Node.js', 'PostgreSQL', 'Redis', 'API'], workload: 78, status: 'active'
      },
      {
        firstName: 'Nour', lastName: 'Baccouche', email: 'nour@prosmart.tn',
        password: 'password123', role: 'Data Engineer',
        skills: ['Python', 'FastAPI', 'ML', 'Spark'], workload: 42, status: 'active'
      },
      {
        firstName: 'Rami', lastName: 'Tlili', email: 'rami@prosmart.tn',
        password: 'password123', role: 'DevOps',
        skills: ['Docker', 'Kubernetes', 'CI/CD', 'AWS'], workload: 71, status: 'active'
      },
      {
        firstName: 'Amir', lastName: 'Khelifi', email: 'amir@prosmart.tn',
        password: 'password123', role: 'Designer',
        skills: ['Figma', 'Prototyping', 'UX Research'], workload: 0, status: 'congé',
        availability: new Date('2026-04-01')
      },
      {
        firstName: 'Direction', lastName: 'ProSmart', email: 'direction@prosmart.tn',
        password: 'password123', role: 'Direction',
        skills: ['Management', 'Strategy'], workload: 30, status: 'active'
      }
    ]);

    console.log(`${users.length} utilisateurs créés`);

    const [ahmed, sarah, karim, leila, nour, rami, amir] = users;

    // Create projects
    const projects = await Project.create([
      {
        name: 'Plateforme E-commerce', shortCode: 'PE', status: 'En cours',
        description: 'Développement d\'une plateforme e-commerce B2B avec gestion des stocks et paiements intégrés.',
        priority: 'Haute', progress: 72, budget: 85000,
        deadline: new Date('2026-04-15'), startDate: new Date('2026-01-15'),
        manager: ahmed._id, members: [sarah._id, karim._id, leila._id],
        color: '#6EE7B7', completedTasks: 18, totalTasks: 25
      },
      {
        name: 'Système d\'Inventaire', shortCode: 'SI', status: 'En retard',
        description: 'Gestion centralisée des stocks pour 12 entrepôts avec suivi en temps réel et alertes automatiques.',
        priority: 'Moyenne', progress: 45, budget: 42000,
        deadline: new Date('2026-03-01'), startDate: new Date('2026-01-01'),
        manager: ahmed._id, members: [rami._id, nour._id],
        color: '#FBB924', completedTasks: 9, totalTasks: 20
      },
      {
        name: 'Refonte Mobile App', shortCode: 'RM', status: 'Planifié',
        description: 'Redesign complet de l\'application mobile avec nouveau design system et amélioration des performances.',
        priority: 'Haute', progress: 15, budget: 120000,
        deadline: new Date('2026-06-30'), startDate: new Date('2026-02-15'),
        manager: sarah._id, members: [amir._id, sarah._id, karim._id, leila._id],
        color: '#A855F7', completedTasks: 3, totalTasks: 22
      },
      {
        name: 'API Gateway v2', shortCode: 'AG', status: 'Terminé',
        description: 'Migration et refactoring complet de l\'API Gateway avec support microservices et monitoring avancé.',
        priority: 'Basse', progress: 100, budget: 28000,
        deadline: new Date('2026-03-18'), startDate: new Date('2025-12-01'),
        manager: ahmed._id, members: [karim._id],
        color: '#22C55E', completedTasks: 16, totalTasks: 16
      },
      {
        name: 'CRM Interne', shortCode: 'CRM', status: 'En cours',
        description: 'Développement d\'un CRM interne pour la gestion des relations clients et le suivi des ventes.',
        priority: 'Moyenne', progress: 58, budget: 65000,
        deadline: new Date('2026-05-20'), startDate: new Date('2026-01-20'),
        manager: leila._id, members: [leila._id, nour._id],
        color: '#60A5FA', completedTasks: 14, totalTasks: 24
      },
      {
        name: 'Data Science Pipeline', shortCode: 'DS', status: 'Suspendu',
        description: 'Construction d\'un pipeline de traitement de données massives pour l\'analyse prédictive business.',
        priority: 'Basse', progress: 32, budget: 200000,
        deadline: new Date('2026-12-31'), startDate: new Date('2026-03-01'),
        manager: ahmed._id, members: [ahmed._id],
        color: '#6B7280', completedTasks: 8, totalTasks: 25
      }
    ]);

    console.log(`${projects.length} projets créés`);

    const [ecommerce, inventaire, mobile, api, crm, datascience] = projects;

    // Create tasks
    const tasks = await Task.create([
      // E-commerce tasks
      {
        title: 'Design System Components', description: 'Créer la bibliothèque de composants UI pour le nouveau design system.',
        status: 'todo', priority: 'Haute', category: 'Backlog', progress: 0,
        project: ecommerce._id, assignee: sarah._id,
        deadline: new Date('2026-03-28'), attachments: [],
        ganttColor: 'green', ganttStartOffset: 0, duration: 14
      },
      {
        title: 'API Documentation', description: 'Rédiger la documentation OpenAPI pour tous les endpoints REST.',
        status: 'todo', priority: 'Moyenne', category: 'Feature', progress: 0,
        project: ecommerce._id, assignee: karim._id,
        deadline: new Date('2026-04-02'),
        ganttColor: 'green', ganttStartOffset: 10, duration: 10
      },
      {
        title: 'Tests unitaires Auth', description: 'Couverture de tests pour le module d\'authentification JWT.',
        status: 'todo', priority: 'Basse', category: 'Test', progress: 0,
        project: ecommerce._id, assignee: leila._id,
        deadline: new Date('2026-04-05'),
        ganttColor: 'green', ganttStartOffset: 20, duration: 8
      },
      {
        title: 'Dashboard UI Implementation', description: 'Développer les composants du tableau de bord principal avec les graphiques.',
        status: 'inprogress', priority: 'Haute', category: 'Dev', progress: 65,
        project: ecommerce._id, assignee: sarah._id,
        deadline: new Date('2026-03-25'),
        ganttColor: 'green', ganttStartOffset: 32, duration: 16
      },
      {
        title: 'Modèle Prédictif IA', description: 'Entraîner et déployer le modèle ML pour la prédiction des retards.',
        status: 'inprogress', priority: 'Moyenne', category: 'Backend', progress: 40,
        project: ecommerce._id, assignee: nour._id,
        deadline: new Date('2026-04-10'),
        ganttColor: 'green', ganttStartOffset: 28, duration: 12
      },
      {
        title: 'Migration PostgreSQL', description: 'Migration des données vers le nouveau schéma PostgreSQL optimisé.',
        status: 'inprogress', priority: 'Haute', category: 'Database', progress: 80,
        project: ecommerce._id, assignee: rami._id,
        deadline: new Date('2026-03-22'),
        ganttColor: 'green', ganttStartOffset: 44, duration: 10
      },
      {
        title: 'API Integration Externe', description: 'En attente des credentials API du fournisseur externe.',
        status: 'blocked', priority: 'Haute', category: 'Dev', progress: 30,
        project: ecommerce._id, assignee: leila._id,
        deadline: new Date('2026-03-30'),
        blockedBy: 'Leila Trabelsi · Credentials manquants',
        ganttColor: 'blue', ganttStartOffset: 54, duration: 8
      },
      {
        title: 'Revue Code Sécurité', description: 'En attente de la revue par le responsable sécurité.',
        status: 'blocked', priority: 'Moyenne', category: 'Dev', progress: 60,
        project: ecommerce._id, assignee: ahmed._id,
        deadline: new Date('2026-03-25'),
        blockedBy: 'Validation responsable'
      },
      {
        title: 'Module Authentification JWT', description: 'Implémentation complète JWT avec refresh tokens et 2FA.',
        status: 'done', priority: 'Haute', category: 'Backend', progress: 100,
        project: ecommerce._id, assignee: sarah._id,
        deadline: new Date('2026-03-18')
      },
      {
        title: 'Setup CI/CD Pipeline', description: 'Configuration GitHub Actions avec déploiement automatique staging.',
        status: 'done', priority: 'Basse', category: 'DevOps', progress: 100,
        project: ecommerce._id, assignee: rami._id,
        deadline: new Date('2026-03-15')
      },
      {
        title: 'Schema Base de Données', description: 'Conception et validation du schéma relationnel complet.',
        status: 'done', priority: 'Moyenne', category: 'Database', progress: 100,
        project: ecommerce._id, assignee: nour._id,
        deadline: new Date('2026-03-12')
      },
      // Inventaire tasks
      {
        title: 'Analyse Besoins', description: 'Analyse des besoins pour le système d\'inventaire.',
        status: 'done', priority: 'Haute', category: 'Backlog', progress: 100,
        project: inventaire._id, assignee: ahmed._id,
        ganttColor: 'yellow', ganttStartOffset: 0, duration: 10
      },
      {
        title: 'API Stocks', description: 'Développement de l\'API de gestion des stocks.',
        status: 'inprogress', priority: 'Haute', category: 'Backend', progress: 60,
        project: inventaire._id, assignee: rami._id,
        ganttColor: 'yellow', ganttStartOffset: 10, duration: 20
      },
      {
        title: 'Interface Entrepôts', description: 'Interface de gestion des entrepôts.',
        status: 'inprogress', priority: 'Moyenne', category: 'Dev', progress: 30,
        project: inventaire._id, assignee: leila._id,
        ganttColor: 'yellow', ganttStartOffset: 25, duration: 18
      },
      {
        title: 'Alertes Automatiques', description: 'Système d\'alertes automatiques pour les niveaux de stock.',
        status: 'todo', priority: 'Moyenne', category: 'Feature', progress: 0,
        project: inventaire._id, assignee: nour._id,
        ganttColor: 'blue', ganttStartOffset: 35, duration: 12
      },
      // Mobile tasks
      {
        title: 'Research & Wireframes', description: 'Recherche utilisateur et création des wireframes.',
        status: 'inprogress', priority: 'Haute', category: 'Backlog', progress: 15,
        project: mobile._id, assignee: sarah._id,
        ganttColor: 'blue', ganttStartOffset: 30, duration: 14
      },
      {
        title: 'Design System Mobile', description: 'Création du design system pour l\'application mobile.',
        status: 'todo', priority: 'Haute', category: 'Feature', progress: 0,
        project: mobile._id, assignee: karim._id,
        ganttColor: 'purple', ganttStartOffset: 44, duration: 20
      },
      {
        title: 'Dev React Native', description: 'Développement de l\'application en React Native.',
        status: 'todo', priority: 'Haute', category: 'Dev', progress: 0,
        project: mobile._id, assignee: ahmed._id,
        ganttColor: 'purple', ganttStartOffset: 60, duration: 40
      }
    ]);

    console.log(`${tasks.length} tâches créées`);
    console.log('\n✅ Seeding terminé avec succès !');
    console.log('\n📧 Comptes de démonstration:');
    console.log('   Admin:       ahmed@prosmart.tn     / password123');
    console.log('   Chef Projet: sarah@prosmart.tn     / password123');
    console.log('   Développeur: karim@prosmart.tn     / password123');
    console.log('   Direction:   direction@prosmart.tn / password123');

    process.exit(0);
  } catch (error) {
    console.error('❌ Erreur de seeding:', error);
    process.exit(1);
  }
};

seed();
