import { useState, useEffect } from 'react';
import { getMembers, addMember, deleteMember, getRoles, createRole, updateRole, deleteRole } from '../services/api';
import { useAuth } from '../context/AuthContext';

const Badge = ({ type, children }) => {
  const c = { green: 'bg-brand-500/10 text-brand-500 border-brand-500/20', yellow: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20', red: 'bg-red-500/10 text-red-400 border-red-500/20', blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20', gray: 'bg-dark-400/30 text-[#8B949E] border-dark-500' };
  return <span className={`text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full border ${c[type] || c.green}`}>{children}</span>;
};

const gradients = [
  'from-brand-600 to-blue-500', 'from-purple-500 to-pink-500',
  'from-yellow-500 to-orange-500', 'from-green-500 to-teal-500',
  'from-blue-500 to-indigo-500', 'from-red-500 to-pink-600', 'from-teal-500 to-cyan-500',
];

const enrichMember = (m, index) => {
  const workload = m.workload ?? 0;
  const loadColor   = workload > 85 ? 'text-red-400' : workload > 60 ? 'text-yellow-400' : 'text-green-400';
  const barColor    = workload > 85 ? 'bg-red-500'   : workload > 60 ? 'bg-yellow-500'   : 'bg-green-500';
  const statusBadge = workload > 85 ? 'red'          : m.status === 'congé' ? 'gray'      : workload > 60 ? 'yellow' : 'green';
  const statusLabel = workload > 85 ? 'Surcharge'    : m.status === 'congé' ? 'En congé'  : workload > 60 ? 'Chargé' : 'Disponible';
  const statusDot   = m.status === 'active' ? 'bg-green-400' : m.status === 'congé' ? 'bg-yellow-400' : 'bg-gray-400';
  const initials    = m.initials || `${m.firstName?.[0] || ''}${m.lastName?.[0] || ''}`.toUpperCase();
  return { ...m, workload, loadColor, barColor, statusBadge, statusLabel, statusDot, initials, gradient: gradients[index % gradients.length] };
};

// All app permissions
const ALL_PERMISSIONS = [
  { key: 'view_dashboard',       label: 'Voir le tableau de bord',              group: 'Dashboard',                 icon: 'fa-chart-line' },
  { key: 'view_projects',        label: 'Voir les projets',                     group: 'Projets',                   icon: 'fa-folder' },
  { key: 'create_project',       label: 'Créer un projet',                      group: 'Projets',                   icon: 'fa-folder-plus' },
  { key: 'delete_project',       label: 'Supprimer un projet',                  group: 'Projets',                   icon: 'fa-folder-minus' },
  { key: 'view_tasks',           label: 'Voir les tâches',                      group: 'Tâches',                    icon: 'fa-list-check' },
  { key: 'create_task',          label: 'Créer une tâche',                      group: 'Tâches',                    icon: 'fa-circle-plus' },
  { key: 'update_task',          label: 'Modifier une tâche (complet)',         group: 'Tâches',                    icon: 'fa-pen-to-square' },
  { key: 'delete_task',          label: 'Supprimer une tâche',                  group: 'Tâches',                    icon: 'fa-trash' },
  { key: 'update_task_status',   label: "Changer le statut d'une tâche",        group: 'Tâches',                    icon: 'fa-arrows-rotate' },
  { key: 'update_task_progress', label: "Mettre à jour l'avancement",           group: 'Tâches',                    icon: 'fa-percent' },
  { key: 'upload_attachment',    label: 'Joindre / supprimer des fichiers',      group: 'Tâches',                    icon: 'fa-paperclip' },
  { key: 'view_teams',           label: "Voir la page Équipe",                  group: 'Équipe',                    icon: 'fa-users' },
  { key: 'manage_members',       label: 'Ajouter / modifier des membres',       group: 'Équipe',                    icon: 'fa-user-gear' },
  { key: 'view_gantt',           label: 'Voir le diagramme de Gantt',           group: 'Planification',             icon: 'fa-bars-progress' },
  { key: 'view_analytics',       label: 'Voir les analytiques',                 group: 'Intelligence Artificielle', icon: 'fa-chart-line' },
  { key: 'use_ai',               label: 'Fonctionnalités IA',                   group: 'Intelligence Artificielle', icon: 'fa-brain' },
];
const PERMISSION_GROUPS = [...new Set(ALL_PERMISSIONS.map(p => p.group))];

const ROLE_COLORS = {
  'Administrateur': '#F87171', 'Chef projet': '#6EE7B7', 'Direction': '#A855F7',
  'Membre': '#8B949E', 'Développeur': '#60A5FA', 'Designer': '#F472B6',
  'Data Engineer': '#FBB924', 'DevOps': '#34D399',
};
const SYSTEM_ROLES = ['Administrateur', 'Chef projet', 'Direction', 'Membre', 'Développeur', 'Designer', 'Data Engineer', 'DevOps'];

// The 3 fixed roles shown in Add Member + "Nouveau rôle" option
const FIXED_ROLES = ['Chef projet', 'Direction', 'Membre'];

// Local fallback permissions per role (used when DB roles haven't loaded yet)
const LOCAL_ROLE_PERMISSIONS = {
  'Chef projet': ['view_dashboard', 'view_projects', 'create_project', 'delete_project', 'view_tasks', 'create_task', 'update_task', 'delete_task', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'manage_members', 'view_gantt', 'view_analytics', 'use_ai'],
  'Direction':   ['view_dashboard', 'view_projects', 'view_tasks', 'view_teams', 'view_gantt', 'view_analytics', 'use_ai'],
  'Membre':      ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
};

