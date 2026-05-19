import { NavLink, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

export default function Sidebar({ collapsed }) {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [taskCount, setTaskCount] = useState(null);
  const [projectCount, setProjectCount] = useState(null);
  const [teamCount, setTeamCount] = useState(null);

  useEffect(() => {
    if (hasPermission('view_tasks')) {
      api.get('/tasks')
        .then(res => {
          const active = res.data.data.filter(t => t.status !== 'done').length;
          setTaskCount(active > 0 ? active : null);
        })
        .catch(() => setTaskCount(null));
    }
    if (hasPermission('view_projects')) {
      api.get('/projects/stats/overview')
        .then(res => {
          const total = res.data.data?.total;
          setProjectCount(total > 0 ? total : null);
        })
        .catch(() => setProjectCount(null));
    }
    if (hasPermission('view_teams')) {
      api.get('/teams/stats/overview')
        .then(res => {
          const total = res.data.data?.total;
          setTeamCount(total > 0 ? total : null);
        })
        .catch(() => setTeamCount(null));
    }
  }, []);

  const role = user?.role;
  const isAdmin = role === 'Administrateur';
  const isChef = role === 'Chef projet';
  const isDirection = role === 'Direction';

  const navItems = [
    { section: 'Principal', items: [
      ...(hasPermission('view_dashboard') ? [{ to: '/dashboard', icon: 'fa-grid-2', label: 'Dashboard' }] : []),
      ...(hasPermission('view_projects') ? [{ to: '/projects', icon: 'fa-folder-open', label: 'Projets', badge: projectCount }] : []),
      ...(hasPermission('view_tasks') ? [{ to: '/tasks', icon: 'fa-list-check', label: 'Tâches', badge: taskCount }] : []),
      ...(hasPermission('view_gantt') ? [{ to: '/gantt', icon: 'fa-chart-gantt', label: 'Gantt' }] : []),
      ...(hasPermission('view_teams') ? [{ to: '/teams', icon: 'fa-users', label: 'Équipes', badge: teamCount }] : []),
    ]},
    ...(hasPermission('view_analytics') ? [{ section: 'Intelligence', items: [
      { to: '/estimation', icon: 'fa-brain', label: 'Prédiction Retards' },
      { to: '/analytics', icon: 'fa-chart-line', label: 'Analytiques' },
    ]}] : []),
    ...(isAdmin ? [{ section: 'Système', items: [
      { to: '/settings', icon: 'fa-gear', label: 'Paramètres' },
    ]}] : []),
  ];

  return (
    <aside className={`${collapsed ? 'w-16' : 'w-60'} flex-shrink-0 flex flex-col bg-dark-800 border-r border-dark-600/60 transition-all duration-300`}>
      {/* Logo */}
      <div className={`${collapsed ? 'px-3 py-5 justify-center' : 'px-5 py-5'} flex items-center gap-3 border-b border-dark-600/60`}>
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-600 to-violet-500 flex items-center justify-center flex-shrink-0 shadow-lg shadow-brand-600/30">
          <i className="fa-solid fa-diagram-project text-white text-[13px]"></i>
        </div>
        {!collapsed && (
          <div className="flex-1 min-w-0">
            <div className="font-syne font-bold text-white text-[15px] leading-tight tracking-tight">ProSmart</div>
            <div className="text-[9px] text-brand-500/80 font-medium tracking-[0.15em] uppercase mt-0.5">Gestion · Projets</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-3 overflow-y-auto px-2">
        {navItems.map((section) => (
          <div key={section.section} className="mb-4">
            {!collapsed && (
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-dark-400 px-3 mb-1.5">
                {section.section}
              </p>
            )}
            {section.items.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] mb-0.5 font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-brand-600/15 text-brand-500 shadow-sm'
                      : 'text-dark-400 hover:bg-dark-700 hover:text-white'
                  }`
                }
              >
                <i className={`fa-solid ${item.icon} text-[13px] w-4 text-center flex-shrink-0`}></i>
                {!collapsed && <span className="flex-1">{item.label}</span>}
                {!collapsed && item.badge && (
                  <span className="bg-brand-600/20 text-brand-500 text-[10px] font-bold px-1.5 py-0.5 rounded-md min-w-[20px] text-center leading-none">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* User */}
      <div className="p-3 border-t border-dark-600/60">
        <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : 'px-1'}`}>
          <button
            onClick={() => navigate('/profile')}
            className="w-8 h-8 rounded-xl overflow-hidden bg-gradient-to-br from-violet-600 to-indigo-500 flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0 hover:ring-2 hover:ring-brand-500 transition-all"
            title="Mon profil"
          >
            {user?.avatar
              ? <img src={`http://localhost:5000${user.avatar}`} alt="avatar" className="w-full h-full object-cover" />
              : (user?.initials || 'AM')
            }
          </button>
          {!collapsed && (
            <>
              <button onClick={() => navigate('/profile')} className="flex-1 min-w-0 text-left hover:opacity-80 transition-opacity">
                <div className="text-[13px] font-semibold text-white truncate leading-tight">{user?.fullName || 'Ahmed Mansouri'}</div>
                <div className="text-[10px] text-dark-400 truncate">{user?.role || 'Chef de projet'}</div>
              </button>
              <button onClick={logout} className="w-7 h-7 rounded-lg flex items-center justify-center text-dark-400 hover:text-red-400 hover:bg-red-400/10 transition-all" title="Déconnexion">
                <i className="fa-solid fa-right-from-bracket text-[11px]"></i>
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
