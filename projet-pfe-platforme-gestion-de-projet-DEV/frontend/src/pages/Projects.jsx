import { useState, useEffect, useRef } from 'react';
import { getProjects, createProject, deleteProject, getMembers, getTasksByProject, updateTaskStatus, updateTaskProgress, uploadTaskAttachment, deleteTaskAttachment } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';

const Badge = ({ type, children }) => {
  const c = { green: 'bg-brand-500/10 text-brand-500 border-brand-500/20', yellow: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20', red: 'bg-red-500/10 text-red-400 border-red-500/20', blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20', gray: 'bg-dark-400/30 text-[#8B949E] border-dark-500', purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20' };
  return <span className={`text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full border ${c[type] || c.green}`}>{children}</span>;
};

const statusBadge = (s) => ({ 'En cours': 'green', 'En retard': 'yellow', 'Planifié': 'blue', 'Terminé': 'green', 'Suspendu': 'gray' }[s] || 'green');
const prioColor = (p) => ({ 'Haute': '#F87171', 'Moyenne': '#FBB924', 'Basse': '#8B949E' }[p] || '#8B949E');

const TASK_COLS = [
  { key: 'todo', label: 'À Faire', dot: 'bg-dark-400', countBg: 'bg-dark-500 text-dark-400' },
  { key: 'inprogress', label: 'En Cours', dot: 'bg-blue-400', countBg: 'bg-blue-500/20 text-blue-400' },
  { key: 'blocked', label: 'Bloqué', dot: 'bg-red-400', countBg: 'bg-red-500/20 text-red-400' },
  { key: 'done', label: 'Terminé', dot: 'bg-brand-500', countBg: 'bg-brand-500/20 text-brand-500' },
];

const catColorMap = { Backlog: 'gray', Feature: 'gray', Bug: 'red', Test: 'blue', Dev: 'blue', Backend: 'green', Database: 'yellow', DevOps: 'purple', Documentation: 'gray' };
const prioColorMap = { Haute: 'red', Moyenne: 'yellow', Basse: 'gray' };

function normalizeTask(t) {
  const status = t.status || 'todo';
  const progress = t.progress ?? (status === 'done' ? 100 : 0);
  const rawAttachments = Array.isArray(t.attachments) ? t.attachments : [];
  const assignee = t.assignee;
  const initials = assignee
    ? (assignee.initials || `${assignee.firstName?.[0] || ''}${assignee.lastName?.[0] || ''}`.toUpperCase() || '??')
    : '??';
  return {
    id: t._id || t.id,
    title: t.title,
    desc: t.description || '',
    cat: t.category || 'Dev',
    catColor: catColorMap[t.category] || 'gray',
    prio: t.priority || 'Moyenne',
    prioColor: prioColorMap[t.priority] || 'gray',
    progress,
    status,
    blockedBy: t.blockedBy || '',
    deadline: t.deadline ? new Date(t.deadline) : null,
    date: t.deadline ? new Date(t.deadline).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '--',
    assignee: initials,
    attachments: rawAttachments.length,
    attachmentsList: rawAttachments,
    completed: status === 'done',
  };
}

export default function Projects() {
  const { user, hasPermission } = useAuth();
  const { searchQuery } = useSearch();
  const isAdmin = user?.role === 'Administrateur';
  const canManage = isAdmin || user?.role === 'Chef projet';

  const [projects, setProjects] = useState([]);
  const [filteredProjects, setFilteredProjects] = useState([]);
  const [view, setView] = useState('grid');
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('Tous les statuts');
  const [form, setForm] = useState({ name: '', description: '', budget: '', startDate: '', deadline: '', priority: 'Haute', manager: '', members: [] });
  const [membersList, setMembersList] = useState([]);
  const [taskList, setTaskList] = useState([]);

  // Project detail panel
  const [detailProject, setDetailProject] = useState(null);
  const [detailTasks, setDetailTasks] = useState({ todo: [], inprogress: [], blocked: [], done: [] });
  const [detailLoading, setDetailLoading] = useState(false);

  // Task update modal (inside project detail)
  const [updateModal, setUpdateModal] = useState(null);
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateBlockReason, setUpdateBlockReason] = useState('');
  const [updateSaving, setUpdateSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    loadProjects();
    getMembers().then(r => { if (r.data.data) setMembersList(r.data.data); }).catch(() => {});
  }, []);

  const loadProjects = async () => {
    try {
      const res = await getProjects();
      console.log('=== DÉBOGAGE CHARGEMENT PROJETS ===');
      console.log('Projects API Response:', res.data);
      if (res.data.success) {
        console.log('Setting projects:', res.data.data);
        setProjects(res.data.data);
        setFilteredProjects(res.data.data);
      }
    } catch (err) { console.error('Projects load error:', err); }
  };

  // Filtrer les projets selon la recherche
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredProjects(projects);
      return;
    }
    const query = searchQuery.toLowerCase();
    const filtered = projects.filter(p =>
      p.name?.toLowerCase().includes(query) ||
      p.description?.toLowerCase().includes(query) ||
      p.status?.toLowerCase().includes(query)
    );
    setFilteredProjects(filtered);
  }, [searchQuery, projects]);

  const openProjectDetail = async (project) => {
    setDetailProject(project);
    setDetailTasks({ todo: [], inprogress: [], blocked: [], done: [] });
    setDetailLoading(true);
    try {
      const res = await getTasksByProject(project._id);
      if (res.data.success) {
        const tasks = res.data.data.map(normalizeTask);
        setDetailTasks({
          todo: tasks.filter(t => t.status === 'todo'),
          inprogress: tasks.filter(t => t.status === 'inprogress'),
          blocked: tasks.filter(t => t.status === 'blocked'),
          done: tasks.filter(t => t.status === 'done'),
        });
      }
    } catch (err) { console.error(err); }
    finally { setDetailLoading(false); }
  };

  const refreshDetailTasks = async () => {
    if (!detailProject) return;
    try {
      const res = await getTasksByProject(detailProject._id);
      if (res.data.success) {
        const tasks = res.data.data.map(normalizeTask);
        setDetailTasks({
          todo: tasks.filter(t => t.status === 'todo'),
          inprogress: tasks.filter(t => t.status === 'inprogress'),
          blocked: tasks.filter(t => t.status === 'blocked'),
          done: tasks.filter(t => t.status === 'done'),
        });
      }
    } catch (err) { console.error(err); }
  };

  const openUpdateModal = (task) => {
    setUpdateModal({ ...task });
    setUpdateProgress(task.progress || 0);
    setUpdateBlockReason('');
  };

  const handleSaveUpdate = async (action) => {
    if (!updateModal) return;
    setUpdateSaving(true);
    try {
      if (action === 'done') {
        await updateTaskProgress(updateModal.id, 100);
        await updateTaskStatus(updateModal.id, 'done');
      } else if (action === 'inprogress') {
        await updateTaskProgress(updateModal.id, updateProgress);
        if (updateModal.status !== 'inprogress') await updateTaskStatus(updateModal.id, 'inprogress');
      } else if (action === 'blocked') {
        if (!updateBlockReason.trim()) return;
        await updateTaskStatus(updateModal.id, 'blocked', updateBlockReason);
      }
      await refreshDetailTasks();
      await loadProjects();
      setUpdateModal(null);
    } catch (err) { console.error(err); }
    finally { setUpdateSaving(false); }
  };

  const handleDeleteProject = async (id) => {
    try {
      await deleteProject(id);
      loadProjects();
    } catch (err) {
      alert(err.response?.data?.message || 'Erreur suppression');
    }
  };

  const handleProgressUpdate = async (taskId, newProgress) => {
    setDetailTasks(prev => {
      const updated = { ...prev };
      for (const col in updated) {
        updated[col] = updated[col].map(t => t.id === taskId ? { ...t, progress: newProgress } : t);
      }
      return updated;
    });
    try {
      await updateTaskProgress(taskId, newProgress);
      if (newProgress === 100) {
        await updateTaskStatus(taskId, 'done');
        await refreshDetailTasks();
      }
    } catch (err) { console.error(err); }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !updateModal) return;
    setUploading(true);
    try {
      const { data } = await uploadTaskAttachment(updateModal.id, file);
      if (data.success) {
        setUpdateModal(prev => ({ ...prev, attachmentsList: data.data.attachments || [] }));
        await refreshDetailTasks();
      }
    } catch (err) {
      alert('Erreur upload: ' + (err.response?.data?.message || err.message));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteAttachment = async (filename) => {
    if (!updateModal) return;
    try {
      await deleteTaskAttachment(updateModal.id, filename);
      setUpdateModal(prev => ({ ...prev, attachmentsList: (prev.attachmentsList || []).filter(a => a.filename !== filename) }));
      await refreshDetailTasks();
    } catch (err) { console.error(err); }
  };

  const handleCreate = async () => {
    const today = new Date(); today.setHours(0, 0, 0, 0);

    if (!form.startDate) return alert('Veuillez saisir une date de début.');
    const start = new Date(form.startDate);
    if (start < today) return alert('La date de début doit être égale ou supérieure à aujourd\'hui.');

    if (!form.deadline) return alert('Veuillez saisir une deadline.');
    const dead = new Date(form.deadline);
    if (dead < start) return alert('La deadline doit être égale ou supérieure à la date de début.');

    const deadYear = dead.getFullYear();
    if (deadYear < 2026 || deadYear > 2099) return alert('L\'année de la deadline doit être entre 2026 et 2099.');
    const startYear = start.getFullYear();
    if (startYear < 2026 || startYear > 2099) return alert('L\'année de la date de début doit être entre 2026 et 2099.');

    try {
      const managerId = form.manager || user?._id || user?.id;
      await createProject({ ...form, budget: Number(form.budget), manager: managerId, tasks: taskList.filter(t => t.title.trim()) });
      setShowModal(false);
      setForm({ name: '', description: '', budget: '', startDate: '', deadline: '', priority: 'Haute', manager: '', members: [] });
      setTaskList([]);
      loadProjects();
    } catch (err) { console.error(err); }
  };

  const toggleMember = (id) => {
    setForm(prev => ({ ...prev, members: prev.members.includes(id) ? prev.members.filter(m => m !== id) : [...prev.members, id] }));
  };
  const addTask = () => setTaskList(prev => [...prev, { title: '', assignee: '', priority: 'Moyenne', duration: '' }]);
  const removeTask = (i) => setTaskList(prev => prev.filter((_, idx) => idx !== i));
  const updateTaskForm = (i, field, value) => setTaskList(prev => prev.map((t, idx) => idx === i ? { ...t, [field]: value } : t));

  const filtered = filter === 'Tous les statuts' ? filteredProjects : filteredProjects.filter(p => p.status === filter);
  const stats = [
    { icon: 'fa-folder', bg: 'bg-brand-600/10', iconColor: 'text-brand-500', value: projects.length, label: 'Total projets' },
    { icon: 'fa-spinner', bg: 'bg-blue-500/10', iconColor: 'text-blue-400', value: projects.filter(p => p.status === 'En cours').length, label: 'En cours' },
    { icon: 'fa-triangle-exclamation', bg: 'bg-yellow-500/10', iconColor: 'text-yellow-400', value: projects.filter(p => p.status === 'En retard').length, label: 'En retard' },
    { icon: 'fa-check-circle', bg: 'bg-green-500/10', iconColor: 'text-green-400', value: projects.filter(p => p.status === 'Terminé').length, label: 'Terminés' },
  ];

  const allDetailTasks = Object.values(detailTasks).flat();

  const exportProjectsCSV = () => {
    const rows = [
      ['Nom', 'Description', 'Statut', 'Priorité', 'Progression (%)', 'Budget (DT)', 'Date début', 'Deadline', 'Membres'],
      ...projects.map(p => [
        p.name || '',
        (p.description || '').replace(/"/g, '""'),
        p.status || '',
        p.priority || '',
        p.progress ?? 0,
        p.budget ?? 0,
        p.startDate ? new Date(p.startDate).toLocaleDateString('fr-FR') : '',
        p.deadline ? new Date(p.deadline).toLocaleDateString('fr-FR') : '',
        (p.members?.length ?? 0) + ' membre(s)',
      ])
    ];
    const csv = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `projets_${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-syne font-bold text-2xl text-white">Gestion des Projets</h1>
          <p className="text-sm text-dark-400 mt-1">{projects.length} projets · {projects.filter(p => p.status === 'En cours').length} en cours</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-dark-700 border border-dark-500 rounded-lg p-1">
            <button onClick={() => setView('grid')} className={`w-8 h-7 rounded-md flex items-center justify-center transition-all ${view === 'grid' ? 'bg-dark-600 text-white' : 'text-dark-400 hover:text-white'}`}><i className="fa-solid fa-grid-2 text-xs"></i></button>
            <button onClick={() => setView('list')} className={`w-8 h-7 rounded-md flex items-center justify-center transition-all ${view === 'list' ? 'bg-dark-600 text-white' : 'text-dark-400 hover:text-white'}`}><i className="fa-solid fa-list text-xs"></i></button>
          </div>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="bg-dark-700 border border-dark-500 text-sm text-white rounded-lg px-3 py-1.5 focus:outline-none focus:border-brand-600 cursor-pointer">
            <option>Tous les statuts</option><option>En cours</option><option>Planifié</option><option>En retard</option><option>Terminé</option>
          </select>
          <button onClick={exportProjectsCSV} className="flex items-center gap-2 bg-dark-700 hover:bg-dark-600 border border-dark-500 text-white text-sm px-3 py-1.5 rounded-lg transition-colors" title="Exporter en CSV">
            <i className="fa-solid fa-file-csv text-brand-500 text-xs"></i>
            <span className="hidden sm:inline">CSV</span>
          </button>
          {canManage && (
            <button onClick={() => setShowModal(true)} className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
              <i className="fa-solid fa-plus text-xs"></i> Nouveau Projet
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        {stats.map((s) => (
          <div key={s.label} className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg ${s.bg} flex items-center justify-center`}><i className={`fa-solid ${s.icon} ${s.iconColor}`}></i></div>
            <div><div className="text-xl font-syne font-bold text-white">{s.value}</div><div className="text-xs text-dark-400">{s.label}</div></div>
          </div>
        ))}
      </div>

      {/* Project Grid / List */}
      <div className={view === 'grid' ? 'grid grid-cols-3 gap-4' : 'space-y-3'}>
        {filtered.map((p) => (
          <div key={p._id}
            onClick={() => openProjectDetail(p)}
            className={`bg-dark-800 border border-dark-600 rounded-xl p-5 hover:border-brand-500/30 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/30 transition-all cursor-pointer ${p.status === 'Suspendu' ? 'opacity-70' : ''}`}>
            <div className="flex items-start justify-between mb-4">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center font-syne font-bold text-base border" style={{ background: `${p.color}15`, color: p.color, borderColor: `${p.color}30` }}>
                {p.shortCode}
              </div>
              <div className="flex items-center gap-2">
                <Badge type={statusBadge(p.status)}>{p.status}</Badge>
                {isAdmin && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Supprimer le projet "${p.name}" ?\n\nToutes les tâches associées seront supprimées.`)) {
                        handleDeleteProject(p._id);
                      }
                    }}
                    className="text-dark-400 hover:text-red-400 transition-colors"
                    title="Supprimer le projet"
                  >
                    <i className="fa-solid fa-trash text-xs"></i>
                  </button>
                )}
                <button onClick={(e) => { e.stopPropagation(); }} className="text-dark-400 hover:text-white transition-colors"><i className="fa-solid fa-ellipsis-vertical text-xs"></i></button>
              </div>
            </div>
            <h3 className="font-syne font-bold text-white text-base mb-1">{p.name}</h3>
            <p className="text-xs text-dark-400 mb-4 line-clamp-2">{p.description}</p>
            <div className="flex items-center gap-4 mb-3 text-xs text-dark-400">
              <span className={p.status === 'En retard' ? 'text-red-400' : p.status === 'Terminé' ? 'text-green-400' : ''}>
                <i className="fa-solid fa-calendar text-xs mr-1"></i>
                {p.deadline ? new Date(p.deadline).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '--'}
              </span>
              {p.budget > 0 && <span><i className="fa-solid fa-wallet text-xs mr-1"></i>{p.budget?.toLocaleString()} TND</span>}
            </div>
            <div className="mb-3">
              <div className="flex justify-between text-xs mb-1"><span className="text-dark-400">Avancement</span><span className="text-white font-medium">{p.progress || 0}%</span></div>
              <div className="h-1 bg-dark-600 rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${p.progress || 0}%`, background: p.status === 'Suspendu' ? '#484F58' : (p.color || '#6EE7B7') }}></div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex -space-x-2">
                {(p.members || []).slice(0, 3).map((m, i) => (
                  <div key={i} className="w-6 h-6 rounded-full bg-gradient-to-br from-brand-600 to-blue-500 border-2 border-dark-800 flex items-center justify-center text-[9px] font-bold text-white">
                    {m.initials || (m.firstName?.[0] || '') + (m.lastName?.[0] || '')}
                  </div>
                ))}
                {(p.members || []).length > 3 && <div className="w-6 h-6 rounded-full bg-dark-500 border-2 border-dark-800 flex items-center justify-center text-[9px] text-dark-400">+{p.members.length - 3}</div>}
              </div>
              <div className="flex items-center gap-3 text-xs text-dark-400">
                <span><i className="fa-solid fa-list-check mr-1"></i>{p.completedTasks || 0}/{p.totalTasks || 0}</span>
                <span className="text-brand-500/60 text-[10px]"><i className="fa-solid fa-eye mr-1"></i>Voir tâches</span>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-3 text-center py-16 text-dark-400">
            <i className="fa-solid fa-folder-open text-3xl mb-3 block"></i>
            <p className="text-sm">Aucun projet trouvé</p>
          </div>
        )}
      </div>

      {/* ======== PROJECT DETAIL PANEL ======== */}
      {detailProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setDetailProject(null)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">

            {/* Panel header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-dark-600 flex-shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center font-syne font-bold text-base border flex-shrink-0"
                  style={{ background: `${detailProject.color}15`, color: detailProject.color, borderColor: `${detailProject.color}30` }}>
                  {detailProject.shortCode}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-syne font-bold text-white text-lg">{detailProject.name}</h2>
                    <Badge type={statusBadge(detailProject.status)}>{detailProject.status}</Badge>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-dark-400 mt-0.5">
                    {detailProject.deadline && (
                      <span><i className="fa-solid fa-calendar mr-1"></i>{new Date(detailProject.deadline).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                    )}
                    <span><i className="fa-solid fa-list-check mr-1"></i>{detailProject.completedTasks || 0}/{detailProject.totalTasks || 0} tâches</span>
                    <span className="flex items-center gap-1.5">
                      <div className="w-20 h-1.5 bg-dark-600 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${detailProject.progress || 0}%`, background: detailProject.color }}></div>
                      </div>
                      <span className="text-white font-semibold">{detailProject.progress || 0}%</span>
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 text-xs text-dark-400">
                  <span className="bg-dark-700 border border-dark-600 px-2 py-1 rounded-lg">{allDetailTasks.length} tâches</span>
                  {detailLoading && <i className="fa-solid fa-spinner fa-spin text-brand-500"></i>}
                </div>
                <button onClick={() => setDetailProject(null)} className="text-dark-400 hover:text-white transition-colors">
                  <i className="fa-solid fa-xmark text-lg"></i>
                </button>
              </div>
            </div>

            {/* Mini kanban */}
            <div className="flex-1 overflow-auto p-5">
              {detailLoading ? (
                <div className="flex items-center justify-center h-48 text-dark-400">
                  <i className="fa-solid fa-spinner fa-spin text-2xl"></i>
                </div>
              ) : allDetailTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-dark-400">
                  <i className="fa-solid fa-list-check text-3xl mb-3"></i>
                  <p className="text-sm">Aucune tâche dans ce projet</p>
                  {canManage && <p className="text-xs mt-1 text-dark-500">Créez des tâches depuis la page Tableau Kanban</p>}
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-4">
                  {TASK_COLS.map((col) => (
                    <div key={col.key} className="bg-dark-700/50 border border-dark-600 rounded-xl p-3">
                      <div className="flex items-center gap-2 mb-3">
                        <div className={`w-2 h-2 rounded-full ${col.dot}`}></div>
                        <span className="font-syne font-bold text-white text-xs">{col.label}</span>
                        <span className={`${col.countBg} text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-auto`}>{detailTasks[col.key].length}</span>
                      </div>
                      <div className="space-y-2">
                        {detailTasks[col.key].map((task) => (
                          <div key={task.id}
                            onClick={() => col.key !== 'done' && openUpdateModal(task)}
                            className={`bg-dark-700 border border-dark-600 rounded-lg p-3 transition-all ${col.key !== 'done' ? 'cursor-pointer hover:border-brand-500/30 hover:-translate-y-0.5 hover:shadow-md hover:shadow-black/30' : 'opacity-75'} ${task.blockedBy ? 'border-red-500/20' : ''}`}>
                            <div className="flex items-center justify-between mb-1.5">
                              <Badge type={task.catColor}>{task.cat}</Badge>
                              <Badge type={task.prioColor}>{task.prio}</Badge>
                            </div>
                            <p className={`text-xs font-semibold text-white mb-1.5 leading-snug ${task.completed ? 'line-through opacity-60' : ''}`}>{task.title}</p>
                            {task.desc && <p className="text-[10px] text-dark-400 mb-2 line-clamp-1">{task.desc}</p>}

                            {/* Progress bar */}
                            <div className="mb-2">
                              <div className="flex justify-between text-[10px] text-dark-400 mb-1">
                                <span>Avancement</span>
                                <span className="text-white font-semibold">{task.progress}%</span>
                              </div>
                              <div className="h-1 bg-dark-600 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full ${task.completed ? 'bg-brand-500' : col.key === 'inprogress' ? 'bg-blue-400' : col.key === 'blocked' ? 'bg-red-400' : 'bg-dark-400'}`}
                                  style={{ width: `${task.progress}%` }}></div>
                              </div>
                              {col.key === 'inprogress' && (
                                <input
                                  type="range" min="0" max="100" step="5"
                                  value={task.progress}
                                  onChange={(e) => handleProgressUpdate(task.id, Number(e.target.value))}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-full h-1 accent-blue-400 cursor-pointer mt-1"
                                />
                              )}
                            </div>

                            {task.blockedBy && (
                              <div className="text-[10px] text-red-400 bg-red-500/5 border border-red-500/15 rounded px-2 py-1 mb-2">
                                <i className="fa-solid fa-lock mr-1"></i>{task.blockedBy}
                              </div>
                            )}

                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 text-[10px] text-dark-400">
                                <i className="fa-solid fa-calendar text-[9px]"></i>{task.date}
                                {task.attachments > 0 && <><i className="fa-solid fa-paperclip text-[9px] ml-1"></i>{task.attachments}</>}
                              </div>
                              <div className="flex items-center gap-1">
                                {col.key !== 'done' && (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); openUpdateModal(task); setTimeout(() => fileInputRef.current?.click(), 50); }}
                                    className="w-4 h-4 rounded flex items-center justify-center text-dark-500 hover:text-brand-500 hover:bg-brand-500/10 transition-colors"
                                    title="Joindre un fichier"
                                  >
                                    <i className="fa-solid fa-plus text-[8px]"></i>
                                  </button>
                                )}
                                <div className="w-5 h-5 rounded-full bg-gradient-to-br from-brand-600 to-blue-500 flex items-center justify-center text-[8px] font-bold text-white">
                                  {task.assignee}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                        {detailTasks[col.key].length === 0 && (
                          <p className="text-[10px] text-dark-600 italic text-center py-4">Aucune tâche</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======== TASK UPDATE MODAL (inside project detail) ======== */}
      {updateModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/70 backdrop-blur-sm" onClick={() => setUpdateModal(null)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between mb-5">
              <div>
                <h2 className="font-syne font-bold text-white text-lg">{updateModal.title}</h2>
                <p className="text-xs text-dark-400 mt-0.5">{updateModal.cat} · {updateModal.prio}</p>
              </div>
              <button onClick={() => setUpdateModal(null)} className="text-dark-400 hover:text-white ml-4 flex-shrink-0">
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            {/* Progress */}
            <div className="bg-dark-700 border border-dark-600 rounded-xl p-4 mb-4">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-dark-400 font-semibold uppercase tracking-wider">Avancement</span>
                <span className="text-white font-bold">{updateProgress}%</span>
              </div>
              <div className="h-2 bg-dark-600 rounded-full overflow-hidden mb-3">
                <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${updateProgress}%` }}></div>
              </div>
              <input type="range" min="0" max="100" step="5" value={updateProgress}
                onChange={(e) => setUpdateProgress(Number(e.target.value))}
                className="w-full accent-blue-400 cursor-pointer" />
              <div className="flex justify-between text-[10px] text-dark-500 mt-1"><span>0%</span><span>50%</span><span>100%</span></div>
            </div>

            {/* Pièces jointes */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">
                  <i className="fa-solid fa-paperclip mr-1"></i>Pièces jointes
                  {updateModal.attachmentsList?.length > 0 && <span className="ml-1 bg-dark-600 text-dark-300 text-[10px] px-1.5 py-0.5 rounded-full">{updateModal.attachmentsList.length}</span>}
                </span>
                <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
                  className="flex items-center gap-1 text-[11px] bg-brand-500/10 text-brand-400 border border-brand-500/30 px-2 py-1 rounded-lg hover:bg-brand-500/20 transition-colors disabled:opacity-50">
                  {uploading ? <i className="fa-solid fa-spinner fa-spin text-[10px]"></i> : <i className="fa-solid fa-plus text-[10px]"></i>}
                  {uploading ? 'Envoi...' : 'Joindre'}
                </button>
                <input ref={fileInputRef} type="file" className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.zip,.txt,.ppt,.pptx"
                  onChange={handleFileUpload} />
              </div>
              {updateModal.attachmentsList?.length > 0 ? (
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {updateModal.attachmentsList.map((att, i) => {
                    const ext = att.originalName?.split('.').pop()?.toLowerCase() || '';
                    const iconMap = { pdf: 'fa-file-pdf text-red-400', doc: 'fa-file-word text-blue-400', docx: 'fa-file-word text-blue-400', xls: 'fa-file-excel text-green-400', xlsx: 'fa-file-excel text-green-400', png: 'fa-file-image text-purple-400', jpg: 'fa-file-image text-purple-400', jpeg: 'fa-file-image text-purple-400', zip: 'fa-file-zipper text-yellow-400', txt: 'fa-file-lines text-dark-300', ppt: 'fa-file-powerpoint text-orange-400', pptx: 'fa-file-powerpoint text-orange-400' };
                    return (
                      <div key={i} className="flex items-center gap-2 bg-dark-700 border border-dark-600 rounded-lg px-3 py-2">
                        <i className={`fa-solid ${iconMap[ext] || 'fa-file text-dark-400'} text-sm flex-shrink-0`}></i>
                        <a href={`/uploads/${att.filename}`} target="_blank" rel="noreferrer"
                          className="flex-1 text-[11px] text-white hover:text-brand-400 truncate transition-colors" title={att.originalName}>
                          {att.originalName}
                        </a>
                        {att.size && <span className="text-[9px] text-dark-500 flex-shrink-0">{(att.size / 1024).toFixed(0)} KB</span>}
                        <button onClick={() => handleDeleteAttachment(att.filename)}
                          className="flex-shrink-0 text-dark-500 hover:text-red-400 transition-colors">
                          <i className="fa-solid fa-trash text-[10px]"></i>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-dark-500 italic">Aucun fichier joint</p>
              )}
            </div>

            {/* Raison blocage */}
            <div className="mb-4">
              <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">
                Raison si bloquée <span className="text-dark-500 normal-case font-normal">(optionnel)</span>
              </label>
              <input type="text" value={updateBlockReason} onChange={(e) => setUpdateBlockReason(e.target.value)}
                placeholder="Ex: En attente validation, manque de ressources..."
                className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
            </div>

            {/* 3 boutons */}
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => handleSaveUpdate('inprogress')} disabled={updateSaving}
                className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 hover:bg-blue-500/20 transition-colors disabled:opacity-50">
                <i className="fa-solid fa-spinner text-lg"></i>
                <span className="text-[11px] font-semibold">En cours</span>
                <span className="text-[9px] opacity-70">{updateProgress}%</span>
              </button>
              <button onClick={() => handleSaveUpdate('done')} disabled={updateSaving}
                className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-brand-500/10 border border-brand-500/30 text-brand-400 hover:bg-brand-500/20 transition-colors disabled:opacity-50">
                <i className="fa-solid fa-circle-check text-lg"></i>
                <span className="text-[11px] font-semibold">Terminée</span>
                <span className="text-[9px] opacity-70">100%</span>
              </button>
              <button onClick={() => handleSaveUpdate('blocked')} disabled={updateSaving || !updateBlockReason.trim()}
                className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50">
                <i className="fa-solid fa-lock text-lg"></i>
                <span className="text-[11px] font-semibold">Bloquée</span>
                <span className="text-[9px] opacity-70">+ raison</span>
              </button>
            </div>
            {updateSaving && (
              <div className="text-center mt-3 text-xs text-brand-500">
                <i className="fa-solid fa-spinner fa-spin mr-1"></i>Sauvegarde...
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======== CREATE PROJECT MODAL ======== */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setShowModal(false)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-syne font-bold text-white text-xl">Nouveau Projet</h2>
              <button onClick={() => setShowModal(false)} className="text-dark-400 hover:text-white"><i className="fa-solid fa-xmark text-lg"></i></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Nom du projet *</label>
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Plateforme Analytics v3"
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows="3" placeholder="Décrivez le projet..."
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600 resize-none"></textarea>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Date de début *</label>
                  <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    min={new Date().toISOString().split('T')[0]} max="2099-12-31"
                    className="w-full bg-dark-700 border border-dark-600 text-[#8B949E] rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Deadline *</label>
                  <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    min={form.startDate || new Date().toISOString().split('T')[0]} max="2099-12-31"
                    className="w-full bg-dark-700 border border-dark-600 text-[#8B949E] rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Budget (TND)</label>
                <input type="number" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="50000"
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Priorité</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600">
                  <option>Haute</option><option>Moyenne</option><option>Basse</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">
                  <i className="fa-solid fa-user-tie mr-1 text-brand-500"></i>Chef de projet *
                </label>
                <select value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })}
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600">
                  <option value="">— Sélectionner un chef de projet —</option>
                  {membersList.map(m => <option key={m._id} value={m._id}>{m.firstName} {m.lastName} · {m.role}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-2 block">
                  <i className="fa-solid fa-users mr-1 text-brand-500"></i>Membres de l'équipe
                  {form.members.length > 0 && <span className="ml-2 bg-brand-600 text-dark-900 text-[10px] font-bold px-1.5 py-0.5 rounded-full">{form.members.length}</span>}
                </label>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                  {membersList.map(m => {
                    const selected = form.members.includes(m._id);
                    return (
                      <button key={m._id} type="button" onClick={() => toggleMember(m._id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition-all ${selected ? 'bg-brand-600/15 border-brand-500/50 text-white' : 'bg-dark-700 border-dark-600 text-dark-400 hover:border-dark-500 hover:text-white'}`}>
                        <div className={`w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center text-[10px] font-bold text-white bg-gradient-to-br ${selected ? 'from-brand-600 to-blue-500' : 'from-dark-500 to-dark-600'}`}>
                          {(m.initials || `${m.firstName?.[0]}${m.lastName?.[0]}`).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{m.firstName} {m.lastName}</div>
                          <div className="text-[10px] text-dark-400 truncate">{m.role}</div>
                        </div>
                        {selected && <i className="fa-solid fa-check text-brand-500 text-[10px] ml-auto flex-shrink-0"></i>}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="border-t border-dark-600 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider">
                    <i className="fa-solid fa-list-check mr-1 text-brand-500"></i>Tâches du projet
                    {taskList.length > 0 && <span className="ml-2 bg-brand-600 text-dark-900 text-[10px] font-bold px-1.5 py-0.5 rounded-full">{taskList.length}</span>}
                  </label>
                  <button type="button" onClick={addTask}
                    className="flex items-center gap-1 text-xs text-brand-500 hover:text-brand-400 border border-brand-500/30 hover:border-brand-500/60 bg-brand-500/5 px-2.5 py-1 rounded-lg transition-all">
                    <i className="fa-solid fa-plus text-[10px]"></i>Ajouter une tâche
                  </button>
                </div>
                {taskList.length === 0 && <p className="text-xs text-dark-500 italic text-center py-3">Aucune tâche — cliquez sur "Ajouter une tâche" pour commencer</p>}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {taskList.map((task, i) => (
                    <div key={i} className="bg-dark-700 border border-dark-600 rounded-lg p-3 flex gap-2 items-start">
                      <div className="flex-1 space-y-2">
                        <input type="text" value={task.title} onChange={(e) => updateTaskForm(i, 'title', e.target.value)}
                          placeholder={`Tâche ${i + 1} — ex: Développer login`}
                          className="w-full bg-dark-600 border border-dark-500 text-white rounded-lg py-1.5 px-2.5 text-xs focus:outline-none focus:border-brand-600" />
                        <div className="flex gap-2">
                          <select value={task.assignee} onChange={(e) => updateTaskForm(i, 'assignee', e.target.value)}
                            className="flex-1 bg-dark-600 border border-dark-500 text-white rounded-lg py-1.5 px-2 text-xs focus:outline-none focus:border-brand-600">
                            <option value="">— Assigner à —</option>
                            {membersList.map(m => <option key={m._id} value={m._id}>{m.firstName} {m.lastName}</option>)}
                          </select>
                          <select value={task.priority} onChange={(e) => updateTaskForm(i, 'priority', e.target.value)}
                            className="bg-dark-600 border border-dark-500 text-white rounded-lg py-1.5 px-2 text-xs focus:outline-none focus:border-brand-600">
                            <option value="Haute">Haute</option><option value="Moyenne">Moyenne</option><option value="Basse">Basse</option>
                          </select>
                          <input type="number" min="1" value={task.duration} onChange={(e) => updateTaskForm(i, 'duration', e.target.value)}
                            placeholder="j" title="Durée en jours"
                            className="w-12 bg-dark-600 border border-dark-500 text-white rounded-lg py-1.5 px-2 text-xs focus:outline-none focus:border-brand-600 text-center" />
                        </div>
                      </div>
                      <button type="button" onClick={() => removeTask(i)} className="text-dark-400 hover:text-red-400 transition-colors mt-1 flex-shrink-0">
                        <i className="fa-solid fa-xmark text-xs"></i>
                      </button>
                    </div>
                  ))}
                </div>
                {form.startDate && form.deadline && taskList.length > 0 && (
                  <div className="mt-2 px-3 py-2 bg-brand-500/5 border border-brand-500/20 rounded-lg">
                    <p className="text-[10px] text-brand-500 font-mono">
                      <i className="fa-solid fa-calculator mr-1"></i>
                      Période: {Math.round((new Date(form.deadline) - new Date(form.startDate)) / (1000*60*60*24))} jours · {taskList.filter(t => t.title.trim()).length} tâches · {taskList.filter(t => t.assignee).length} assignées
                    </p>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 mt-6">
              <button onClick={() => setShowModal(false)} className="flex-1 py-2.5 rounded-lg border border-dark-500 text-sm text-dark-400 hover:text-white hover:border-dark-400 transition-colors">Annuler</button>
              <button onClick={handleCreate} className="flex-1 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm transition-colors">
                Créer le Projet {taskList.filter(t => t.title.trim()).length > 0 && `+ ${taskList.filter(t => t.title.trim()).length} tâches`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
