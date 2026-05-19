import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDashboardStats, getTaskRiskScore } from '../services/api';
import { useAuth } from '../context/AuthContext';

const Badge = ({ type, children }) => {
  const colors = {
    green: 'bg-brand-500/10 text-brand-500 border-brand-500/20',
    yellow: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    red: 'bg-red-500/10 text-red-400 border-red-500/20',
    blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    gray: 'bg-dark-400/30 text-[#8B949E] border-dark-500',
  };
  return <span className={`text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded-full border ${colors[type] || colors.green}`}>{children}</span>;
};

const ProgressBar = ({ value, color = 'bg-brand-600' }) => (
  <div className="h-1 bg-dark-600 rounded-full overflow-hidden">
    <div className={`h-full rounded-full transition-all duration-1000 ${color}`} style={{ width: `${Math.min(100, value || 0)}%` }}></div>
  </div>
);

// Calcule le temps relatif depuis une date
const timeAgo = (dateStr) => {
  if (!dateStr) return '';
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (diff < 60) return 'à l\'instant';
  if (diff < 3600) return `${Math.floor(diff / 60)}min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}j`;
};

const statusLabel = (s) => ({
  todo: 'À faire', inprogress: 'En cours', blocked: 'Bloquée', done: 'Terminée'
}[s] || s);

const gradients = [
  'from-brand-600 to-blue-500', 'from-purple-500 to-pink-500',
  'from-yellow-500 to-orange-500', 'from-green-500 to-teal-500',
  'from-blue-500 to-indigo-500', 'from-red-500 to-orange-500',
];

