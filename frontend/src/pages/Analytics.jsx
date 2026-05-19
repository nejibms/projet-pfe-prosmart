import { useState, useEffect } from 'react';
import { getAnalytics } from '../services/api';

export default function Analytics() {
  const [loading, setLoading] = useState(true);
  const [analyticsData, setAnalyticsData] = useState(null);

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    try {
      const res = await getAnalytics();
      if (res.data.success) {
        setAnalyticsData(res.data.data);
      }
    } catch (error) {
      console.error('Erreur chargement analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <i className="fa-solid fa-spinner fa-spin text-4xl text-brand-500"></i>
      </div>
    );
  }

  if (!analyticsData) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-dark-400">Erreur lors du chargement des données</p>
      </div>
    );
  }

  const { projectStats, taskStats } = analyticsData;
  const totalProjects = projectStats.total;
  const totalTasks = taskStats.total;
  const completedTasks = taskStats.done;
  const inProgressTasks = taskStats.inprogress;
  const blockedTasks = taskStats.blocked;
  const todoTasks = taskStats.todo;

  const projectStatusCounts = {
    'En cours': projectStats.enCours,
    'En retard': projectStats.enRetard,
    'Terminé': projectStats.termine,
    'Planifié': projectStats.planifie || 0,
    'Suspendu': projectStats.suspendu || 0,
  };

  const exportToCSV = (data, filename) => {
    if (!data || data.length === 0) return;
    const headers = Object.keys(data[0]);
    const rows = data.map(row =>
      headers.map(h => {
        const val = row[h] == null ? '' : String(row[h]).replace(/"/g, '""');
        return val.includes(',') || val.includes('"') || val.includes('\n') ? `"${val}"` : val;
      }).join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const today = new Date().toISOString().split('T')[0];

  const exportProjectsCSV = () => {
    const rows = (analyticsData.projects || []).map(p => ({
      Nom: p.name,
      Code: p.shortCode,
      Statut: p.status,
      Priorité: p.priority,
      'Progression (%)': p.progress,
      Budget: p.budget || '',
      'Date début': p.startDate ? new Date(p.startDate).toLocaleDateString('fr-FR') : '',
      'Date limite': p.deadline ? new Date(p.deadline).toLocaleDateString('fr-FR') : '',
      Manager: p.manager ? `${p.manager.firstName} ${p.manager.lastName}` : '',
      'Tâches complètes': p.completedTasks || 0,
      'Total tâches': p.totalTasks || 0,
    }));
    exportToCSV(rows, `prosmart_projets_${today}.csv`);
  };

  const exportTasksCSV = () => {
    const rows = (analyticsData.tasks || []).map(t => ({
      Titre: t.title,
      Statut: t.status,
      Priorité: t.priority,
      Catégorie: t.category || '',
      'Progression (%)': t.progress,
      Projet: t.project?.name || '',
      Assigné: t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : '',
      'Date début': t.startDate ? new Date(t.startDate).toLocaleDateString('fr-FR') : '',
      'Date limite': t.deadline ? new Date(t.deadline).toLocaleDateString('fr-FR') : '',
      'Durée (j)': t.duration || '',
    }));
    exportToCSV(rows, `prosmart_taches_${today}.csv`);
  };

  const exportSummaryCSV = () => {
    const rows = [
      { Métrique: 'Total Projets', Valeur: totalProjects },
      { Métrique: 'Projets En cours', Valeur: projectStatusCounts['En cours'] },
      { Métrique: 'Projets En retard', Valeur: projectStatusCounts['En retard'] },
      { Métrique: 'Projets Terminés', Valeur: projectStatusCounts['Terminé'] },
      { Métrique: 'Projets Planifiés', Valeur: projectStatusCounts['Planifié'] },
      { Métrique: 'Projets Suspendus', Valeur: projectStatusCounts['Suspendu'] },
      { Métrique: 'Total Tâches', Valeur: totalTasks },
      { Métrique: 'Tâches À faire', Valeur: todoTasks },
      { Métrique: 'Tâches En cours', Valeur: inProgressTasks },
      { Métrique: 'Tâches Bloquées', Valeur: blockedTasks },
      { Métrique: 'Tâches Terminées', Valeur: completedTasks },
      { Métrique: 'Taux complétion tâches', Valeur: `${totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0}%` },
      { Métrique: 'Taux complétion projets', Valeur: `${totalProjects > 0 ? Math.round((projectStatusCounts['Terminé'] / totalProjects) * 100) : 0}%` },
      { Métrique: 'Date export', Valeur: new Date().toLocaleString('fr-FR') },
    ];
    exportToCSV(rows, `prosmart_resume_${today}.csv`);
  };

  return (
    <div className="p-6">
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white mb-2">Analytiques</h1>
          <p className="text-dark-400">Statistiques détaillées sur les projets et tâches</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportSummaryCSV}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 text-dark-300 text-xs hover:border-brand-500/40 hover:text-brand-400 transition-all"
          >
            <i className="fa-solid fa-file-csv"></i>
            Résumé
          </button>
          <button
            onClick={exportProjectsCSV}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 text-dark-300 text-xs hover:border-brand-500/40 hover:text-brand-400 transition-all"
          >
            <i className="fa-solid fa-folder-open"></i>
            Projets CSV
          </button>
          <button
            onClick={exportTasksCSV}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 text-dark-300 text-xs hover:border-brand-500/40 hover:text-brand-400 transition-all"
          >
            <i className="fa-solid fa-list-check"></i>
            Tâches CSV
          </button>
        </div>
      </div>

      {/* Statistiques principales */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-brand-500/10 flex items-center justify-center">
              <i className="fa-solid fa-folder text-brand-500"></i>
            </div>
            <span className="text-dark-400 text-sm">Total Projets</span>
          </div>
          <p className="text-3xl font-bold text-white">{totalProjects}</p>
        </div>

        <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <i className="fa-solid fa-list-check text-blue-400"></i>
            </div>
            <span className="text-dark-400 text-sm">Total Tâches</span>
          </div>
          <p className="text-3xl font-bold text-white">{totalTasks}</p>
        </div>
      </div>

      {/* Statistiques des projets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-dark-800 border border-dark-600 rounded-xl p-6">
          <h2 className="text-lg font-bold text-white mb-4">Statistiques des Projets</h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-dark-400">En cours</span>
              <span className="text-white font-semibold">{projectStatusCounts['En cours']}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div 
                className="bg-blue-500 h-2 rounded-full" 
                style={{ width: totalProjects > 0 ? `${(projectStatusCounts['En cours'] / totalProjects) * 100}%` : '0%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-dark-400">En retard</span>
              <span className="text-white font-semibold">{projectStatusCounts['En retard']}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div 
                className="bg-yellow-500 h-2 rounded-full" 
                style={{ width: totalProjects > 0 ? `${(projectStatusCounts['En retard'] / totalProjects) * 100}%` : '0%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-dark-400">Terminé</span>
              <span className="text-white font-semibold">{projectStatusCounts['Terminé']}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div
                className="bg-green-500 h-2 rounded-full"
                style={{ width: totalProjects > 0 ? `${(projectStatusCounts['Terminé'] / totalProjects) * 100}%` : '0%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-dark-400">Planifié</span>
              <span className="text-white font-semibold">{projectStatusCounts['Planifié']}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div
                className="bg-blue-300 h-2 rounded-full"
                style={{ width: totalProjects > 0 ? `${(projectStatusCounts['Planifié'] / totalProjects) * 100}%` : '0%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-dark-400">Suspendu</span>
              <span className="text-white font-semibold">{projectStatusCounts['Suspendu']}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div
                className="bg-gray-500 h-2 rounded-full"
                style={{ width: totalProjects > 0 ? `${(projectStatusCounts['Suspendu'] / totalProjects) * 100}%` : '0%' }}
              ></div>
            </div>
          </div>
        </div>

        <div className="bg-dark-800 border border-dark-600 rounded-xl p-6">
          <h2 className="text-lg font-bold text-white mb-4">Statistiques des Tâches</h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-dark-400">À faire</span>
              <span className="text-white font-semibold">{todoTasks}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div
                className="bg-gray-500 h-2 rounded-full"
                style={{ width: totalTasks > 0 ? `${(todoTasks / totalTasks) * 100}%` : '0%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-dark-400">En cours</span>
              <span className="text-white font-semibold">{inProgressTasks}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div
                className="bg-blue-500 h-2 rounded-full"
                style={{ width: totalTasks > 0 ? `${(inProgressTasks / totalTasks) * 100}%` : '0%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-dark-400">Bloqué</span>
              <span className="text-white font-semibold">{blockedTasks}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div
                className="bg-red-500 h-2 rounded-full"
                style={{ width: totalTasks > 0 ? `${(blockedTasks / totalTasks) * 100}%` : '0%' }}
              ></div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-dark-400">Terminé</span>
              <span className="text-white font-semibold">{completedTasks}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-2">
              <div
                className="bg-green-500 h-2 rounded-full"
                style={{ width: totalTasks > 0 ? `${(completedTasks / totalTasks) * 100}%` : '0%' }}
              ></div>
            </div>
          </div>
        </div>
      </div>

      {/* Taux de complétion */}
      <div className="bg-dark-800 border border-dark-600 rounded-xl p-6">
        <h2 className="text-lg font-bold text-white mb-5">Taux de Complétion</h2>
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-dark-400">Tâches complétées</span>
              <span className="text-white font-semibold">{totalTasks > 0 ? `${Math.round((completedTasks / totalTasks) * 100)}%` : '0%'}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-4">
              <div
                className="bg-gradient-to-r from-brand-500 to-green-500 h-4 rounded-full transition-all duration-500"
                style={{ width: totalTasks > 0 ? `${(completedTasks / totalTasks) * 100}%` : '0%' }}
              ></div>
            </div>
            <p className="text-[11px] text-dark-500 mt-1">{completedTasks} / {totalTasks} tâches</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-dark-400">Projets complétés</span>
              <span className="text-white font-semibold">{totalProjects > 0 ? `${Math.round((projectStatusCounts['Terminé'] / totalProjects) * 100)}%` : '0%'}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-4">
              <div
                className="bg-gradient-to-r from-blue-500 to-brand-500 h-4 rounded-full transition-all duration-500"
                style={{ width: totalProjects > 0 ? `${(projectStatusCounts['Terminé'] / totalProjects) * 100}%` : '0%' }}
              ></div>
            </div>
            <p className="text-[11px] text-dark-500 mt-1">{projectStatusCounts['Terminé']} / {totalProjects} projets</p>
          </div>
        </div>
      </div>
    </div>
  );
}
