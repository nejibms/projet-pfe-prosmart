import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function Sidebar({ collapsed }) {
  const { user, logout, hasPermission } = useAuth();

  const role = user?.role;
  const isAdmin = role === 'Administrateur';
  const isChef = role === 'Chef projet';
  const isDirection = role === 'Direction';

  const navItems = [
    { section: 'Principal', items: [
      ...(hasPermission('view_dashboard') ? [{ to: '/dashboard', icon: 'fa-grid-2', label: 'Dashboard' }] : []),
      ...(hasPermission('view_projects') ? [{ to: '/projects', icon: 'fa-folder-open', label: 'Projets' }] : []),
      ...(hasPermission('view_tasks') ? [{ to: '/tasks', icon: 'fa-list-check', label: 'Tâches', badge: '8' }] : []),
      ...(hasPermission('view_gantt') ? [{ to: '/gantt', icon: 'fa-chart-gantt', label: 'Gantt' }] : []),
      ...(hasPermission('view_teams') ? [{ to: '/teams', icon: 'fa-users', label: 'Équipes' }] : []),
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
    <aside className={`${collapsed ? 'w-16' : 'w-64'} flex-shrink-0 flex flex-col border-r border-dark-600 bg-dark-800 transition-all duration-300`}>
      {/* Logo */}
      <div className="p-5 border-b border-dark-600">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center glow-sm flex-shrink-0">
            <i className="fa-solid fa-bolt text-dark-900 text-sm"></i>
          </div>
          {!collapsed && (
            <div className="flex-1">
              <div className="font-syne font-extrabold text-white text-lg leading-tight">ProSmart</div>
              <div className="text-[10px] text-brand-500 font-medium tracking-widest uppercase">AI · Projets</div>
            </div>
          )}
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 overflow-y-auto">
        {navItems.map((section) => (
          <div key={section.section} className="px-3 mb-2">
            {!collapsed && (
              <p className="text-[10px] font-semibold uppercase tracking-widest text-dark-400 px-3 mb-2">
                {section.section}
              </p>
            )}
            {section.items.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm mb-1 transition-all duration-200 border-l-2 ${
                    isActive
                      ? 'bg-brand-500/[0.06] border-l-brand-500 text-brand-500'
                      : 'border-l-transparent text-[#8B949E] hover:bg-brand-500/[0.06] hover:border-l-brand-500 hover:text-brand-500'
                  }`
                }
              >
                <i className={`fa-solid ${item.icon} w-4 text-center`}></i>
                {!collapsed && <span>{item.label}</span>}
                {!collapsed && item.badge && (
                  <span className="ml-auto bg-brand-600 text-dark-900 text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* User */}
      <div className="p-4 border-t border-dark-600">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-600 to-blue-500 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
            {user?.initials || 'AM'}
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-white truncate">{user?.fullName || 'Ahmed Mansouri'}</div>
                <div className="text-[11px] text-dark-400 truncate">{user?.role || 'Chef de projet'}</div>
              </div>
              <button onClick={logout} className="text-dark-400 hover:text-red-400 transition-colors" title="Déconnexion">
                <i className="fa-solid fa-right-from-bracket text-xs"></i>
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
