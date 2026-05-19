import { useState, useEffect } from 'react';
import { getAllTasks, getProjects } from '../services/api';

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

  const printGantt = () => {
    const exportDate = new Date().toLocaleString('fr-FR');
    const todayLabel = new Date().toLocaleDateString('fr-FR');
    const barColors = {
      green:  { bg: 'linear-gradient(90deg,#059669,#34D399)', dot: '#6EE7B7' },
      blue:   { bg: 'linear-gradient(90deg,#2563EB,#60A5FA)', dot: '#60A5FA' },
      red:    { bg: 'linear-gradient(90deg,#DC2626,#F87171)', dot: '#F87171' },
      gray:   { bg: 'linear-gradient(90deg,#374151,#6B7280)', dot: '#6B7280' },
      yellow: { bg: 'linear-gradient(90deg,#B45309,#FBB924)', dot: '#FBB924' },
      purple: { bg: 'linear-gradient(90deg,#6D28D9,#A855F7)', dot: '#A855F7' },
    };

    const weekHeaderHTML = weeks.map(w => `
      <div style="position:absolute;left:${(w.offset / totalDays) * 100}%;width:${(7 / totalDays) * 100}%;font-size:9px;color:#888;padding:8px 3px;white-space:nowrap;overflow:hidden;border-right:1px solid #e8e8e8;">
        ${w.label}
      </div>`).join('');

    const weekLines = (bg) => weeks.map(w =>
      `<div style="position:absolute;top:0;bottom:0;width:1px;background:${bg};left:${(w.offset / totalDays) * 100}%"></div>`
    ).join('');

    const todayLine = todayOffset >= 0 && todayOffset < totalDays
      ? `<div style="position:absolute;top:0;bottom:0;width:2px;background:#059669;opacity:0.65;z-index:5;left:${(todayOffset / totalDays) * 100}%"></div>`
      : '';

    let bodyHTML = '';
    Object.entries(grouped).forEach(([proj, ptasks]) => {
      bodyHTML += `
        <div style="display:flex;height:28px;align-items:center;background:#f0fdf4;border-bottom:1px solid #d1fae5;">
          <div style="width:200px;flex-shrink:0;padding:0 10px;font-size:10px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:0.06em;border-right:1px solid #e0e0e0;height:100%;display:flex;align-items:center;overflow:hidden;white-space:nowrap;">${proj}</div>
          <div style="flex:1;position:relative;height:100%;">${weekLines('#eee')}</div>
        </div>`;
      ptasks.forEach(task => {
        const c = barColors[task.color] || barColors.gray;
        const leftPct  = (task.start / totalDays) * 100;
        const widthPct = Math.max((task.duration / totalDays) * 100, 0.8);
        const barHTML  = task.start < totalDays ? `
          <div style="position:absolute;top:50%;transform:translateY(-50%);left:${leftPct}%;width:${widthPct}%;height:16px;border-radius:3px;background:${c.bg};display:flex;align-items:center;overflow:hidden;z-index:2;">
            ${task.progress > 0 ? `<div style="position:absolute;left:0;top:0;bottom:0;width:${task.progress}%;background:rgba(255,255,255,0.25);border-radius:3px;"></div>` : ''}
            <span style="font-size:9px;font-weight:600;color:rgba(255,255,255,0.9);padding-left:4px;position:relative;z-index:1;white-space:nowrap;">${task.progress > 0 ? task.progress + '%' : ''}</span>
          </div>` : '';
        bodyHTML += `
          <div style="display:flex;border-bottom:1px solid #f5f5f5;height:36px;">
            <div style="width:200px;flex-shrink:0;display:flex;align-items:center;gap:6px;padding:4px 8px 4px 18px;border-right:1px solid #e0e0e0;">
              <div style="width:6px;height:6px;border-radius:50%;flex-shrink:0;background:${c.dot};"></div>
              <div style="min-width:0;">
                <div style="font-size:10px;font-weight:500;color:#222;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:148px;">${task.name}</div>
                <div style="font-size:9px;color:#999;">${task.assignee} · ${task.duration}j${task.deadline ? ' · ' + task.deadline : ''}</div>
              </div>
            </div>
            <div style="flex:1;position:relative;height:36px;">
              ${weekLines('#f0f0f0')}${todayLine}${barHTML}
            </div>
          </div>`;
      });
    });

    const legendHTML = [
      { bg: 'linear-gradient(90deg,#059669,#34D399)', label: 'Terminé' },
      { bg: 'linear-gradient(90deg,#2563EB,#60A5FA)', label: 'En cours' },
      { bg: 'linear-gradient(90deg,#DC2626,#F87171)', label: 'Bloqué' },
      { bg: 'linear-gradient(90deg,#374151,#6B7280)', label: 'À faire' },
    ].map(l => `
      <div style="display:flex;align-items:center;gap:5px;font-size:10px;color:#555;">
        <div style="width:14px;height:9px;border-radius:2px;background:${l.bg};-webkit-print-color-adjust:exact;print-color-adjust:exact;"></div>${l.label}
      </div>`).join('');

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Gantt ProSmart — ${todayLabel}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Segoe UI',Arial,sans-serif;font-size:11px;background:#fff;color:#111;padding:16px}
    @page{size:A4 landscape;margin:1cm}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding-bottom:10px;border-bottom:2px solid #059669;">
    <div>
      <div style="font-weight:800;font-size:17px;color:#059669;">⚡ ProSmart</div>
      <div style="font-size:13px;font-weight:600;color:#333;margin-top:2px;">Diagramme de Gantt</div>
    </div>
    <div style="text-align:right;font-size:10px;color:#888;line-height:1.7;">
      <div>${taskList.length} tâches · ${projects.length} projets</div>
      <div>Exporté le ${exportDate}</div>
    </div>
  </div>
  <div style="display:flex;gap:16px;margin-bottom:10px;flex-wrap:wrap;align-items:center;">
    ${legendHTML}
    <div style="display:flex;align-items:center;gap:5px;font-size:10px;color:#555;">
      <div style="width:2px;height:12px;background:#059669;opacity:0.7;"></div>Aujourd'hui
    </div>
  </div>
  <div style="border:1px solid #e0e0e0;border-radius:6px;overflow:hidden;">
    <div style="display:flex;background:#f8f8f8;border-bottom:1px solid #e0e0e0;">
      <div style="width:200px;flex-shrink:0;padding:6px 10px;font-size:10px;font-weight:600;color:#555;text-transform:uppercase;letter-spacing:0.05em;border-right:1px solid #e0e0e0;">Tâche / Projet</div>
      <div style="flex:1;position:relative;height:30px;">${weekHeaderHTML}</div>
    </div>
    <div>${bodyHTML}</div>
  </div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=1200,height=800');
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 300);
  };

  if (loading) return (
    <div className="flex items-center justify-center h-full text-brand-500">
      <i className="fa-solid fa-spinner fa-spin text-2xl mr-2"></i> Chargement du Gantt...
    </div>
  );

  return (
    <div className="h-full flex flex-col gap-4">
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
          <button
            onClick={printGantt}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-dark-700 border border-dark-600 text-dark-300 text-xs hover:border-brand-500/40 hover:text-brand-400 transition-all"
          >
            <i className="fa-solid fa-print"></i>
            Imprimer / PDF
          </button>
          <div className="flex items-center gap-2 text-xs text-brand-500">
            <i className="fa-solid fa-database text-[10px]"></i>
            <span>
              {taskList.length} tâches · {projects.length} projets · Réf: {ganttStart.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' })}
            </span>
          </div>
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
                            className="absolute top-1/2 -translate-y-1/2 rounded-[5px] flex items-center px-2 cursor-pointer hover:brightness-110 transition-all shadow-lg overflow-hidden"
                            style={{
                              left:   `${task.start * CELL_W}px`,
                              width:  `${Math.max(task.duration * CELL_W - 4, 24)}px`,
                              height: '22px',
                              background: barGradients[task.color],
                            }}
                            title={`${task.name} · ${task.duration}j · ${task.progress}%`}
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