// Permissions checkbox list — grouped, compact
function PermissionSelector({ value, onChange }) {
  const toggle = (key) => onChange(value.includes(key) ? value.filter(k => k !== key) : [...value, key]);
  const toggleGroup = (group) => {
    const keys = ALL_PERMISSIONS.filter(p => p.group === group).map(p => p.key);
    const allOn = keys.every(k => value.includes(k));
    onChange(allOn ? value.filter(k => !keys.includes(k)) : [...new Set([...value, ...keys])]);
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider flex items-center gap-2">
          <i className="fa-solid fa-shield-halved text-brand-500"></i>Permissions
          <span className="bg-brand-600 text-dark-900 text-[10px] font-bold px-1.5 py-0.5 rounded-full">{value.length}</span>
        </span>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => onChange(ALL_PERMISSIONS.map(p => p.key))}
            className="text-[10px] text-brand-500 border border-brand-500/30 bg-brand-500/5 px-2 py-1 rounded-lg hover:bg-brand-500/15 transition-colors">
            Tout accorder
          </button>
          <button type="button" onClick={() => onChange([])}
            className="text-[10px] text-dark-400 border border-dark-500 px-2 py-1 rounded-lg hover:text-white transition-colors">
            Tout retirer
          </button>
        </div>
      </div>
      {PERMISSION_GROUPS.map(group => {
        const groupPerms = ALL_PERMISSIONS.filter(p => p.group === group);
        const allOn = groupPerms.every(p => value.includes(p.key));
        const someOn = groupPerms.some(p => value.includes(p.key));
        return (
          <div key={group} className="bg-dark-700/50 border border-dark-600 rounded-xl overflow-hidden">
            {/* Group header — click to toggle all */}
            <button type="button" onClick={() => toggleGroup(group)}
              className="w-full flex items-center justify-between px-3 py-2 hover:bg-dark-700 transition-colors">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white">{group}</span>
                <span className={`text-[9px] font-mono px-1 py-0.5 rounded ${allOn ? 'bg-brand-500/20 text-brand-400' : someOn ? 'bg-yellow-500/20 text-yellow-400' : 'bg-dark-600 text-dark-500'}`}>
                  {groupPerms.filter(p => value.includes(p.key)).length}/{groupPerms.length}
                </span>
              </div>
              <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all flex-shrink-0 ${allOn ? 'bg-brand-500 border-brand-500' : someOn ? 'bg-brand-500/30 border-brand-500/60' : 'border-dark-500'}`}>
                {allOn && <i className="fa-solid fa-check text-dark-900 text-[7px]"></i>}
                {someOn && !allOn && <div className="w-2 h-0.5 bg-brand-400 rounded"></div>}
              </div>
            </button>
            {/* Individual checkboxes */}
            <div className="grid grid-cols-2 gap-1 px-2 pb-2">
              {groupPerms.map(p => {
                const on = value.includes(p.key);
                return (
                  <button key={p.key} type="button" onClick={() => toggle(p.key)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] text-left transition-all
                      ${on ? 'bg-brand-500/10 border-brand-500/25 text-white' : 'bg-dark-700 border-dark-600 text-dark-400 hover:border-dark-500 hover:text-white'}`}>
                    <i className={`fa-solid ${p.icon} text-[10px] flex-shrink-0 ${on ? 'text-brand-500' : 'text-dark-600'}`}></i>
                    <span className="flex-1 leading-tight">{p.label}</span>
                    <div className={`w-3.5 h-3.5 rounded border flex-shrink-0 flex items-center justify-center transition-all ${on ? 'bg-brand-500 border-brand-500' : 'border-dark-500'}`}>
                      {on && <i className="fa-solid fa-check text-dark-900 text-[7px]"></i>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Teams() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Administrateur';
  const [tab, setTab] = useState('membres');

  // ---- Membres ----
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('Tous les rôles');
  const [showAddModal, setShowAddModal] = useState(false);
  const [memberForm, setMemberForm] = useState({
    firstName: '', lastName: '', email: '', contactEmail: '', password: '',
    role: 'Membre', skills: '', availability: '', permissions: []
  });
  // 'existing' | 'new'
  const [roleMode, setRoleMode] = useState('existing');
  // Inline new role form (inside Add Member modal)
  const [inlineRole, setInlineRole] = useState({ name: '', description: '', color: '#60A5FA', permissions: [] });
  const [savingMember, setSavingMember] = useState(false);
  const [memberError, setMemberError] = useState('');

  // ---- Rôles tab ----
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);
  const [editPerms, setEditPerms] = useState(null);
  const [savingPerms, setSavingPerms] = useState(false);

  // ---- New Role standalone modal ----
  const [showNewRoleModal, setShowNewRoleModal] = useState(false);
  const [newRoleForm, setNewRoleForm] = useState({ name: '', description: '', color: '#60A5FA', permissions: [] });
  const [savingNewRole, setSavingNewRole] = useState(false);

  useEffect(() => { loadMembers(); }, []);
  useEffect(() => { if (tab === 'roles') loadRoles(); }, [tab]);
  // Load roles for the Add Member modal too
  useEffect(() => { loadRoles(); }, []);

  const loadMembers = async () => {
    setLoading(true);
    try {
      const res = await getMembers();
      if (res.data.success) setMembers(res.data.data.map((m, i) => enrichMember(m, i)));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const loadRoles = async () => {
    setRolesLoading(true);
    try {
      const res = await getRoles();
      if (res.data.success) {
        setRoles(res.data.data);
        if (selectedRole) {
          const fresh = res.data.data.find(r => r._id === selectedRole._id);
          if (fresh) setSelectedRole(fresh);
        }
      }
    } catch (err) { console.error(err); }
    finally { setRolesLoading(false); }
  };

  const openAddModal = () => {
    const defaultRole = 'Membre';
    const defaultPerms = getRoleObj(defaultRole)?.permissions || LOCAL_ROLE_PERMISSIONS[defaultRole] || [];
    setMemberForm({ firstName: '', lastName: '', email: '', contactEmail: '', password: '', role: defaultRole, skills: '', availability: '', permissions: defaultPerms });
    setRoleMode('existing');
    setInlineRole({ name: '', description: '', color: '#60A5FA', permissions: [] });
    setMemberError('');
    setShowAddModal(true);
  };

  const handleCreateMember = async () => {
    setMemberError('');
    if (!memberForm.firstName || !memberForm.lastName || !memberForm.email || !memberForm.password) {
      setMemberError('Veuillez remplir tous les champs obligatoires.');
      return;
    }
    if (!memberForm.skills || memberForm.skills.trim() === '') {
      setMemberError('Les compétences sont obligatoires pour les suggestions IA.');
      return;
    }
    if (memberForm.availability) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const avail = new Date(memberForm.availability);
      if (avail < today) {
        alert('La date de disponibilité doit être égale ou supérieure à aujourd\'hui.');
        return;
      }
    }
    setSavingMember(true);
    try {
      let finalRole = memberForm.role;
      let finalPermissions = memberForm.permissions;
      // If creating a new inline role first
      if (roleMode === 'new') {
        if (!inlineRole.name.trim()) { alert('Veuillez saisir le nom du nouveau rôle'); setSavingMember(false); return; }
        const roleRes = await createRole(inlineRole);
        if (!roleRes.data.success) { alert('Erreur création rôle'); setSavingMember(false); return; }
        finalRole = roleRes.data.data.name;
        finalPermissions = inlineRole.permissions; // Utiliser les permissions du nouveau rôle
        await loadRoles();
      }
      await addMember({
        ...memberForm,
        role: finalRole,
        skills: memberForm.skills ? memberForm.skills.split(',').map(s => s.trim()) : [],
        permissions: finalPermissions
      });
      setShowAddModal(false);
      loadMembers();
    } catch (err) {
      setMemberError(err.response?.data?.message || "Erreur lors de l'ajout du membre.");
    } finally { setSavingMember(false); }
  };

  // ---- Role tab actions ----
  const openRole = (r) => { setSelectedRole(r); setEditPerms(null); };
  const startEdit = () => setEditPerms([...(selectedRole.permissions || [])]);
  const cancelEdit = () => setEditPerms(null);
  const togglePerm = (key) => setEditPerms(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  const toggleGroup = (group) => {
    const keys = ALL_PERMISSIONS.filter(p => p.group === group).map(p => p.key);
    const allOn = keys.every(k => editPerms.includes(k));
    setEditPerms(prev => allOn ? prev.filter(k => !keys.includes(k)) : [...new Set([...prev, ...keys])]);
  };
  const savePerms = async () => {
    if (!selectedRole || editPerms === null) return;
    setSavingPerms(true);
    try {
      const res = await updateRole(selectedRole._id, { permissions: editPerms });
      if (res.data.success) { setSelectedRole(res.data.data); setEditPerms(null); loadRoles(); }
    } catch (err) { alert(err.response?.data?.message || 'Erreur sauvegarde'); }
    finally { setSavingPerms(false); }
  };
  const handleDeleteRole = async (id) => {
    if (!confirm('Supprimer ce rôle ?')) return;
    try { await deleteRole(id); setSelectedRole(null); setEditPerms(null); loadRoles(); }
    catch (err) { alert(err.response?.data?.message || 'Erreur suppression'); }
  };

  const handleDeleteMember = async (id, name) => {
    if (!confirm(`Supprimer le membre "${name}" ?\n\nLes tâches et projets assignés à ce membre seront réassignés automatiquement par l'IA.`)) return;
    try {
      const res = await deleteMember(id);
      if (res.data.success) {
        alert(res.data.message);
        loadMembers();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Erreur suppression');
    }
  };
  const handleCreateNewRole = async () => {
    if (!newRoleForm.name.trim()) return;
    setSavingNewRole(true);
    try {
      await createRole(newRoleForm);
      setShowNewRoleModal(false);
      setNewRoleForm({ name: '', description: '', color: '#60A5FA', permissions: [] });
      loadRoles();
    } catch (err) { alert(err.response?.data?.message || 'Erreur création rôle'); }
    finally { setSavingNewRole(false); }
  };

  const roleFilterOptions = ['Tous les rôles', ...new Set(members.map(m => m.role))];
  const filtered = filter === 'Tous les rôles' ? members : members.filter(m => m.role === filter);
  const avgWorkload = members.length ? Math.round(members.reduce((a, m) => a + m.workload, 0) / members.length) : 0;
  const activePerms = editPerms !== null ? editPerms : (selectedRole?.permissions || []);

  // Get role object from DB for a fixed role name
  const getRoleObj = (name) => roles.find(r => r.name === name);

  const stats = [
    { icon: 'fa-users',        bg: 'bg-brand-600/10', iconColor: 'text-brand-500', value: members.length,                                   label: 'Total membres' },
    { icon: 'fa-circle-check', bg: 'bg-green-500/10', iconColor: 'text-green-400', value: members.filter(m => m.status === 'active').length, label: 'Actifs' },
    { icon: 'fa-fire',         bg: 'bg-red-500/10',   iconColor: 'text-red-400',   value: members.filter(m => m.workload > 85).length,       label: 'Surcharge' },
    { icon: 'fa-chart-bar',    bg: 'bg-blue-500/10',  iconColor: 'text-blue-400',  value: `${avgWorkload}%`,                                 label: 'Charge moy.' },
  ];

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-syne font-bold text-2xl text-white">Gestion des Équipes</h1>
          <p className="text-sm text-dark-400 mt-1">{members.length} membres · {members.filter(m => m.status === 'active').length} actifs</p>
        </div>
        <div className="flex items-center gap-3">
          {tab === 'membres' && (
            <>
              <select value={filter} onChange={e => setFilter(e.target.value)}
                className="bg-dark-700 border border-dark-600 text-white rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-brand-600">
                {roleFilterOptions.map(r => <option key={r}>{r}</option>)}
              </select>
              {isAdmin && (
                <button onClick={openAddModal}
                  className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
                  <i className="fa-solid fa-user-plus text-xs"></i>Ajouter Membre
                </button>
              )}
            </>
          )}
          {tab === 'roles' && isAdmin && (
            <button onClick={() => setShowNewRoleModal(true)}
              className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
              <i className="fa-solid fa-plus text-xs"></i>Nouveau Rôle
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-5">
        {stats.map(s => (
          <div key={s.label} className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg ${s.bg} flex items-center justify-center`}><i className={`fa-solid ${s.icon} ${s.iconColor}`}></i></div>
            <div><div className="text-xl font-syne font-bold text-white">{s.value}</div><div className="text-xs text-dark-400">{s.label}</div></div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-dark-700/50 border border-dark-600 rounded-xl p-1 mb-5 w-fit">
        <button onClick={() => setTab('membres')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${tab === 'membres' ? 'bg-dark-600 text-white' : 'text-dark-400 hover:text-white'}`}>
          <i className="fa-solid fa-users mr-2"></i>Membres
          <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full font-bold ${tab === 'membres' ? 'bg-brand-600 text-dark-900' : 'bg-dark-600 text-dark-400'}`}>{members.length}</span>
        </button>
        <button onClick={() => setTab('roles')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${tab === 'roles' ? 'bg-dark-600 text-white' : 'text-dark-400 hover:text-white'}`}>
          <i className="fa-solid fa-shield-halved mr-2"></i>Rôles & Permissions
          {roles.length > 0 && <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full font-bold ${tab === 'roles' ? 'bg-brand-600 text-dark-900' : 'bg-dark-600 text-dark-400'}`}>{roles.length}</span>}
        </button>
      </div>

      {/* ===== TAB MEMBRES ===== */}
      {tab === 'membres' && (
        <>
          {loading && <div className="flex items-center justify-center py-20"><i className="fa-solid fa-spinner fa-spin text-brand-500 text-2xl"></i></div>}
          {!loading && filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-14 h-14 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mb-3">
                <i className="fa-solid fa-users text-brand-500 text-xl"></i>
              </div>
              <h3 className="font-syne font-bold text-white mb-1">Aucun membre</h3>
              <p className="text-dark-400 text-sm">Ajoutez des membres à l'équipe pour les voir ici.</p>
            </div>
          )}
          {!loading && filtered.length > 0 && (
            <div className="grid grid-cols-3 gap-4">
              {filtered.map(m => (
                <div key={m._id} className={`bg-dark-800 border border-dark-600 rounded-xl p-5 hover:border-brand-500/30 hover:-translate-y-0.5 hover:shadow-lg transition-all ${m.status === 'congé' ? 'opacity-70' : ''}`}>
                  <div className="flex items-start gap-4 mb-4">
                    <div className="relative">
                      <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${m.gradient} flex items-center justify-center text-lg font-syne font-bold text-white`}>{m.initials}</div>
                      <div className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full ${m.statusDot} border-2 border-dark-800`}></div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-syne font-bold text-white">{m.firstName} {m.lastName}</h3>
                          <Badge type={m.statusBadge}>{m.statusBadge === 'red' && <i className="fa-solid fa-fire text-[9px] mr-1"></i>}{m.statusLabel}</Badge>
                        </div>
                        {isAdmin && (
                          <button
                            onClick={() => handleDeleteMember(m._id, `${m.firstName} ${m.lastName}`)}
                            className="text-dark-500 hover:text-red-400 hover:bg-red-500/10 p-1.5 rounded-lg transition-colors"
                            title="Supprimer ce membre"
                          >
                            <i className="fa-solid fa-trash text-sm"></i>
                          </button>
                        )}
                      </div>
                      <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-md mb-1"
                        style={{ background: `${ROLE_COLORS[m.role] || '#6EE7B7'}20`, color: ROLE_COLORS[m.role] || '#6EE7B7', border: `1px solid ${ROLE_COLORS[m.role] || '#6EE7B7'}40` }}>
                        {m.role}
                      </span>
                      <p className="text-[11px] text-brand-500"><i className="fa-solid fa-folder-open mr-1"></i>{m.projectCount ?? 0} projet{(m.projectCount ?? 0) !== 1 ? 's' : ''}</p>
                    </div>
                  </div>
                  <div className="mb-3">
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-dark-400">Charge de travail</span>
                      <span className={`${m.loadColor} font-bold`}>{m.workload}%</span>
                    </div>
                    <div className="h-1.5 bg-dark-600 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-1000 ${m.barColor}`} style={{ width: `${m.workload}%` }}></div>
                    </div>
                  </div>
                  {(m.skills || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {m.skills.map(s => <span key={s} className="bg-dark-700 border border-dark-600 rounded-md px-2 py-0.5 text-[11px] text-[#8B949E]">{s}</span>)}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs text-dark-400">
                    <span><i className="fa-solid fa-list-check mr-1"></i>{m.activeTasks ?? 0} tâches actives</span>
                    {(m.blockedTasks ?? 0) > 0
                      ? <span className="text-red-400"><i className="fa-solid fa-triangle-exclamation mr-1"></i>{m.blockedTasks} bloquée{m.blockedTasks > 1 ? 's' : ''}</span>
                      : <span className="text-green-400"><i className="fa-solid fa-circle-check mr-1"></i>Disponible</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ===== TAB RÔLES ===== */}
      {tab === 'roles' && (
        <div className="grid grid-cols-12 gap-5">
          <div className="col-span-4">
            <p className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>Rôles disponibles</span>
              {rolesLoading && <i className="fa-solid fa-spinner fa-spin text-brand-500 text-xs"></i>}
            </p>
            <div className="space-y-1.5">
              {roles.map(r => {
                const color = r.color || ROLE_COLORS[r.name] || '#6EE7B7';
                const isSystem = SYSTEM_ROLES.includes(r.name);
                const membersWithRole = members.filter(m => m.role === r.name).length;
                return (
                  <button key={r._id} onClick={() => openRole(r)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all ${selectedRole?._id === r._id ? 'bg-dark-600' : 'bg-dark-800 border-dark-600 hover:border-dark-500 hover:bg-dark-700/50'}`}
                    style={selectedRole?._id === r._id ? { borderColor: color + '60' } : {}}>
                    <div className="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center text-[11px] font-bold text-dark-900" style={{ background: color }}>
                      {r.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-white truncate">{r.name}</span>
                        {isSystem
                          ? <span className="text-[8px] bg-dark-600 text-dark-400 border border-dark-500 px-1 py-0.5 rounded flex-shrink-0">système</span>
                          : <span className="text-[8px] bg-brand-500/10 text-brand-400 border border-brand-500/20 px-1 py-0.5 rounded flex-shrink-0">personnalisé</span>}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-dark-500 mt-0.5">
                        <span>{r.permissions.length} permissions</span>
                        {membersWithRole > 0 && <span>· {membersWithRole} membre{membersWithRole > 1 ? 's' : ''}</span>}
                      </div>
                    </div>
                    {selectedRole?._id === r._id && <i className="fa-solid fa-chevron-right text-[10px] flex-shrink-0" style={{ color }}></i>}
                  </button>
                );
              })}
              {!rolesLoading && roles.length === 0 && <p className="text-xs text-dark-500 italic text-center py-8">Chargement...</p>}
            </div>
          </div>

          <div className="col-span-8">
            {!selectedRole ? (
              <div className="flex flex-col items-center justify-center h-full min-h-64 bg-dark-800/50 border border-dark-600 rounded-2xl text-dark-400">
                <i className="fa-solid fa-shield-halved text-4xl mb-3 opacity-30"></i>
                <p className="text-sm font-semibold">Sélectionnez un rôle</p>
                <p className="text-xs mt-1 opacity-70">pour voir et modifier ses permissions</p>
              </div>
            ) : (
              <div className="bg-dark-800 border border-dark-600 rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-dark-600"
                  style={{ background: `${selectedRole.color || ROLE_COLORS[selectedRole.name] || '#6EE7B7'}08` }}>
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold text-dark-900 flex-shrink-0"
                      style={{ background: selectedRole.color || ROLE_COLORS[selectedRole.name] || '#6EE7B7' }}>
                      {selectedRole.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-syne font-bold text-white text-lg">{selectedRole.name}</h3>
                        {SYSTEM_ROLES.includes(selectedRole.name)
                          ? <span className="text-[9px] bg-dark-600 text-dark-300 border border-dark-500 px-1.5 py-0.5 rounded">Rôle système</span>
                          : <span className="text-[9px] bg-brand-500/10 text-brand-400 border border-brand-500/20 px-1.5 py-0.5 rounded">Personnalisé</span>}
                      </div>
                      <p className="text-xs text-dark-400 mt-0.5">
                        {editPerms !== null
                          ? <span className="text-yellow-400"><i className="fa-solid fa-pen-to-square mr-1"></i>Mode édition · {editPerms.length} permissions</span>
                          : `${activePerms.length} / ${ALL_PERMISSIONS.length} permissions accordées`}
                      </p>
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {editPerms !== null ? (
                        <>
                          <button onClick={cancelEdit} className="px-3 py-1.5 text-xs border border-dark-500 text-dark-400 hover:text-white rounded-lg transition-colors">Annuler</button>
                          <button onClick={savePerms} disabled={savingPerms}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold rounded-lg transition-colors disabled:opacity-50">
                            {savingPerms ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-check"></i>}Sauvegarder
                          </button>
                        </>
                      ) : (
                        <>
                          {selectedRole.name !== 'Administrateur' && (
                            <button onClick={startEdit}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-dark-700 hover:bg-dark-600 border border-dark-500 text-white rounded-lg transition-colors">
                              <i className="fa-solid fa-pen-to-square text-brand-500"></i>Modifier permissions
                            </button>
                          )}
                          {!SYSTEM_ROLES.includes(selectedRole.name) && (
                            <button onClick={() => handleDeleteRole(selectedRole._id)} className="p-1.5 text-dark-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">
                              <i className="fa-solid fa-trash text-sm"></i>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
                  {editPerms !== null && (
                    <div className="flex items-center gap-2 pb-3 border-b border-dark-600">
                      <button onClick={() => setEditPerms(ALL_PERMISSIONS.map(p => p.key))}
                        className="text-[10px] text-brand-500 border border-brand-500/30 bg-brand-500/5 px-2.5 py-1 rounded-lg transition-colors hover:bg-brand-500/15">
                        <i className="fa-solid fa-check-double mr-1"></i>Tout accorder
                      </button>
                      <button onClick={() => setEditPerms([])}
                        className="text-[10px] text-dark-400 border border-dark-500 px-2.5 py-1 rounded-lg hover:text-white transition-colors">
                        <i className="fa-solid fa-xmark mr-1"></i>Tout retirer
                      </button>
                      <span className="text-[10px] text-dark-500 ml-auto">{editPerms.length} / {ALL_PERMISSIONS.length}</span>
                    </div>
                  )}
                  {PERMISSION_GROUPS.map(group => {
                    const groupPerms = ALL_PERMISSIONS.filter(p => p.group === group);
                    const grantedCount = groupPerms.filter(p => activePerms.includes(p.key)).length;
                    const allOn = editPerms !== null && groupPerms.every(p => editPerms.includes(p.key));
                    const someOn = editPerms !== null && groupPerms.some(p => editPerms.includes(p.key));
                    return (
                      <div key={group} className="bg-dark-700/40 border border-dark-600/50 rounded-xl overflow-hidden">
                        <div className={`flex items-center justify-between px-4 py-2.5 ${editPerms !== null ? 'cursor-pointer hover:bg-dark-700/60' : ''}`}
                          onClick={() => editPerms !== null && toggleGroup(group)}>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white">{group}</span>
                            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full ${grantedCount === groupPerms.length ? 'bg-brand-500/20 text-brand-400' : grantedCount > 0 ? 'bg-yellow-500/20 text-yellow-400' : 'bg-dark-600 text-dark-500'}`}>
                              {grantedCount}/{groupPerms.length}
                            </span>
                          </div>
                          {editPerms !== null && (
                            <div className={`w-4 h-4 rounded border-2 flex items-center justify-center ${allOn ? 'bg-brand-500 border-brand-500' : someOn ? 'bg-brand-500/30 border-brand-500/60' : 'border-dark-500'}`}>
                              {allOn && <i className="fa-solid fa-check text-dark-900 text-[7px]"></i>}
                              {someOn && !allOn && <div className="w-2 h-0.5 bg-brand-400 rounded"></div>}
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1 px-3 pb-3">
                          {groupPerms.map(p => {
                            const has = activePerms.includes(p.key);
                            return (
                              <button key={p.key} type="button"
                                onClick={() => editPerms !== null && togglePerm(p.key)}
                                disabled={editPerms === null}
                                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-[11px] text-left transition-all
                                  ${has ? 'bg-brand-500/10 border-brand-500/25 text-white' : 'bg-dark-700/60 border-dark-600/60 text-dark-500'}
                                  ${editPerms !== null ? 'cursor-pointer hover:border-brand-500/40' : 'cursor-default'}`}>
                                <i className={`fa-solid ${p.icon} text-[10px] flex-shrink-0 ${has ? 'text-brand-500' : 'text-dark-600'}`}></i>
                                <span className="flex-1 leading-tight">{p.label}</span>
                                {editPerms !== null
                                  ? <div className={`w-3.5 h-3.5 rounded border flex-shrink-0 flex items-center justify-center ${has ? 'bg-brand-500 border-brand-500' : 'border-dark-500'}`}>{has && <i className="fa-solid fa-check text-dark-900 text-[7px]"></i>}</div>
                                  : has ? <i className="fa-solid fa-check text-brand-500 text-[9px] flex-shrink-0"></i> : <i className="fa-solid fa-xmark text-dark-600 text-[9px] flex-shrink-0"></i>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== MODAL AJOUTER MEMBRE ===== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setShowAddModal(false)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-dark-600 flex-shrink-0">
              <h2 className="font-syne font-bold text-white text-xl">Ajouter un Membre</h2>
              <button onClick={() => setShowAddModal(false)} className="text-dark-400 hover:text-white"><i className="fa-solid fa-xmark text-lg"></i></button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Infos personnelles */}
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Prénom *</label>
                  <input type="text" value={memberForm.firstName} onChange={e => setMemberForm({ ...memberForm, firstName: e.target.value })} placeholder="Prénom"
                    className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" /></div>
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Nom *</label>
                  <input type="text" value={memberForm.lastName} onChange={e => setMemberForm({ ...memberForm, lastName: e.target.value })} placeholder="Nom"
                    className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Email connexion *</label>
                  <input type="email" value={memberForm.email} onChange={e => setMemberForm({ ...memberForm, email: e.target.value })} placeholder="email@company.tn"
                    className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" /></div>
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Mot de passe *</label>
                  <input type="password" value={memberForm.password} onChange={e => setMemberForm({ ...memberForm, password: e.target.value })} placeholder="••••••••"
                    className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" /></div>
              </div>

              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">
                  <i className="fa-solid fa-envelope mr-1.5 text-brand-500"></i>Email notifications (Gmail réel)
                </label>
                <input type="email" value={memberForm.contactEmail} onChange={e => setMemberForm({ ...memberForm, contactEmail: e.target.value })} placeholder="membre@gmail.com"
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
                <p className="text-[10px] text-dark-500 mt-1">Utilisé pour envoyer les notifications par email (tâches assignées, déclarations)</p>
              </div>

              {/* ---- RÔLE ---- */}
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-3 block">
                  <i className="fa-solid fa-shield-halved mr-1.5 text-brand-500"></i>Rôle & Permissions
                </label>

                {/* 3 fixed roles + "Nouveau rôle" tile */}
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {FIXED_ROLES.map(name => {
                    const roleObj = getRoleObj(name);
                    const color = ROLE_COLORS[name] || '#6EE7B7';
                    const isSelected = roleMode === 'existing' && memberForm.role === name;
                    return (
                      <button key={name} type="button"
                        onClick={() => {
                          setRoleMode('existing');
                          const rolePermissions = roleObj?.permissions || LOCAL_ROLE_PERMISSIONS[name] || [];
                          setMemberForm(prev => ({
                            ...prev,
                            role: name,
                            permissions: rolePermissions
                          }));
                        }}
                        className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all text-center`}
                        style={isSelected
                          ? { background: color + '18', borderColor: color + '70' }
                          : { background: 'rgb(22,27,34)', borderColor: 'rgb(48,54,61)' }}>
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold text-dark-900"
                          style={{ background: color }}>
                          {name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-white leading-tight">{name}</p>
                          <p className="text-[9px] text-dark-500 mt-0.5">{roleObj ? `${roleObj.permissions.length} permissions` : '...'}</p>
                        </div>
                        {isSelected && <i className="fa-solid fa-circle-check text-[10px]" style={{ color }}></i>}
                      </button>
                    );
                  })}

                  {/* "Nouveau rôle" tile */}
                  <button type="button"
                    onClick={() => { setRoleMode('new'); setMemberForm({ ...memberForm, role: '' }); }}
                    className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all text-center ${roleMode === 'new' ? 'bg-brand-500/15 border-brand-500/60' : 'bg-dark-700/50 border-dark-600 hover:border-dark-500 border-dashed'}`}>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${roleMode === 'new' ? 'bg-brand-600' : 'bg-dark-600 border-2 border-dashed border-dark-500'}`}>
                      <i className={`fa-solid fa-plus text-sm ${roleMode === 'new' ? 'text-dark-900' : 'text-dark-400'}`}></i>
                    </div>
                    <div>
                      <p className={`text-xs font-semibold leading-tight ${roleMode === 'new' ? 'text-brand-400' : 'text-dark-400'}`}>Nouveau rôle</p>
                      <p className="text-[9px] text-dark-500 mt-0.5">Personnalisé</p>
                    </div>
                    {roleMode === 'new' && <i className="fa-solid fa-circle-check text-brand-500 text-[10px]"></i>}
                  </button>
                </div>

                {/* Preview permissions of selected fixed role */}
                {roleMode === 'existing' && (() => {
                  const roleObj = getRoleObj(memberForm.role);
                  const previewPerms = roleObj?.permissions || LOCAL_ROLE_PERMISSIONS[memberForm.role] || [];
                  if (previewPerms.length === 0) return null;
                  return (
                    <div className="px-3 py-2.5 bg-dark-700/40 border border-dark-600 rounded-xl">
                      <p className="text-[10px] text-dark-400 mb-1.5 font-semibold uppercase tracking-wider">Permissions accordées avec ce rôle :</p>
                      <div className="flex flex-wrap gap-1">
                        {previewPerms.map(key => {
                          const perm = ALL_PERMISSIONS.find(p => p.key === key);
                          return perm ? (
                            <span key={key} className="text-[9px] bg-brand-500/10 text-brand-400 border border-brand-500/20 px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
                              <i className={`fa-solid ${perm.icon} text-[7px]`}></i>{perm.label}
                            </span>
                          ) : null;
                        })}
                      </div>
                    </div>
                  );
                })()}


                {/* Inline new role form */}
                {roleMode === 'new' && (
                  <div className="bg-dark-700/40 border border-brand-500/20 rounded-xl p-4 space-y-4">
                    <p className="text-xs font-bold text-brand-400 flex items-center gap-1.5">
                      <i className="fa-solid fa-wand-magic-sparkles"></i>Définir le nouveau rôle
                    </p>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Nom du rôle *</label>
                        <input type="text" value={inlineRole.name} onChange={e => setInlineRole({ ...inlineRole, name: e.target.value })}
                          placeholder="Ex: Tech Lead, Scrum Master..."
                          className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-brand-600" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Couleur</label>
                        <div className="flex items-center gap-2">
                          <input type="color" value={inlineRole.color} onChange={e => setInlineRole({ ...inlineRole, color: e.target.value })}
                            className="w-9 h-9 rounded-lg border border-dark-600 bg-dark-700 cursor-pointer p-0.5" />
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-bold text-dark-900"
                            style={{ background: inlineRole.color }}>
                            {inlineRole.name ? inlineRole.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) : 'NR'}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Description</label>
                      <input type="text" value={inlineRole.description} onChange={e => setInlineRole({ ...inlineRole, description: e.target.value })}
                        placeholder="Responsabilités de ce rôle..."
                        className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-brand-600" />
                    </div>
                    {/* Permissions selector */}
                    <PermissionSelector value={inlineRole.permissions} onChange={p => setInlineRole({ ...inlineRole, permissions: p })} />
                  </div>
                )}
              </div>

              {/* Extra fields */}
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Disponibilité</label>
                  <input type="date" value={memberForm.availability} onChange={e => setMemberForm({ ...memberForm, availability: e.target.value })}
                    min={new Date().toISOString().split('T')[0]} max="2099-12-31"
                    className="w-full bg-dark-700 border border-dark-600 text-[#8B949E] rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" /></div>
                <div><label className="text-xs font-semibold text-brand-400 uppercase tracking-wider mb-1.5 block">Compétences *</label>
                  <input type="text" value={memberForm.skills} onChange={e => setMemberForm({ ...memberForm, skills: e.target.value })} placeholder="React, Node.js... (virgule) - Obligatoire"
                    className="w-full bg-dark-700 border border-brand-500/30 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" /></div>
              </div>

              {/* Permissions individuelles */}
              <div className="bg-dark-700/30 border border-dark-600 rounded-xl p-4">
                <p className="text-xs font-bold text-brand-400 flex items-center gap-1.5 mb-3">
                  <i className="fa-solid fa-shield-halved"></i>Permissions individuelles
                </p>
                <p className="text-[10px] text-dark-500 mb-3">
                  Sélectionnez les permissions spécifiques pour ce membre. Ces permissions remplaceront celles du rôle par défaut.
                </p>
                <PermissionSelector value={memberForm.permissions} onChange={p => setMemberForm({ ...memberForm, permissions: p })} />
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-col gap-3 px-6 py-4 border-t border-dark-600 flex-shrink-0">
              {memberError && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                  <i className="fa-solid fa-circle-exclamation flex-shrink-0"></i>
                  <span>{memberError}</span>
                </div>
              )}
              <div className="flex gap-3">
              <button onClick={() => setShowAddModal(false)} className="flex-1 py-2.5 rounded-lg border border-dark-500 text-sm text-dark-400 hover:text-white transition-colors">Annuler</button>
              <button onClick={handleCreateMember} disabled={savingMember || !memberForm.firstName || !memberForm.lastName || !memberForm.email || !memberForm.password || !memberForm.skills || memberForm.skills.trim() === '' || (roleMode === 'new' && !inlineRole.name.trim())}
                className="flex-1 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {savingMember ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-user-plus"></i>}
                {roleMode === 'new' ? `Créer le rôle "${inlineRole.name || '...'}" et ajouter` : 'Ajouter le Membre'}
              </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL NOUVEAU RÔLE STANDALONE ===== */}
      {showNewRoleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setShowNewRoleModal(false)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-dark-600 flex-shrink-0">
              <h2 className="font-syne font-bold text-white text-xl">Créer un Nouveau Rôle</h2>
              <button onClick={() => setShowNewRoleModal(false)} className="text-dark-400 hover:text-white"><i className="fa-solid fa-xmark text-lg"></i></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Nom du rôle *</label>
                  <input type="text" value={newRoleForm.name} onChange={e => setNewRoleForm({ ...newRoleForm, name: e.target.value })}
                    placeholder="Ex: Scrum Master, Tech Lead, QA Engineer..."
                    className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Couleur</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={newRoleForm.color} onChange={e => setNewRoleForm({ ...newRoleForm, color: e.target.value })}
                      className="w-10 h-10 rounded-lg border border-dark-600 bg-dark-700 cursor-pointer p-0.5" />
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center text-[11px] font-bold text-dark-900"
                      style={{ background: newRoleForm.color }}>
                      {newRoleForm.name ? newRoleForm.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) : 'NR'}
                    </div>
                  </div>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Description</label>
                <input type="text" value={newRoleForm.description} onChange={e => setNewRoleForm({ ...newRoleForm, description: e.target.value })}
                  placeholder="Décrivez les responsabilités..."
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" />
              </div>
              <PermissionSelector value={newRoleForm.permissions} onChange={p => setNewRoleForm({ ...newRoleForm, permissions: p })} />
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-dark-600 flex-shrink-0">
              <button onClick={() => setShowNewRoleModal(false)} className="flex-1 py-2.5 rounded-lg border border-dark-500 text-sm text-dark-400 hover:text-white transition-colors">Annuler</button>
              <button onClick={handleCreateNewRole} disabled={!newRoleForm.name.trim() || savingNewRole}
                className="flex-1 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {savingNewRole ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-plus"></i>}
                Créer le Rôle · {newRoleForm.permissions.length} permissions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
