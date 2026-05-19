import { useState, useEffect, useRef } from 'react';
import { getNotifications, getUnreadNotificationCount, markAllNotificationsAsRead, markNotificationAsRead, getProjects, getTasksKanban } from '../../services/api';
import { useSearch } from '../../context/SearchContext';
import { useLocation, useNavigate } from 'react-router-dom';

const NOTIF_CONFIG = {
  task_assigned:       { icon: 'fa-list-check',        color: 'text-blue-400',   bg: 'bg-blue-500/10' },
  task_reassigned:     { icon: 'fa-user-pen',           color: 'text-purple-400', bg: 'bg-purple-500/10' },
  project_assigned:    { icon: 'fa-folder-open',        color: 'text-brand-400',  bg: 'bg-brand-500/10' },
  member_reassigned:   { icon: 'fa-user-gear',          color: 'text-orange-400', bg: 'bg-orange-500/10' },
  task_deleted:        { icon: 'fa-trash',              color: 'text-red-400',    bg: 'bg-red-500/10' },
  project_deleted:     { icon: 'fa-folder-minus',       color: 'text-red-400',    bg: 'bg-red-500/10' },
  task_declaration:    { icon: 'fa-file-signature',     color: 'text-yellow-400', bg: 'bg-yellow-500/10' },
  declaration_accepted:{ icon: 'fa-circle-check',       color: 'text-brand-400',  bg: 'bg-brand-500/10' },
  declaration_rejected:{ icon: 'fa-circle-xmark',       color: 'text-red-400',    bg: 'bg-red-500/10' },
};

