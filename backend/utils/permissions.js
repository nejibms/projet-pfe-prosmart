const ALL_PERMISSIONS = [
  // Dashboard
  { key: 'view_dashboard',     label: 'Tableau de bord',            group: 'Dashboard',                icon: 'fa-chart-line' },
  // Projets
  { key: 'view_projects',      label: 'Voir les projets',            group: 'Projets',                  icon: 'fa-folder' },
  { key: 'create_project',     label: 'Créer un projet',             group: 'Projets',                  icon: 'fa-folder-plus' },
  { key: 'delete_project',     label: 'Supprimer un projet',         group: 'Projets',                  icon: 'fa-folder-minus' },
  // Tâches
  { key: 'view_tasks',         label: 'Voir les tâches',             group: 'Tâches',                   icon: 'fa-list-check' },
  { key: 'create_task',        label: 'Créer une tâche',             group: 'Tâches',                   icon: 'fa-circle-plus' },
  { key: 'update_task',        label: 'Modifier une tâche (complet)',group: 'Tâches',                   icon: 'fa-pen-to-square' },
  { key: 'delete_task',        label: 'Supprimer une tâche',         group: 'Tâches',                   icon: 'fa-trash' },
  { key: 'update_task_status', label: 'Changer le statut',           group: 'Tâches',                   icon: 'fa-arrows-rotate' },
  { key: 'update_task_progress', label: 'Mettre à jour l\'avancement', group: 'Tâches',                 icon: 'fa-percent' },
  { key: 'upload_attachment',  label: 'Joindre des fichiers',        group: 'Tâches',                   icon: 'fa-paperclip' },
  // Équipe
  { key: 'view_teams',         label: 'Voir l\'équipe',              group: 'Équipe',                   icon: 'fa-users' },
  { key: 'manage_members',     label: 'Gérer les membres',           group: 'Équipe',                   icon: 'fa-user-gear' },
  // Planification
  { key: 'view_gantt',         label: 'Voir le Gantt',               group: 'Planification',            icon: 'fa-bars-progress' },
  // IA
  { key: 'view_analytics',     label: 'Voir les analytiques',        group: 'Intelligence Artificielle', icon: 'fa-chart-line' },
  { key: 'use_ai',             label: 'Fonctionnalités IA',          group: 'Intelligence Artificielle', icon: 'fa-brain' },
];

const DEFAULT_ROLE_PERMISSIONS = {
  'Administrateur': ALL_PERMISSIONS.map(p => p.key),
  'Chef projet':    ['view_dashboard', 'view_projects', 'create_project', 'delete_project', 'view_tasks', 'create_task', 'update_task', 'delete_task', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'manage_members', 'view_gantt', 'view_analytics', 'use_ai'],
  'Direction':      ['view_dashboard', 'view_projects', 'view_tasks', 'view_teams', 'view_gantt', 'view_analytics', 'use_ai'],
  'Membre':         ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
  'Développeur':    ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
  'Designer':       ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
  'Data Engineer':  ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
  'DevOps':         ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
};

// Valid task status transitions (one-way progression)
const VALID_TASK_TRANSITIONS = {
  'todo':       ['inprogress', 'blocked'],
  'inprogress': ['done', 'blocked'],
  'blocked':    ['inprogress'],
  'done':       [] // terminal
};

module.exports = { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, VALID_TASK_TRANSITIONS };
