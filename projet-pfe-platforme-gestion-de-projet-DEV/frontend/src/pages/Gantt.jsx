import { useState, useEffect, useRef } from 'react';
import { getAllTasks, getProjects, updateTask } from '../services/api';

const CELL_W = 30;

const barGradients = {
  green:  'linear-gradient(90deg, #059669, #34D399)',
  blue:   'linear-gradient(90deg, #2563EB, #60A5FA)',
  yellow: 'linear-gradient(90deg, #B45309, #FBB924)',
  purple: 'linear-gradient(90deg, #6D28D9, #A855F7)',
  gray:   'linear-gradient(90deg, #374151, #6B7280)',
  red:    'linear-gradient(90deg, #DC2626, #F87171)',
};

const statusDots = {
  green: '#6EE7B7', blue: '#60A5FA', yellow: '#FBB924',
  purple: '#A855F7', gray: '#6B7280', red: '#F87171',
};

const taskColor = (status) =>
  status === 'done' ? 'green' : status === 'blocked' ? 'red' : status === 'inprogress' ? 'blue' : 'gray';

const diffDays = (a, b) => Math.floor((new Date(a) - new Date(b)) / 86400000);

export default function Gantt() {
  const [tasks, setTasks]     = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom]       = useState('month');
  const [filter, setFilter]   = useState('all');
  // US-30: édition des dates d'une tâche
  const [editingTask, setEditingTask] = useState(null);
  const [editForm, setEditForm] = useState({ startDate: '', duration: 1 });
  const [editSaving, setEditSaving] = useState(false);
  const ganttRef = useRef(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [tasksRes, projRes] = await Promise.all([getAllTasks(), getProjects()]);
        const rawTasks    = tasksRes.data?.data    || [];
        const rawProjects = projRes.data?.data     || [];

        setProjects(rawProjects);

        // Build project lookup
        const projMap = {};
        rawProjects.forEach(p => { projMap[p._id] = p; });

        // Compute gantt reference start = min project startDate (or today - 30d fallback)
        const today = new Date();
        let ganttStart = new Date(today);
        ganttStart.setDate(ganttStart.getDate() - 30);

        if (rawProjects.length > 0) {
          const minDate = rawProjects.reduce((min, p) => {
            const d = new Date(p.startDate || p.createdAt);
            return d < min ? d : min;
          }, new Date(rawProjects[0].startDate || rawProjects[0].createdAt));
          if (minDate < ganttStart) ganttStart = minDate;
        }

        // Round ganttStart to Monday for clean week alignment
        const day = ganttStart.getDay();
        ganttStart.setDate(ganttStart.getDate() - (day === 0 ? 6 : day - 1));
        ganttStart.setHours(0, 0, 0, 0);

        const mapped = rawTasks.map(t => {
          const projId   = typeof t.project === 'object' ? t.project?._id : t.project;
          const proj     = projMap[projId] || {};
          const projName = proj.name || (typeof t.project === 'object' ? t.project?.name : null) || 'Sans projet';

          // Task start = task.startDate → offset from ganttStart
          const taskStart = new Date(t.startDate || t.createdAt || Date.now());
          const startOffset = Math.max(0, diffDays(taskStart, ganttStart));

          // Duration in days from DB (default 5)
          const duration = Math.max(1, t.duration || 5);

          const initials = typeof t.assignee === 'object'
            ? (t.assignee?.initials || `${t.assignee?.firstName?.[0] || ''}${t.assignee?.lastName?.[0] || ''}`.toUpperCase())
            : (t.assignee || '—');

          return {
            id:         t._id,
            project:    projName,
            projectId:  projId,
            name:       t.title,
            start:      startOffset,
            duration,
            color:      taskColor(t.status),
            progress:   t.progress ?? (t.status === 'done' ? 100 : 0),
            assignee:   initials,
            status:     t.status,
            deadline:   t.deadline ? new Date(t.deadline).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : null,
          };
        });

        setTasks({ list: mapped, ganttStart, today });
      } catch (err) {
        console.error('Gantt load error:', err);
        setTasks({ list: [], ganttStart: new Date(), today: new Date() });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const openEditTask = (task) => {
    const ganttStart = tasks.ganttStart || new Date();
    const startDate = new Date(ganttStart);
    startDate.setDate(startDate.getDate() + task.start);
    const y = startDate.getFullYear();
    const m = String(startDate.getMonth() + 1).padStart(2, '0');
    const d = String(startDate.getDate()).padStart(2, '0');
    setEditingTask(task);
    setEditForm({ startDate: `${y}-${m}-${d}`, duration: task.duration });
  };

  const handleSaveEditTask = async () => {
    if (!editingTask || !editForm.startDate || editSaving) return;
    setEditSaving(true);
    try {
      await updateTask(editingTask.id, {
        startDate: new Date(editForm.startDate).toISOString(),
        duration: Math.max(1, Number(editForm.duration) || 1)
      });
      setEditingTask(null);
      // Recharger le Gantt
      setLoading(true);
      const [tasksRes, projRes] = await Promise.all([getAllTasks(), getProjects()]);
      const rawTasks    = tasksRes.data?.data    || [];
      const rawProjects = projRes.data?.data     || [];
      setProjects(rawProjects);
      const projMap = {};
      rawProjects.forEach(p => { projMap[p._id] = p; });
      const today = new Date();
      let ganttStart = new Date(today); ganttStart.setDate(ganttStart.getDate() - 30);
      if (rawProjects.length > 0) {
        const minDate = rawProjects.reduce((min, p) => { const d = new Date(p.startDate || p.createdAt); return d < min ? d : min; }, new Date(rawProjects[0].startDate || rawProjects[0].createdAt));
        if (minDate < ganttStart) ganttStart = minDate;
      }
      const day = ganttStart.getDay();
      ganttStart.setDate(ganttStart.getDate() - (day === 0 ? 6 : day - 1));
      ganttStart.setHours(0, 0, 0, 0);
      const mapped = rawTasks.map(t => {
        const projId = typeof t.project === 'object' ? t.project?._id : t.project;
        const proj = projMap[projId] || {};
        const projName = proj.name || (typeof t.project === 'object' ? t.project?.name : null) || 'Sans projet';
        const taskStart = new Date(t.startDate || t.createdAt || Date.now());
        const startOffset = Math.max(0, Math.floor((taskStart - ganttStart) / 86400000));
        const duration = Math.max(1, t.duration || 5);
        const initials = typeof t.assignee === 'object'
          ? (t.assignee?.initials || `${t.assignee?.firstName?.[0] || ''}${t.assignee?.lastName?.[0] || ''}`.toUpperCase())
          : (t.assignee || '—');
        return { id: t._id, project: projName, projectId: projId, name: t.title, start: startOffset, duration, color: taskColor(t.status), progress: t.progress ?? (t.status === 'done' ? 100 : 0), assignee: initials, status: t.status, deadline: t.deadline ? new Date(t.deadline).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : null };
      });
      setTasks({ list: mapped, ganttStart, today });
    } catch (err) {
      console.error('Edit task error:', err);
      alert('Erreur lors de la mise à jour');
    } finally {
      setEditSaving(false);
      setLoading(false);
    }
  };

  // US-31: Export Gantt via impression navigateur
  const handlePrintGantt = () => {
    window.print();
  };

  const totalDays   = { week: 84, month: 120, quarter: 180 }[zoom] || 120;
  const ganttStart  = tasks.ganttStart  || new Date();
  const today       = tasks.today       || new Date();
  const taskList    = tasks.list        || [];
  const todayOffset = Math.max(0, diffDays(today, ganttStart));

  // Week column headers
  const weeks = [];
  for (let d = 0; d < totalDays; d += 7) {
    const date = new Date(ganttStart);
    date.setDate(date.getDate() + d);
    weeks.push({
      offset: d,
      label: date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }),
    });
  }

  // Group by project
  const grouped = {};
  taskList.forEach(t => {
    if (filter !== 'all' && t.projectId !== filter) return;
    if (!grouped[t.project]) grouped[t.project] = [];
    grouped[t.project].push(t);
  });

  if (loading) return (
    <div className="flex items-center justify-center h-full text-brand-500">
      <i className="fa-solid fa-spinner fa-spin text-2xl mr-2"></i> Chargement du Gantt...
    </div>
  );

  return (
    <div className="h-full flex flex-col gap-4" ref={ganttRef}>
      {/* Légende + indicateur DB */}
      <div className="flex items-center gap-6 flex-shrink-0">
        {[
          { color: 'green', label: 'Terminé' },
          { color: 'blue',  label: 'En cours' },
          { color: 'red',   label: 'Bloqué' },
          { color: 'gray',  label: 'À faire' },
        ].map((l) => (
          <div key={l.label} className="flex items-center gap-2 text-xs text-dark-400">
            <div className="w-3 h-3 rounded-sm" style={{ background: barGradients[l.color] }}></div>
            {l.label}
          </div>
        ))}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-brand-500 flex items-center gap-2">
            <i className="fa-solid fa-database text-[10px]"></i>
            {taskList.length} tâches · {projects.length} projets · Réf: {ganttStart.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' })}
          </span>
          {/* US-31: Export Gantt */}
          <button
            onClick={handlePrintGantt}
            className="flex items-center gap-1.5 bg-dark-700 hover:bg-dark-600 border border-dark-500 text-white text-xs px-3 py-1.5 rounded-lg transition-colors"
            title="Imprimer / Exporter le Gantt"
          >
            <i className="fa-solid fa-print text-brand-500 text-[10px]"></i>
            Exporter
          </button>
        </div>
      </div>

      {/* Gantt Container */}
      <div className="flex-1 bg-dark-800 rounded-xl border border-dark-600 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex border-b border-dark-600 flex-shrink-0 bg-dark-800">
          <div className="flex-shrink-0 w-64 border-r border-dark-600 px-4 py-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">Tâche / Projet</span>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="bg-dark-700 border border-dark-500 text-xs text-white rounded px-2 py-1 focus:outline-none"
            >
              <option value="all">Tous</option>
              {projects.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>
          <div className="flex-1 overflow-x-auto">
            <div className="flex" style={{ minWidth: `${totalDays * CELL_W}px` }}>
              {weeks.map((w) => (
                <div
                  key={w.offset}
                  className="flex-shrink-0 border-r border-dark-600 px-2 py-1.5 text-[10px] text-[#8B949E]"
                  style={{ width: `${7 * CELL_W}px` }}
                >
                  {w.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto">
          {Object.keys(grouped).length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-20 text-center">
              <div className="w-14 h-14 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mb-3">
                <i className="fa-solid fa-chart-gantt text-brand-500 text-xl"></i>
              </div>
              <h3 className="font-syne font-bold text-white mb-1">Aucune tâche</h3>
              <p className="text-dark-400 text-sm">Créez des tâches avec des dates pour les voir ici.</p>
            </div>
          ) : (
            <div className="flex">
              {/* Labels column */}
              <div className="flex-shrink-0 w-64 border-r border-dark-600">
                {Object.entries(grouped).map(([proj, ptasks]) => (
                  <div key={proj}>
                    <div className="h-9 flex items-center px-4 border-b border-dark-600 bg-dark-700">
                      <span className="text-[11px] font-syne font-bold text-brand-500 uppercase tracking-wider truncate">{proj}</span>
                    </div>
                    {ptasks.map((task) => (
                      <div key={task.id} className="h-11 flex items-center px-2 pl-6 border-b border-dark-600 gap-2 hover:bg-white/[0.02]">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: statusDots[task.color] }}></div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-white truncate">{task.name}</div>
                          <div className="text-[10px] text-dark-400 flex items-center gap-1">
                            <span>{task.assignee}</span>
                            <span>·</span>
                            <span>{task.duration}j</span>
                            {task.deadline && <><span>·</span><span className="text-yellow-400">{task.deadline}</span></>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Bars column */}
              <div className="flex-1 relative" style={{ minWidth: `${totalDays * CELL_W}px` }}>
                {Object.entries(grouped).map(([proj, ptasks]) => (
                  <div key={proj}>
                    {/* Project header row */}
                    <div className="h-9 border-b border-dark-600 bg-dark-700 relative">
                      {weeks.map((w) => (
                        <div key={w.offset} className="absolute top-0 bottom-0 w-px bg-dark-600" style={{ left: `${w.offset * CELL_W}px` }}></div>
                      ))}
                    </div>
                    {/* Task bars */}
                    {ptasks.map((task) => (
                      <div key={task.id} className="h-11 border-b border-dark-600 relative">
                        {weeks.map((w) => (
                          <div key={w.offset} className="absolute top-0 bottom-0 w-px bg-dark-600" style={{ left: `${w.offset * CELL_W}px` }}></div>
                        ))}
                        {/* Bar — only render if within visible range */}
                        {task.start < totalDays && (
                          <div
                            className="absolute top-1/2 -translate-y-1/2 rounded-[5px] flex items-center px-2 cursor-pointer hover:brightness-110 hover:ring-2 hover:ring-white/30 transition-all shadow-lg overflow-hidden group"
                            style={{
                              left:   `${task.start * CELL_W}px`,
                              width:  `${Math.max(task.duration * CELL_W - 4, 24)}px`,
                              height: '22px',
                              background: barGradients[task.color],
                            }}
                            title={`${task.name} · ${task.duration}j · ${task.progress}% — Cliquer pour modifier les dates`}
                            onClick={() => openEditTask(task)}
                          >
                            {/* Progress overlay */}
                            {task.progress > 0 && (
                              <div
                                className="absolute left-0 top-0 bottom-0 rounded-[5px] bg-white/20"
                                style={{ width: `${task.progress}%` }}
                              ></div>
                            )}
                            <span className="text-[10px] font-semibold text-white/90 relative z-10 whitespace-nowrap">
                              {task.progress > 0 ? `${task.progress}%` : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))}

                {/* Today line */}
                {todayOffset >= 0 && todayOffset < totalDays && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-brand-500 opacity-80 z-20 pointer-events-none"
                    style={{ left: `${todayOffset * CELL_W}px` }}
                  >
                    <div className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] text-brand-500 font-bold bg-dark-800 px-1.5 py-0.5 rounded whitespace-nowrap shadow-lg border border-brand-500/30">
                      Auj. {today.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* US-30: Modal édition dates tâche */}
      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/80 backdrop-blur-sm" onClick={() => setEditingTask(null)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-syne font-bold text-white text-lg">Modifier les dates</h2>
                <p className="text-xs text-dark-400 mt-0.5 truncate max-w-xs">{editingTask.name}</p>
              </div>
              <button onClick={() => setEditingTask(null)} className="text-dark-400 hover:text-white transition-colors">
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">
                  <i className="fa-solid fa-calendar-day mr-1 text-brand-500"></i>Date de début
                </label>
                <input
                  type="date"
                  value={editForm.startDate}
                  onChange={(e) => setEditForm(f => ({ ...f, startDate: e.target.value }))}
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">
                  <i className="fa-solid fa-clock mr-1 text-brand-500"></i>Durée (jours)
                </label>
                <input
                  type="number"
                  min="1"
                  value={editForm.duration}
                  onChange={(e) => setEditForm(f => ({ ...f, duration: e.target.value }))}
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-5">
              <button onClick={() => setEditingTask(null)} className="flex-1 py-2.5 rounded-lg border border-dark-500 text-sm text-dark-400 hover:text-white transition-colors">
                Annuler
              </button>
              <button
                onClick={handleSaveEditTask}
                disabled={editSaving || !editForm.startDate}
                className="flex-1 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm transition-colors disabled:opacity-50"
              >
                {editSaving
                  ? <><i className="fa-solid fa-spinner fa-spin mr-2"></i>Sauvegarde...</>
                  : <><i className="fa-solid fa-check mr-2"></i>Enregistrer</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zoom controls */}
      <div className="flex justify-center gap-1 bg-dark-700 border border-dark-500 rounded-lg p-1 w-fit mx-auto">
        {['week', 'month', 'quarter'].map((z) => (
          <button
            key={z}
            onClick={() => setZoom(z)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all ${
              zoom === z ? 'bg-dark-600 text-white shadow-inner' : 'text-dark-400 hover:text-white'
            }`}
          >
            {{ week: '3 Mois', month: '4 Mois', quarter: '6 Mois' }[z]}
          </button>
        ))}
      </div>
    </div>
  );
}