export default function Topbar({ onToggleSidebar }) {
  const today = new Date().toLocaleDateString('fr-FR', { month: 'short', day: '2-digit', year: 'numeric' });
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const { searchQuery, setSearchQuery } = useSearch();
  const [localSearch, setLocalSearch] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [allItems, setAllItems] = useState([]);
  const location = useLocation();
  const navigate = useNavigate();
  const searchRef = useRef(null);

  useEffect(() => {
    loadUnreadCount();
    loadAllItems();
    const interval = setInterval(loadUnreadCount, 30000);
    return () => clearInterval(interval);
  }, []);

  // Fermer suggestions quand on clique en dehors
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadUnreadCount = async () => {
    try {
      const res = await getUnreadNotificationCount();
      setUnreadCount(res.data.count);
    } catch (err) {
      console.error('Error loading unread count:', err);
    }
  };

  const loadNotifications = async () => {
    try {
      const res = await getNotifications();
      setNotifications(res.data.data);
    } catch (err) {
      console.error('Error loading notifications:', err);
    }
  };

  const handleNotificationClick = () => {
    if (!showNotifications) {
      loadNotifications();
    }
    setShowNotifications(!showNotifications);
  };

  const handleMarkAllAsRead = async () => {
    try {
      await markAllNotificationsAsRead();
      setUnreadCount(0);
      loadNotifications();
    } catch (err) {
      console.error('Error marking all as read:', err);
    }
  };

  const handleNotifItemClick = async (notif) => {
    // Marquer comme lu si non lu
    if (!notif.read) {
      try {
        await markNotificationAsRead(notif._id);
        setNotifications(prev => prev.map(n => n._id === notif._id ? { ...n, read: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch (err) {
        console.error('Error marking notification as read:', err);
      }
    }
    // Naviguer si lien disponible
    if (notif.type === 'task_declaration' || notif.type === 'declaration_accepted' || notif.type === 'declaration_rejected') {
      navigate('/tasks');
    } else if (notif.type?.includes('project')) {
      navigate('/projects');
    } else if (notif.type?.includes('task')) {
      navigate('/tasks');
    }
    setShowNotifications(false);
  };

  const loadAllItems = async () => {
    try {
      const [projectsRes, tasksRes] = await Promise.all([
        getProjects(),
        getTasksKanban()
      ]);
      
      const items = [];
      
      if (projectsRes.data.success) {
        projectsRes.data.data.forEach(p => {
          items.push({
            id: p._id,
            type: 'Projet',
            name: p.name,
            status: p.status,
            icon: 'fa-folder',
            color: p.color,
            route: '/projects'
          });
        });
      }
      
      if (tasksRes.data.success) {
        const allTasks = [
          ...(tasksRes.data.data.todo || []),
          ...(tasksRes.data.data.inprogress || []),
          ...(tasksRes.data.data.blocked || []),
          ...(tasksRes.data.data.done || [])
        ];
        allTasks.forEach(t => {
          items.push({
            id: t._id || t.id,
            type: 'Tâche',
            name: t.title,
            status: t.status,
            category: t.category,
            icon: 'fa-list-check',
            route: '/tasks'
          });
        });
      }
      
      setAllItems(items);
    } catch (err) {
      console.error('Error loading items for search:', err);
    }
  };

  const handleInputChange = (e) => {
    const value = e.target.value;
    setLocalSearch(value);
    
    if (value.trim().length > 0) {
      const query = value.toLowerCase();
      const filtered = allItems.filter(item =>
        item.name?.toLowerCase().includes(query)
      ).slice(0, 8); // Max 8 suggestions
      
      setSuggestions(filtered);
      setShowSuggestions(true);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleSuggestionClick = (suggestion) => {
    setLocalSearch(suggestion.name);
    setSearchQuery(suggestion.name);
    setShowSuggestions(false);
    navigate(suggestion.route);
  };

  return (
    <header className="h-14 border-b border-dark-600 flex items-center justify-between px-6 flex-shrink-0 bg-dark-800">
      <div className="flex items-center gap-4">
        <button onClick={onToggleSidebar} className="text-dark-400 hover:text-white transition-colors">
          <i className="fa-solid fa-bars"></i>
        </button>
        <div className="relative" ref={searchRef}>
          <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-dark-400 text-xs z-10"></i>
          <input
            value={localSearch}
            onChange={handleInputChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setSearchQuery(localSearch);
                setShowSuggestions(false);
              }
            }}
            placeholder="Rechercher projets, tâches..."
            className="bg-dark-700 border border-dark-500 rounded-lg pl-9 pr-4 py-1.5 text-sm text-white placeholder-dark-400 focus:outline-none focus:border-brand-600 w-72 transition-colors"
          />
          {localSearch && (
            <button
              onClick={() => {
                setLocalSearch('');
                setSearchQuery('');
                setShowSuggestions(false);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 hover:text-white z-10"
            >
              <i className="fa-solid fa-xmark text-xs"></i>
            </button>
          )}
          
          {/* Dropdown suggestions */}
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-dark-700 border border-dark-600 rounded-lg shadow-xl z-50 max-h-64 overflow-y-auto">
              {suggestions.map((suggestion, index) => (
                <button
                  key={`${suggestion.type}-${suggestion.id}-${index}`}
                  onClick={() => handleSuggestionClick(suggestion)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-dark-600 transition-colors border-b border-dark-600 last:border-b-0"
                >
                  <div className={`w-6 h-6 rounded flex items-center justify-center text-[10px] ${suggestion.type === 'Projet' ? 'bg-brand-500/20 text-brand-500' : 'bg-blue-500/20 text-blue-400'}`}>
                    <i className={`fa-solid ${suggestion.icon}`}></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white truncate">{suggestion.name}</p>
                    <p className="text-[10px] text-dark-400">{suggestion.type}</p>
                  </div>
                  <i className="fa-solid fa-arrow-right text-dark-400 text-xs"></i>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="relative">
          <button
            onClick={handleNotificationClick}
            className="text-dark-400 hover:text-brand-500 transition-colors relative"
            title="Notifications"
          >
            <i className="fa-solid fa-bell text-sm"></i>
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          {showNotifications && (
            <div className="absolute right-0 top-full mt-2 w-80 bg-dark-700 border border-dark-600 rounded-xl shadow-xl z-50">
              <div className="p-3 border-b border-dark-600 flex items-center justify-between">
                <h3 className="font-semibold text-white text-sm">Notifications</h3>
                <button
                  onClick={handleMarkAllAsRead}
                  className="text-[10px] text-brand-500 hover:text-brand-400"
                >
                  Tout marquer comme lu
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <i className="fa-solid fa-bell-slash text-dark-500 text-xl mb-2"></i>
                    <p className="text-xs text-dark-400">Aucune notification</p>
                  </div>
                ) : (
                  notifications.map((notif) => {
                    const cfg = NOTIF_CONFIG[notif.type] || { icon: 'fa-bell', color: 'text-dark-400', bg: 'bg-dark-600' };
                    return (
                      <div
                        key={notif._id}
                        onClick={() => handleNotifItemClick(notif)}
                        className={`flex items-start gap-2.5 px-3 py-2.5 border-b border-dark-600 hover:bg-dark-600 transition-colors cursor-pointer ${!notif.read ? 'bg-brand-500/5 border-l-2 border-l-brand-500' : ''}`}
                      >
                        {/* Icône type */}
                        <div className={`w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center mt-0.5 ${cfg.bg}`}>
                          <i className={`fa-solid ${cfg.icon} text-[11px] ${cfg.color}`}></i>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <p className="text-xs font-semibold text-white truncate">{notif.title}</p>
                            {!notif.read && <span className="w-1.5 h-1.5 rounded-full bg-brand-500 flex-shrink-0"></span>}
                          </div>
                          <p className="text-[11px] text-dark-400 leading-relaxed">{notif.message}</p>
                          <p className="text-[10px] text-dark-500 mt-1">
                            {new Date(notif.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
        <div className="h-6 w-px bg-dark-500"></div>
        <span className="text-xs text-dark-400">{today}</span>
      </div>
    </header>
  );
}
