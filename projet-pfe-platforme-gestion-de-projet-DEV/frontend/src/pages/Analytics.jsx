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

  const { projectStats, taskStats, deadlineStats } = analyticsData;

  const exportCSV = () => {
    const rows = [
      ['Métrique', 'Valeur'],
      ['--- PROJETS ---', ''],
      ['Total Projets', projectStats.total],
      ['Projets En cours', projectStats.enCours],
      ['Projets En retard', projectStats.enRetard],
      ['Projets Terminés', projectStats.termine],
      ['Projets Planifiés', projectStats.planifie || 0],
      ['Projets Suspendus', projectStats.suspendu || 0],
      ['--- TÂCHES ---', ''],
      ['Total Tâches', taskStats.total],
      ['Tâches À faire', taskStats.todo],
      ['Tâches En cours', taskStats.inprogress],
      ['Tâches Bloquées', taskStats.blocked],
      ['Tâches Terminées', taskStats.done],
      ['Taux complétion tâches (%)', taskStats.total > 0 ? Math.round((taskStats.done / taskStats.total) * 100) : 0],
      ['Taux complétion projets (%)', projectStats.total > 0 ? Math.round((projectStats.termine / projectStats.total) * 100) : 0],
      ['--- DEADLINES ---', ''],
      ['Respect deadlines tâches (%)', deadlineStats?.tasks?.rate ?? 'N/A'],
      ['Tâches respectées', deadlineStats?.tasks?.respected ?? 'N/A'],
      ['Total tâches échues', deadlineStats?.tasks?.total ?? 0],
      ['Respect deadlines projets (%)', deadlineStats?.projects?.rate ?? 'N/A'],
      ['Projets respectés', deadlineStats?.projects?.respected ?? 'N/A'],
      ['Total projets échus', deadlineStats?.projects?.total ?? 0],
    ];
    const csv = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytiques_${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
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

  return (
    <div className="p-6">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white mb-2">Analytiques</h1>
          <p className="text-dark-400">Statistiques détaillées sur les projets et tâches</p>
        </div>
        <button
          onClick={exportCSV}
          className="flex items-center gap-2 bg-dark-700 hover:bg-dark-600 border border-dark-500 text-white text-sm px-4 py-2 rounded-lg transition-colors"
        >
          <i className="fa-solid fa-file-csv text-brand-500"></i>
          Exporter CSV
        </button>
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

      {/* Taux de respect des deadlines */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-yellow-500/10 flex items-center justify-center">
              <i className="fa-solid fa-calendar-check text-yellow-400"></i>
            </div>
            <div>
              <p className="text-dark-400 text-sm">Respect deadlines — Tâches</p>
              <p className="text-[11px] text-dark-500">{deadlineStats?.tasks?.total ?? 0} tâches échues</p>
            </div>
          </div>
          {deadlineStats?.tasks?.rate !== null && deadlineStats?.tasks?.rate !== undefined ? (
            <>
              <p className="text-3xl font-bold text-white mb-2">{deadlineStats.tasks.rate}%</p>
              <div className="w-full bg-dark-700 rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${deadlineStats.tasks.rate >= 75 ? 'bg-green-500' : deadlineStats.tasks.rate >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                  style={{ width: `${deadlineStats.tasks.rate}%` }}
                ></div>
              </div>
              <p className="text-[11px] text-dark-500 mt-1">{deadlineStats.tasks.respected} / {deadlineStats.tasks.total} tâches terminées à temps</p>
            </>
          ) : (
            <p className="text-dark-400 text-sm mt-1">Aucune deadline échue pour l'instant</p>
          )}
        </div>

        <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
              <i className="fa-solid fa-flag-checkered text-purple-400"></i>
            </div>
            <div>
              <p className="text-dark-400 text-sm">Respect deadlines — Projets</p>
              <p className="text-[11px] text-dark-500">{deadlineStats?.projects?.total ?? 0} projets échus</p>
            </div>
          </div>
          {deadlineStats?.projects?.rate !== null && deadlineStats?.projects?.rate !== undefined ? (
            <>
              <p className="text-3xl font-bold text-white mb-2">{deadlineStats.projects.rate}%</p>
              <div className="w-full bg-dark-700 rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${deadlineStats.projects.rate >= 75 ? 'bg-green-500' : deadlineStats.projects.rate >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                  style={{ width: `${deadlineStats.projects.rate}%` }}
                ></div>
              </div>
              <p className="text-[11px] text-dark-500 mt-1">{deadlineStats.projects.respected} / {deadlineStats.projects.total} projets livrés à temps</p>
            </>
          ) : (
            <p className="text-dark-400 text-sm mt-1">Aucune deadline échue pour l'instant</p>
          )}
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