const DAY_LABELS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiAlerts, setAiAlerts] = useState([]);
  const [isAiCalculating, setIsAiCalculating] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManage = user?.role === 'Administrateur' || user?.role === 'Chef projet';

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const res = await getDashboardStats();
      setData(res.data.data);
      if (res.data.data?.recentProjects?.length > 0) {
        analyzeRisks(res.data.data.recentProjects[0], res.data.data.stats);
      }
    } catch (err) {
      console.error('Dashboard load error:', err);
    }
    setLoading(false);
  };

  const analyzeRisks = async (project, stats) => {
    if (!project) return;
    setIsAiCalculating(true);
    try {
      const response = await getTaskRiskScore({
        project_id: project._id,
        progress: project.progress || 0,
        team_load: stats?.totalMembers > 0 ? (stats.totalTasks / stats.totalMembers) * 20 : 50,
      });
      const score = response.data.risk_score;
      const proba = response.data.delay_probability;
      const alerts = response.data.early_alerts || [];
      const isCritical = score > 60;
      setAiAlerts([
        {
          icon: isCritical ? 'fa-bolt-lightning' : 'fa-brain',
          color: isCritical ? 'red' : 'brand',
          title: isCritical ? `Alerte anticipée (${proba})` : 'Analyse IA',
          desc: isCritical
            ? `${alerts[0] || 'Rééquilibrage requis'}. ${response.data.factors?.[0] || ''}`
            : `Probabilité de retard à ${proba}. Système stable.`,
        },
        {
          icon: 'fa-users-gear',
          color: 'purple',
          title: 'Répartition équipe',
          desc: `${stats?.activeMembers || 0} membres actifs sur ${stats?.totalMembers || 0} — charge moyenne surveillée.`,
        },
      ]);
    } catch {
      setAiAlerts([{
        icon: 'fa-triangle-exclamation', color: 'yellow',
        title: 'IA indisponible', desc: 'Vérifiez que le service IA (port 8001) est démarré.',
      }]);
    } finally {
      setIsAiCalculating(false);
    }
  };

  const stats = data?.stats || {};
  const projects = data?.recentProjects || [];
  const recentTasks = data?.recentTasks || [];
  const weeklyTasks = data?.weeklyTasks || [];
  const distribution = data?.statusDistribution || {};

  const total = stats.totalProjects || 1;
  const totalM = stats.totalMembers || 1;
  const totalT = stats.totalTasks || 1;

  // Stats pour admin/chef: 4 cards | Stats pour membre: 3 cards (sans Équipe)
  const completionPct = totalT > 1 ? Math.round(((stats.tasksDone ?? 0) / totalT) * 100) : 0;

  const allStatCards = [
    {
      icon: 'fa-folder', bg: 'bg-brand-600/10 border-brand-600/20', iconColor: 'text-brand-500',
      value: stats.activeProjects ?? 0, label: canManage ? 'Projets Actifs' : 'Mes Projets',
      badge: `${stats.activeProjects ?? 0} / ${stats.totalProjects ?? 0}`,
      badgeType: 'green',
      progress: Math.round(((stats.activeProjects ?? 0) / total) * 100) || 0,
      progressColor: 'bg-brand-600', route: '/projects',
    },
    {
      icon: 'fa-list-check', bg: 'bg-blue-500/10 border-blue-500/20', iconColor: 'text-blue-400',
      value: stats.tasksInProgress ?? 0, label: canManage ? 'Tâches en cours' : 'Mes tâches en cours',
      badge: `${stats.tasksDone ?? 0} / ${stats.totalTasks ?? 0} faites`,
      badgeType: 'blue',
      progress: completionPct,
      progressColor: 'bg-blue-500', route: '/tasks',
    },
    {
      icon: 'fa-triangle-exclamation', bg: 'bg-yellow-500/10 border-yellow-500/20', iconColor: 'text-yellow-400',
      value: stats.delayedProjects ?? 0, label: canManage ? 'Projets en retard' : 'Mes retards',
      badge: (stats.delayedProjects ?? 0) > 0
        ? `${stats.delayedTasks ?? 0} tâche${(stats.delayedTasks ?? 0) > 1 ? 's' : ''} en retard`
        : 'Aucun retard',
      badgeType: (stats.delayedProjects ?? 0) > 0 ? 'yellow' : 'green',
      progress: Math.round(((stats.delayedProjects ?? 0) / total) * 100) || 0,
      progressColor: 'bg-yellow-500', route: '/projects?status=En retard',
    },
    {
      icon: 'fa-users', bg: 'bg-purple-500/10 border-purple-500/20', iconColor: 'text-purple-400',
      value: stats.totalMembers ?? 0, label: "Membres d'équipe",
      badge: `${stats.activeMembers ?? 0} / ${stats.totalMembers ?? 0} actifs`,
      badgeType: 'purple',
      progress: Math.round(((stats.activeMembers ?? 0) / totalM) * 100) || 0,
      progressColor: 'bg-purple-500', route: '/teams',
      adminOnly: true,
    },
  ];

  // Filtrer les stat cards selon le rôle
  const statCards = allStatCards.filter(card => !card.adminOnly || canManage);

  const statusBadge = (s) => ({
    'En cours': 'green', 'En retard': 'yellow', 'Planifié': 'blue', 'Terminé': 'green', 'Suspendu': 'gray'
  }[s] || 'green');

  // Bar chart: construire 7 jours (lun → dim)
  const today = new Date().getDay(); // 0=dim
  const barData = Array.from({ length: 7 }, (_, i) => {
    const dayIdx = (today - 6 + i + 7) % 7;
    const match = weeklyTasks.find(w => (w._id - 1) % 7 === dayIdx);
    return {
      day: DAY_LABELS[dayIdx],
      v1: match?.completed || 0,
      v2: match?.created || 0,
    };
  });
  const barMax = Math.max(...barData.map(d => Math.max(d.v1, d.v2)), 1);

  const totalDist = (distribution.enCours || 0) + (distribution.planifie || 0) + (distribution.enRetard || 0) + (distribution.suspendu || 0) || 1;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <i className="fa-solid fa-spinner fa-spin text-brand-500 text-2xl"></i>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-syne font-bold text-2xl text-white">
            {canManage ? 'Tableau de Bord' : 'Mon Tableau de Bord'}
          </h1>
          <p className="text-sm text-dark-400 mt-1">
            {canManage ? 'Vue globale de tous les projets et activités' : 'Vue de mes projets et mes tâches assignées'}
          </p>
        </div>
        {canManage && (
          <button onClick={() => navigate('/projects')} className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
            <i className="fa-solid fa-plus text-xs"></i> Nouveau Projet
          </button>
        )}
      </div>

      {/* Stats Row */}
      <div className={`grid gap-4 ${canManage ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {statCards.map((card) => (
          <div
            key={card.label}
            onClick={() => navigate(card.route)}
            className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-5 hover:border-brand-500/30 hover:-translate-y-0.5 transition-all cursor-pointer"
          >
            <div className="flex items-start justify-between mb-4">
              <div className={`w-10 h-10 rounded-lg ${card.bg} border flex items-center justify-center`}>
                <i className={`fa-solid ${card.icon} ${card.iconColor}`}></i>
              </div>
              <Badge type={card.badgeType}>{card.badge}</Badge>
            </div>
            <div className="text-3xl font-syne font-bold text-white mb-1">{card.value}</div>
            <div className="text-sm text-dark-400">{card.label}</div>
            <div className="mt-3">
              <ProgressBar value={card.progress} color={card.progressColor} />
            </div>
          </div>
        ))}
      </div>

      {/* Bannière alerte retards */}
      {(stats.delayedProjects ?? 0) > 0 && (
        <div className="flex items-center gap-3 bg-yellow-500/5 border border-yellow-500/30 rounded-xl px-5 py-3">
          <i className="fa-solid fa-circle-exclamation text-yellow-400 text-lg flex-shrink-0"></i>
          <div className="flex-1 min-w-0">
            <span className="text-yellow-400 font-semibold text-sm">
              {stats.delayedProjects} projet{stats.delayedProjects > 1 ? 's' : ''} en retard
            </span>
            {(stats.delayedTasks ?? 0) > 0 && (
              <span className="text-dark-400 text-sm ml-2">
                — dont{' '}
                <button
                  onClick={() => navigate('/tasks?retard=1')}
                  className="text-yellow-400 font-semibold underline underline-offset-2 hover:text-yellow-300 transition-colors"
                >
                  {stats.delayedTasks} tâche{stats.delayedTasks > 1 ? 's' : ''} en retard
                </button>
              </span>
            )}
          </div>
          <button
            onClick={() => navigate('/projects?status=En retard')}
            className="flex-shrink-0 text-xs text-yellow-400 border border-yellow-500/30 rounded-lg px-3 py-1.5 hover:bg-yellow-500/10 transition-colors"
          >
            Voir les projets →
          </button>
        </div>
      )}

      {/* Row 2 */}
      <div className="grid grid-cols-3 gap-4">
        {/* Projets récents */}
        <div className="col-span-2 bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-syne font-bold text-white">{canManage ? 'Projets Récents' : 'Mes Projets'}</h2>
            <button onClick={() => navigate('/projects')} className="text-xs text-brand-500 hover:text-brand-400 font-medium">Voir tout →</button>
          </div>
          {projects.length === 0 ? (
            <div className="text-center py-8 text-dark-400 text-sm">
              <i className="fa-solid fa-folder-open text-2xl mb-2 block opacity-30"></i>
              {canManage ? (
                <>Aucun projet — <button onClick={() => navigate('/projects')} className="text-brand-500 underline">Créer le premier</button></>
              ) : (
                'Aucun projet assigné pour le moment'
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {projects.map((p, i) => (
                <div key={i} onClick={() => navigate('/projects')}
                  className="flex items-center gap-4 p-3 rounded-lg bg-dark-700 border border-dark-500 hover:border-brand-500/30 transition-colors cursor-pointer">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center font-syne font-bold text-sm flex-shrink-0"
                    style={{ background: `${p.color || '#6EE7B7'}15`, color: p.color || '#6EE7B7' }}>
                    {p.shortCode}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-sm font-medium text-white truncate">{p.name}</span>
                      <Badge type={statusBadge(p.status)}>{p.status}</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <ProgressBar value={p.progress}
                          color={p.status === 'En retard' ? 'bg-yellow-500' : p.status === 'Terminé' ? 'bg-green-500' : 'bg-brand-600'} />
                      </div>
                      <span className="text-xs text-dark-400 flex-shrink-0">{p.progress}%</span>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-xs text-dark-400">{p.status === 'Terminé' ? 'Complété' : 'Deadline'}</div>
                    <div className={`text-xs font-medium ${p.status === 'En retard' ? 'text-red-400' : p.status === 'Terminé' ? 'text-green-400' : 'text-white'}`}>
                      {new Date(p.deadline).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Donut statuts */}
        <div className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-5">
          <h2 className="font-syne font-bold text-white mb-4">Répartition des Statuts</h2>
          <div className="flex items-center justify-center mb-5">
            <div className="relative w-[120px] h-[120px] rounded-full" style={{
              background: `conic-gradient(
                #6EE7B7 0% ${(distribution.enCours || 0) / totalDist * 100}%,
                #60A5FA ${(distribution.enCours || 0) / totalDist * 100}% ${((distribution.enCours || 0) + (distribution.planifie || 0)) / totalDist * 100}%,
                #FBB924 ${((distribution.enCours || 0) + (distribution.planifie || 0)) / totalDist * 100}% ${((distribution.enCours || 0) + (distribution.planifie || 0) + (distribution.enRetard || 0)) / totalDist * 100}%,
                #30363D ${((distribution.enCours || 0) + (distribution.planifie || 0) + (distribution.enRetard || 0)) / totalDist * 100}% 100%
              )`
            }}>
              <div className="absolute inset-5 bg-dark-800 rounded-full flex items-center justify-center">
                <div className="text-center">
                  <div className="text-xl font-syne font-bold text-white">{stats.totalProjects ?? 0}</div>
                  <div className="text-[10px] text-dark-400">projets</div>
                </div>
              </div>
            </div>
          </div>
          <div className="space-y-2.5">
            {[
              { color: 'bg-brand-500', label: 'En cours', value: distribution.enCours || 0 },
              { color: 'bg-blue-400', label: 'Planifié', value: distribution.planifie || 0 },
              { color: 'bg-yellow-400', label: 'En retard', value: distribution.enRetard || 0 },
              { color: 'bg-dark-400', label: 'Suspendu', value: distribution.suspendu || 0 },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <div className={`w-2.5 h-2.5 rounded-full ${item.color}`}></div>
                  <span className="text-dark-400">{item.label}</span>
                </div>
                <span className="text-white font-medium">
                  {item.value} <span className="text-dark-400 text-xs">({Math.round(item.value / totalDist * 100)}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3 */}
      <div className={`grid gap-4 ${canManage ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {/* IA Alertes */}
        <div className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-brand-600/10 border border-brand-600/20 flex items-center justify-center">
              <i className="fa-solid fa-brain text-brand-500 text-xs"></i>
            </div>
            <h2 className="font-syne font-bold text-white">IA · Alertes</h2>
            <span className="ml-auto">
              <span className={`w-2 h-2 ${isAiCalculating ? 'bg-blue-400 animate-pulse' : 'bg-brand-500'} rounded-full inline-block`}></span>
            </span>
          </div>
          <div className="space-y-3">
            {isAiCalculating ? (
              <div className="text-center py-4 text-xs text-dark-400">
                <i className="fa-solid fa-spinner fa-spin mr-2"></i>Analyse en cours...
              </div>
            ) : aiAlerts.length > 0 ? aiAlerts.map((alert, i) => (
              <div key={i} className={`p-3 rounded-lg border ${
                alert.color === 'red' ? 'border-red-500/20 bg-red-500/5' :
                alert.color === 'yellow' ? 'border-yellow-500/20 bg-yellow-500/5' :
                alert.color === 'purple' ? 'border-purple-500/20 bg-purple-500/5' :
                'border-brand-600/20 bg-brand-600/5'}`}>
                <div className="flex items-start gap-2">
                  <i className={`fa-solid ${alert.icon} text-xs mt-0.5 ${
                    alert.color === 'red' ? 'text-red-400' :
                    alert.color === 'yellow' ? 'text-yellow-400' :
                    alert.color === 'purple' ? 'text-purple-400' :
                    'text-brand-500'}`}></i>
                  <div>
                    <div className={`text-xs font-semibold mb-0.5 ${
                      alert.color === 'red' ? 'text-red-400' :
                      alert.color === 'yellow' ? 'text-yellow-400' :
                      alert.color === 'purple' ? 'text-purple-400' :
                      'text-brand-500'}`}>{alert.title}</div>
                    <div className="text-xs text-dark-400">{alert.desc}</div>
                  </div>
                </div>
              </div>
            )) : (
              <div className="text-center py-4 text-xs text-dark-400">Aucune alerte</div>
            )}
          </div>
        </div>

        {/* Bar chart tâches / semaine (vraies données) */}
        <div className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-syne font-bold text-white">Tâches / Semaine</h2>
            <div className="flex items-center gap-3 text-xs text-dark-400">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-brand-500"></span>Terminées</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-blue-400"></span>Créées</span>
            </div>
          </div>
          <div className="flex items-end justify-between gap-2 h-32">
            {barData.map((d) => (
              <div key={d.day} className="flex flex-col items-center gap-1 flex-1">
                <div className="w-full flex gap-0.5 items-end" style={{ height: '100px' }}>
                  <div className="flex-1 rounded-t bg-gradient-to-t from-brand-500/30 to-brand-500 transition-all duration-700"
                    style={{ height: `${Math.round((d.v1 / barMax) * 95) + 5}px` }}></div>
                  <div className="flex-1 rounded-t bg-gradient-to-t from-blue-400/30 to-blue-400 transition-all duration-700"
                    style={{ height: `${Math.round((d.v2 / barMax) * 95) + 5}px` }}></div>
                </div>
                <div className="text-[10px] text-dark-400">{d.day}</div>
              </div>
            ))}
          </div>
          {weeklyTasks.length === 0 && (
            <p className="text-center text-xs text-dark-500 mt-2">Aucune tâche cette semaine</p>
          )}
        </div>

        {/* Activité équipe — visible UNIQUEMENT pour Admin/Chef/Direction */}
        {canManage && (
          <div className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-syne font-bold text-white">Activité Équipe</h2>
              <button onClick={() => navigate('/tasks')} className="text-xs text-brand-500 hover:text-brand-400 font-medium">Voir →</button>
            </div>
            {recentTasks.length === 0 ? (
              <div className="text-center py-6 text-dark-400 text-sm">
                <i className="fa-solid fa-clock text-2xl mb-2 block opacity-30"></i>
                Aucune activité récente
              </div>
            ) : (
              <div className="space-y-3">
                {recentTasks.map((task, i) => {
                  const assignee = task.assignee;
                  const initials = assignee
                    ? (assignee.initials || `${assignee.firstName?.[0] || ''}${assignee.lastName?.[0] || ''}`.toUpperCase())
                    : '?';
                  const name = assignee
                    ? `${assignee.firstName} ${assignee.lastName}`
                    : 'Non assigné';
                  const action = `Tâche "${task.title}" — ${statusLabel(task.status)}`;
                  return (
                    <div key={task._id || i} className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${gradients[i % gradients.length]} flex items-center justify-center text-xs font-bold text-white flex-shrink-0`}>
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-white">{name}</div>
                        <div className="text-[11px] text-dark-400 truncate">{action}</div>
                        {task.project?.name && (
                          <div className="text-[10px] text-brand-500/70 truncate">
                            <i className="fa-solid fa-folder text-[8px] mr-1"></i>{task.project.name}
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] text-dark-400 flex-shrink-0">{timeAgo(task.updatedAt)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
