import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';
import { getTasksKanban, createTask, updateTask, updateTaskStatus, updateTaskProgress, deleteTask, uploadTaskAttachment, deleteTaskAttachment, createTaskDeclaration, reviewTaskDeclaration, getAIReassignmentSuggestions, getTaskComments, createTaskComment, deleteTaskComment } from '../services/api';
import { getMembers, getProjects } from '../services/api';

const Badge = ({ type, children }) => {
  const c = { green: 'bg-brand-500/10 text-brand-500 border-brand-500/20', yellow: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20', red: 'bg-red-500/10 text-red-400 border-red-500/20', blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20', gray: 'bg-dark-400/30 text-[#8B949E] border-dark-500' };
  return <span className={`text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full border ${c[type] || c.green}`}>{children}</span>;
};

const columns = [
  { key: 'todo',       label: 'À Faire',  dot: 'bg-dark-400',   countBg: 'bg-dark-500 text-dark-400' },
  { key: 'inprogress', label: 'En Cours', dot: 'bg-blue-400',   countBg: 'bg-blue-500/20 text-blue-400' },
  { key: 'done',       label: 'Terminé',  dot: 'bg-brand-500',  countBg: 'bg-brand-500/20 text-brand-500' },
  { key: 'blocked',    label: 'Bloqué',   dot: 'bg-red-400',    countBg: 'bg-red-500/20 text-red-400' },
];

// One-way task flow
const VALID_TRANSITIONS = {
  todo:       ['inprogress', 'blocked'],
  inprogress: ['done', 'blocked'],
  blocked:    ['inprogress'],
  done:       []
};

export default function Tasks() {
  const { user } = useAuth();
  const { searchQuery } = useSearch();
  const role = user?.role;
  const isAdmin = role === 'Administrateur';
  const isDirection = role === 'Direction';
  const canManage = isAdmin || role === 'Chef projet' || isDirection;
  const [kanban, setKanban] = useState({ todo: [], inprogress: [], blocked: [], done: [] });
  const [filteredKanban, setFilteredKanban] = useState({ todo: [], inprogress: [], blocked: [], done: [] });
  const [showModal, setShowModal] = useState(false);
  // Modal IA Suggestions
  const [aiSuggestModal, setAiSuggestModal] = useState(null); // { task, suggestions, loading, domain, matchedCount, overload }
  // Modal mise à jour tâche (membre)
  const [updateModal, setUpdateModal] = useState(null); // { task }
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateBlockReason, setUpdateBlockReason] = useState('');
  const [updateSaving, setUpdateSaving] = useState(false);
  // Pièces jointes
  const [uploading, setUploading] = useState(false);
  const [uploadTargetTask, setUploadTargetTask] = useState(null);
  const fileInputRef = useRef(null);
  // Modal déclaration
  const [declarationModal, setDeclarationModal] = useState(null); // { task }
  const [declarationReason, setDeclarationReason] = useState('');
  const [declarationSubmitting, setDeclarationSubmitting] = useState(false);
  // Modal revue de déclaration (pour admin/chef)
  const [reviewModal, setReviewModal] = useState(null); // { task }
  const [reviewStatus, setReviewStatus] = useState(''); // 'accepted' ou 'rejected'
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', status: 'todo', priority: 'Moyenne', category: 'Dev', duration: '', assignee: '' });
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  // Comments
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [mentionDropdown, setMentionDropdown] = useState([]);
  const [mentionedUsers, setMentionedUsers] = useState([]);

  const toInitials = (assignee) => {
    if (!assignee) return '??';
    if (typeof assignee === 'string') return assignee.slice(0, 2).toUpperCase();
    return assignee.initials || `${assignee.firstName?.[0] || ''}${assignee.lastName?.[0] || ''}`.toUpperCase() || '??';
  };

  const normalizeTask = (t) => {
    const category = t.category || t.cat || 'Dev';
    const priority = t.priority || t.prio || 'Moyenne';
    const status = t.status || 'todo';
    const deadline = t.deadline ? new Date(t.deadline) : null;
    const date = deadline ? deadline.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '--';
    const catColorMap = { Backlog: 'gray', Feature: 'gray', Bug: 'red', Test: 'blue', Dev: 'blue', Backend: 'green', Database: 'yellow', DevOps: 'purple', Documentation: 'gray' };
    const prioColorMap = { Haute: 'red', Moyenne: 'yellow', Basse: 'gray' };
    const deps = Array.isArray(t.dependencies) ? t.dependencies.length : (t.deps || 0);
    const progress = t.progress ?? (status === 'done' ? 100 : 0);

    // IA: détecter risque si deadline proche et progress insuffisant
    let aiRisk = null;
    if (deadline && status !== 'done' && status !== 'blocked') {
      const now = new Date();
      const daysLeft = Math.ceil((deadline - now) / 86400000);
      const duration = t.duration || 5;
      const expectedProgress = Math.min(100, Math.max(0, Math.round((1 - daysLeft / duration) * 100)));
      const gap = expectedProgress - progress;
      if (daysLeft <= 0) {
        aiRisk = { level: 'critical', msg: `Deadline dépassée! ${Math.abs(daysLeft)}j de retard`, daysLeft, gap };
      } else if (daysLeft <= 2 && progress < 80) {
        aiRisk = { level: 'critical', msg: `${daysLeft}j restant — ${progress}% complété seulement`, daysLeft, gap };
      } else if (gap >= 30) {
        aiRisk = { level: 'warning', msg: `Retard de ${gap}% — ${daysLeft}j restants`, daysLeft, gap };
      }
    }

    const rawAttachments = Array.isArray(t.attachments) ? t.attachments : [];
    return {
      id: t._id || t.id,
      title: t.title,
      desc: t.description || t.desc || '',
      cat: category,
      catColor: catColorMap[category] || 'gray',
      prio: priority,
      prioColor: prioColorMap[priority] || 'gray',
      progress,
      date,
      deadline,
      duration: t.duration || 5,
      assignee: toInitials(t.assignee),
      assigneeId: t.assignee?._id || (typeof t.assignee === 'string' ? t.assignee : null),
      gradient: 'from-brand-600 to-blue-500',
      blockedBy: t.blockedBy || '',
      attachments: rawAttachments.length,
      attachmentsList: rawAttachments,
      deps,
      completed: status === 'done',
      status,
      aiRisk,
      project: t.project,
      declaration: t.declaration || '',
      declarationStatus: t.declarationStatus || 'none',
      reviewComment: t.reviewComment || ''
    };
  };

  // CHARGEMENT INITIAL (MONGODB)
  useEffect(() => {
    const loadData = async () => {
      try {
        console.log('=== DÉBOGAGE CHARGEMENT TASKS ===');
        const { data: tasksData } = await getTasksKanban();
        console.log('Tasks API Response:', tasksData);
        
        if (tasksData.success) {
          console.log('Raw tasks data:', tasksData.data);
          
          const mappedKanban = {
            todo: (tasksData.data.todo || []).map(normalizeTask),
            inprogress: (tasksData.data.inprogress || []).map(normalizeTask),
            blocked: (tasksData.data.blocked || []).map(normalizeTask),
            done: (tasksData.data.done || []).map(normalizeTask)
          };
          
          console.log('Mapped kanban:', mappedKanban);
          setKanban(mappedKanban);
          setFilteredKanban(mappedKanban);
        } else {
          console.error('Tasks API failed:', tasksData);
        }
        
        const { data: membersData } = await getMembers();
        console.log('Members API Response:', membersData);
        if (membersData.success) setMembers(membersData.data);

        const { data: projectsData } = await getProjects();
        console.log('Projects API Response:', projectsData);
        if (projectsData.success) {
          setProjects(projectsData.data);
        }
      } catch (err) {
        console.error("Erreur de chargement base de données:", err);
        console.error("Erreur détaillée:", err.response?.data || err.message);
      }
    };
    loadData();
  }, []);

  // Filtrer les tâches selon le projet et l'utilisateur sélectionnés
  useEffect(() => {
    let filtered = { ...kanban };
    
    // Filtrer par projet
    if (selectedProjectId) {
      filtered = {
        todo: filtered.todo.filter(task => {
          const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
          return projectId === selectedProjectId;
        }),
        inprogress: filtered.inprogress.filter(task => {
          const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
          return projectId === selectedProjectId;
        }),
        blocked: filtered.blocked.filter(task => {
          const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
          return projectId === selectedProjectId;
        }),
        done: filtered.done.filter(task => {
          const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
          return projectId === selectedProjectId;
        })
      };
    }
    
    // Filtrer par utilisateur
    if (selectedUserId) {
      const selectedMember = members.find(m => m._id === selectedUserId);
      if (selectedMember) {
        const memberInitials = `${selectedMember.firstName?.[0] || ''}${selectedMember.lastName?.[0] || ''}`.toUpperCase();
        filtered = {
          todo: filtered.todo.filter(task => task.assignee === memberInitials),
          inprogress: filtered.inprogress.filter(task => task.assignee === memberInitials),
          blocked: filtered.blocked.filter(task => task.assignee === memberInitials),
          done: filtered.done.filter(task => task.assignee === memberInitials)
        };
      }
    }

    // Filtrer par recherche
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const filterBySearch = (task) =>
        task.title?.toLowerCase().includes(query) ||
        task.desc?.toLowerCase().includes(query) ||
        task.cat?.toLowerCase().includes(query);
      filtered = {
        todo: filtered.todo.filter(filterBySearch),
        inprogress: filtered.inprogress.filter(filterBySearch),
        blocked: filtered.blocked.filter(filterBySearch),
        done: filtered.done.filter(filterBySearch)
      };
    }

    setFilteredKanban(filtered);
  }, [kanban, selectedProjectId, selectedUserId, members, searchQuery]);

  const handleProgressUpdate = async (taskId, newProgress) => {
    // Update local immediately
    setKanban(prev => {
      const updated = { ...prev };
      for (const col in updated) {
        updated[col] = updated[col].map(t => t.id === taskId ? { ...t, progress: newProgress } : t);
      }
      return updated;
    });
    // Save to DB
    try {
      await updateTaskProgress(taskId, newProgress);
      // If progress = 100, move to done
      if (newProgress === 100) {
        await updateTaskStatus(taskId, 'done');
        const { data } = await getTasksKanban();
        if (data.success) setKanban({
          todo: (data.data.todo || []).map(normalizeTask),
          inprogress: (data.data.inprogress || []).map(normalizeTask),
          blocked: (data.data.blocked || []).map(normalizeTask),
          done: (data.data.done || []).map(normalizeTask)
        });
      }
    } catch (err) { console.error(err); }
  };

  const handleMarkBlocked = async (taskId, reason) => {
    try {
      await updateTaskStatus(taskId, 'blocked', reason);
      await refreshKanban();
    } catch (err) { console.error(err); }
  };

  const refreshKanban = async () => {
    const { data } = await getTasksKanban();
    if (data.success) setKanban({
      todo: (data.data.todo || []).map(normalizeTask),
      inprogress: (data.data.inprogress || []).map(normalizeTask),
      blocked: (data.data.blocked || []).map(normalizeTask),
      done: (data.data.done || []).map(normalizeTask)
    });
  };

  const loadComments = async (taskId) => {
    setCommentsLoading(true);
    try {
      const { data } = await getTaskComments(taskId);
      if (data.success) setComments(data.data);
    } catch { setComments([]); }
    finally { setCommentsLoading(false); }
  };

  const handleCommentInput = (e) => {
    const val = e.target.value;
    setCommentText(val);
    const cursor = e.target.selectionStart;
    const textBefore = val.slice(0, cursor);
    const atMatch = textBefore.match(/@(\w*)$/);
    if (atMatch) {
      const query = atMatch[1].toLowerCase();
      setMentionDropdown(members.filter(m =>
        `${m.firstName} ${m.lastName}`.toLowerCase().includes(query) ||
        m.firstName?.toLowerCase().startsWith(query)
      ).slice(0, 5));
    } else {
      setMentionDropdown([]);
    }
  };

  const insertMention = (member) => {
    const name = `${member.firstName} ${member.lastName}`;
    setCommentText(prev => prev.replace(/@\w*$/, `@${name} `));
    setMentionedUsers(prev => prev.includes(member._id) ? prev : [...prev, member._id]);
    setMentionDropdown([]);
  };

  const handleSubmitComment = async () => {
    if (!commentText.trim() || !updateModal || commentSubmitting) return;
    setCommentSubmitting(true);
    try {
      const { data } = await createTaskComment(updateModal.id, commentText.trim(), mentionedUsers);
      if (data.success) {
        setComments(prev => [...prev, data.data]);
        setCommentText('');
        setMentionedUsers([]);
      }
    } catch (err) { console.error('Comment error:', err); }
    finally { setCommentSubmitting(false); }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await deleteTaskComment(updateModal.id, commentId);
      setComments(prev => prev.filter(c => c._id !== commentId));
    } catch (err) { console.error('Delete comment error:', err); }
  };

  const openUpdateModal = (task) => {
    setUpdateModal({ ...task, attachmentsList: task.attachmentsList || [] });
    setUpdateProgress(task.progress || 0);
    setUpdateBlockReason('');
    setComments([]);
    setCommentText('');
    setMentionedUsers([]);
    setMentionDropdown([]);
    loadComments(task.id);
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
        if (updateModal.status !== 'inprogress') {
          await updateTaskStatus(updateModal.id, 'inprogress');
        }
      } else if (action === 'blocked') {
        if (!updateBlockReason.trim()) return;
        await updateTaskStatus(updateModal.id, 'blocked', updateBlockReason);
      }
      await refreshKanban();
      setUpdateModal(null);
    } catch (err) {
      console.error(err);
    } finally {
      setUpdateSaving(false);
    }
  };

  const handleDeleteTask = async (id) => {
    try {
      await deleteTask(id);
      refreshKanban();
    } catch (err) {
      alert(err.response?.data?.message || 'Erreur suppression');
    }
  };

  const handleOpenDeclarationModal = (task) => {
    setDeclarationModal(task);
    setDeclarationReason('');
  };

  const handleSubmitDeclaration = async () => {
    if (!declarationReason.trim()) {
      alert('Veuillez entrer une raison pour la déclaration');
      return;
    }
    setDeclarationSubmitting(true);
    try {
      await createTaskDeclaration(declarationModal.id, declarationReason);
      alert('Déclaration envoyée avec succès');
      setDeclarationModal(null);
      setDeclarationReason('');
      await refreshKanban();
    } catch (err) {
      alert(err.response?.data?.message || 'Erreur lors de l\'envoi de la déclaration');
    } finally {
      setDeclarationSubmitting(false);
    }
  };

  const handleOpenReviewModal = (task) => {
    setReviewModal(task);
    setReviewStatus('');
    setReviewComment('');
  };

  const handleSubmitReview = async () => {
    if (!reviewStatus) {
      alert('Veuillez choisir accepter ou refuser');
      return;
    }
    setReviewSubmitting(true);
    try {
      await reviewTaskDeclaration(reviewModal.id, reviewStatus, reviewComment);
      alert(`Déclaration ${reviewStatus === 'accepted' ? 'acceptée' : 'refusée'} avec succès`);
      setReviewModal(null);
      setReviewStatus('');
      setReviewComment('');
      await refreshKanban();
    } catch (err) {
      alert(err.response?.data?.message || 'Erreur lors de la revue de la déclaration');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    const targetId = updateModal?.id || uploadTargetTask?.id;
    if (!file || !targetId) return;
    setUploading(true);
    try {
      const { data } = await uploadTaskAttachment(targetId, file);
      if (data.success) {
        if (updateModal) {
          setUpdateModal(prev => ({ ...prev, attachmentsList: data.data.attachments || [] }));
        }
        await refreshKanban();
      }
    } catch (err) {
      console.error('Upload error:', err);
      alert('Erreur upload: ' + (err.response?.data?.message || err.message));
    } finally {
      setUploading(false);
      setUploadTargetTask(null);
      e.target.value = '';
    }
  };

  const handleDeleteAttachment = async (filename) => {
    if (!updateModal) return;
    try {
      await deleteTaskAttachment(updateModal.id, filename);
      setUpdateModal(prev => ({ ...prev, attachmentsList: (prev.attachmentsList || []).filter(a => a.filename !== filename) }));
      await refreshKanban();
    } catch (err) {
      console.error('Delete attachment error:', err);
    }
  };

  const handleCreate = async () => {
    if (!form.title.trim()) return alert('Le titre est requis');
    if (!selectedProjectId) return alert('Veuillez sélectionner un projet');

    // Vérifier que la durée estimée ne dépasse pas les jours restants du projet
    const selectedProject = projects.find(p => p._id === selectedProjectId);
    if (selectedProject?.deadline && form.duration) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const deadline = new Date(selectedProject.deadline);
      const daysLeft = Math.ceil((deadline - today) / 86400000);
      const duration = Number(form.duration);
      if (duration > daysLeft) {
        return alert(`La durée estimée (${duration} jours) dépasse les jours restants du projet (${daysLeft} jours). Réduisez la durée.`);
      }
    }

    try {
      await createTask({
        title: form.title.trim(),
        description: form.description,
        status: form.status,
        duration: Number(form.duration) || 1,
        priority: form.priority,
        category: form.category,
        project: selectedProjectId,
        ...(form.assignee ? { assignee: form.assignee } : {})
      });
      // Rafraîchir tout le tableau Kanban depuis Mongo
      const { data: tasksData } = await getTasksKanban();
      if (tasksData.success) {
        setKanban({
          todo: (tasksData.data.todo || []).map(normalizeTask),
          inprogress: (tasksData.data.inprogress || []).map(normalizeTask),
          blocked: (tasksData.data.blocked || []).map(normalizeTask),
          done: (tasksData.data.done || []).map(normalizeTask)
        });
      }
      
      setShowModal(false);
      setForm({ title: '', description: '', status: 'todo', priority: 'Moyenne', category: 'Dev', duration: '' });
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.message || err.message || 'Erreur inconnue';
      alert('Erreur: ' + msg);
    }
  };


  // Ouvre le modal IA et charge les suggestions depuis la DB
  const handleGetSuggestions = async (task) => {
    setAiSuggestModal({ task, suggestions: [], loading: true, domain: null, referenceRole: null, referenceSkills: [], matchedCount: 0, overload: false });
    try {
      const response = await getAIReassignmentSuggestions({ task_id: task.id });
      setAiSuggestModal(prev => ({
        ...prev,
        suggestions: response.data.ranked_suggestions || [],
        loading: false,
        domain: response.data.reference_domain,
        referenceRole: response.data.reference_role,
        referenceSkills: response.data.reference_skills || [],
        matchedCount: response.data.matched_count || 0,
        overload: response.data.overload_detected || false
      }));
    } catch {
      setAiSuggestModal(prev => ({ ...prev, suggestions: [], loading: false }));
    }
  };

  // Réaffecte la tâche depuis le modal IA puis rafraîchit
  const handleReassignFromModal = async (taskId, memberId, memberName) => {
    // Confirmation avant réaffectation
    const confirmMsg = `Réaffecter cette tâche à ${memberName} ?\n\nL'ancien membre sera notifié que la tâche lui a été retirée, et le nouveau membre sera notifié de son assignation.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await updateTask(taskId, { assignee: memberId });
      await refreshKanban();
      setAiSuggestModal(null);
      alert(`✅ Tâche réaffectée avec succès à ${memberName} !\n\nLes notifications ont été envoyées aux deux membres.`);
    } catch (err) {
      console.error('Erreur réaffectation:', err);
      alert('❌ Erreur lors de la réaffectation. Veuillez réessayer.');
    }
  };

  const openModal = () => {
    setForm({ title: '', description: '', status: 'todo', priority: 'Moyenne', category: 'Dev', duration: '', assignee: '' });
    setShowModal(true);
  };

  return (
    <div>
      {/* Input fichier global — utilisé par le bouton "+" sur les cartes (membres) */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.zip,.txt,.ppt,.pptx"
        onChange={handleFileUpload}
      />

      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="font-syne font-bold text-2xl text-white">Tableau Kanban</h1>
            <p className="text-sm text-dark-400 mt-1">{Object.values(filteredKanban).flat().length} tâches · Glissez-déposez pour changer le statut</p>
          </div>
          {canManage && (
            <button onClick={openModal} className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
              <i className="fa-solid fa-plus text-xs"></i>Nouvelle Tâche
            </button>
          )}
        </div>
        
        {/* Filtres pour Admin et Chef de projet */}
        {canManage && (
          <div className="flex gap-3 p-3 bg-dark-800 border border-dark-600 rounded-lg">
            <div className="flex-1">
              <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1 block">Filtrer par projet</label>
              <select 
                value={selectedProjectId} 
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full bg-dark-700 border border-dark-500 text-white rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-brand-600"
              >
                <option value="">Tous les projets</option>
                {projects.map(p => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1 block">Filtrer par membre</label>
              <select 
                value={selectedUserId} 
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full bg-dark-700 border border-dark-500 text-white rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-brand-600"
              >
                <option value="">Tous les membres</option>
                {members.map(m => (
                  <option key={m._id} value={m._id}>{m.firstName} {m.lastName}</option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button 
                onClick={() => {
                  setSelectedProjectId('');
                  setSelectedUserId('');
                }}
                className="px-4 py-2 bg-dark-700 hover:bg-dark-600 text-white rounded-lg text-sm transition-colors border border-dark-500"
              >
                <i className="fa-solid fa-refresh mr-2"></i>Réinitialiser
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-4 gap-4 min-h-0">
        {columns.map((col) => (
          <div key={col.key}
            className="bg-dark-800 border border-dark-600 rounded-xl p-4 min-h-[500px]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className={`w-2.5 h-2.5 rounded-full ${col.dot}`}></div>
                <span className="font-syne font-bold text-white text-sm">{col.label}</span>
                <span className={`${col.countBg} text-xs font-bold px-2 py-0.5 rounded-full`}>{filteredKanban[col.key].length}</span>
              </div>
              {canManage && <button onClick={openModal} className="text-dark-400 hover:text-brand-500 transition-colors"><i className="fa-solid fa-plus text-xs"></i></button>}
            </div>
            <div className="space-y-3">
              {filteredKanban[col.key].map((task) => (
                <div key={task.id}
                  draggable={false}
                  onClick={() => openUpdateModal(task)}
                  className="bg-dark-700 border border-dark-600 rounded-lg p-3.5 cursor-pointer hover:border-brand-500/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/40 transition-all">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex gap-2">
                      <Badge type={task.catColor}>{task.completed ? <><i className="fa-solid fa-check text-[9px] mr-1"></i>{task.cat}</> : task.cat}</Badge>
                      <Badge type={task.prioColor}>{task.prio}</Badge>
                      {task.declarationStatus === 'pending' && <Badge type="yellow">En attente</Badge>}
                      {task.declarationStatus === 'accepted' && <Badge type="green">Acceptée</Badge>}
                      {task.declarationStatus === 'rejected' && <Badge type="red">Refusée</Badge>}
                    </div>
                    <div className="flex gap-1">
                      {/* Bouton déclaration — membres uniquement, tâche À faire, pas encore déclarée */}
                      {col.key === 'todo' && task.declarationStatus === 'none' && !canManage && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDeclarationModal(task);
                          }}
                          className="text-dark-400 hover:text-yellow-400 transition-colors"
                          title="Je ne peux pas réaliser cette tâche — faire une déclaration"
                        >
                          <i className="fa-solid fa-file-signature text-xs"></i>
                        </button>
                      )}
                      {/* Bouton revue déclaration — pour admin/chef quand déclaration en attente */}
                      {task.declarationStatus === 'pending' && canManage && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenReviewModal(task);
                          }}
                          className="text-yellow-400 hover:text-yellow-300 transition-colors animate-pulse"
                          title="Répondre à la déclaration du membre"
                        >
                          <i className="fa-solid fa-gavel text-xs"></i>
                        </button>
                      )}
                      {canManage && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Supprimer la tâche "${task.title}" ?`)) {
                              handleDeleteTask(task.id);
                            }
                          }}
                          className="text-dark-400 hover:text-red-400 transition-colors"
                          title="Supprimer la tâche"
                        >
                          <i className="fa-solid fa-trash text-xs"></i>
                        </button>
                      )}
                    </div>
                  </div>
                  <h4 className={`text-sm font-semibold text-white mb-1 ${task.completed ? 'line-through opacity-70' : ''}`}>{task.title}</h4>
                  <p className="text-xs text-dark-400 mb-2">{task.desc}</p>

                  {/* Bouton IA pour Admin/Chef uniquement - pas Direction */}
                  {(isAdmin || role === 'Chef projet') && col.key !== 'done' && (
                    <div className="flex justify-end mb-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleGetSuggestions(task); }}
                        className="text-[10px] bg-brand-500/10 text-brand-500 px-2 py-1 rounded border border-brand-500/20 hover:bg-brand-500 hover:text-dark-900 transition-colors flex items-center gap-1"
                        title="Suggérer de l'aide basé sur la similarité des descriptions"
                      >
                        <i className="fa-solid fa-wand-magic-sparkles"></i> Suggérer aide IA
                      </button>
                    </div>
                  )}

                  {/* IA Risk Banner — visible pour tous */}
                  {task.aiRisk && col.key !== 'done' && col.key !== 'blocked' && (
                    <div className={`mb-2 p-2 rounded-lg border text-[10px] ${task.aiRisk.level === 'critical' ? 'bg-red-500/10 border-red-500/30' : 'bg-yellow-500/10 border-yellow-500/30'}`}>
                      <div className="flex items-center justify-between">
                        <span className={`font-semibold flex items-center gap-1 ${task.aiRisk.level === 'critical' ? 'text-red-400' : 'text-yellow-400'}`}>
                          <i className={`fa-solid ${task.aiRisk.level === 'critical' ? 'fa-circle-exclamation' : 'fa-triangle-exclamation'}`}></i>
                          IA: {task.aiRisk.msg}
                        </span>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleMarkBlocked(task.id, task.aiRisk.msg); }}
                          className="ml-2 flex-shrink-0 text-[9px] bg-red-500/20 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded hover:bg-red-500 hover:text-white transition-colors"
                        >
                          <i className="fa-solid fa-lock mr-1"></i>Bloquer
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Progress section - visible pour tous, slider caché pour admin */}
                  {task.progress !== undefined && (
                    <div className="mb-2">
                      <div className="flex justify-between text-[11px] text-dark-400 mb-1">
                        <span>Avancement</span>
                        <span className="text-white font-semibold">{task.progress}%</span>
                      </div>
                      <div className="h-[3px] bg-dark-600 rounded-full overflow-hidden mb-1">
                        <div className={`h-full rounded-full transition-all ${task.completed ? 'bg-brand-600' : col.key === 'inprogress' ? 'bg-blue-400' : 'bg-dark-400'}`} style={{ width: `${task.progress}%` }}></div>
                      </div>
                      {/* Slider progress pour inprogress - caché pour admin/chef */}
                      {col.key === 'inprogress' && !task.completed && !canManage && (
                        <input
                          type="range" min="0" max="100" step="5"
                          value={task.progress}
                          onChange={(e) => handleProgressUpdate(task.id, Number(e.target.value))}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full h-1 accent-blue-400 cursor-pointer mt-1"
                          title="Glisser pour mettre à jour l'avancement"
                        />
                      )}
                    </div>
                  )}
                  {/* Bandeau déclaration refusée — visible pour le membre assigné */}
                  {task.declarationStatus === 'rejected' && task.reviewComment && !canManage && (
                    <div className="p-2 rounded-lg bg-red-500/5 border border-red-500/20 mb-2">
                      <p className="text-[10px] text-red-400 font-semibold mb-0.5">
                        <i className="fa-solid fa-xmark-circle mr-1"></i>Déclaration refusée
                      </p>
                      <p className="text-[10px] text-dark-300 ml-3">{task.reviewComment}</p>
                    </div>
                  )}
                  {/* Bandeau déclaration acceptée — visible pour le membre assigné */}
                  {task.declarationStatus === 'accepted' && !canManage && (
                    <div className="p-2 rounded-lg bg-brand-500/5 border border-brand-500/20 mb-2">
                      <p className="text-[10px] text-brand-400 font-semibold">
                        <i className="fa-solid fa-check-circle mr-1"></i>Déclaration acceptée — tâche retirée de votre charge
                      </p>
                    </div>
                  )}
                  {task.blockedBy && (
                    <div className="p-2 rounded-lg bg-red-500/5 border border-red-500/20 mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-[11px] text-red-400 font-medium">
                          <i className="fa-solid fa-lock mr-1"></i>Bloqué par:
                        </p>
                        {user?.role === 'Administrateur' && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleGetSuggestions(task); }}
                            className="text-[10px] bg-brand-500/10 text-brand-500 px-1.5 py-0.5 rounded border border-brand-500/20 hover:bg-brand-500 hover:text-dark-900 transition-colors flex items-center gap-1"
                          >
                            <i className="fa-solid fa-wand-magic-sparkles"></i>Suggérer aide IA
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-dark-300 ml-4">{task.blockedBy}</p>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[11px] text-dark-400">
                      {task.completed ? <span className="text-green-400"><i className="fa-solid fa-check-circle text-[10px]"></i> {task.date}</span> : <>
                        <i className="fa-solid fa-calendar text-[10px]"></i>{task.date}
                        {task.attachments > 0 && <><i className="fa-solid fa-paperclip text-[10px] ml-1"></i>{task.attachments}</>}
                        {task.deps > 0 && <><i className="fa-solid fa-link text-[10px] ml-1"></i>Dép: {task.deps}</>}
                        {task.urgent && <span className="text-red-400 text-[10px]"><i className="fa-solid fa-fire"></i> Urgent</span>}
                        {task.hasAI && <span className="text-brand-500"><i className="fa-solid fa-brain text-[10px]"></i>IA</span>}
                      </>}
                    </div>
                    <div className="flex items-center gap-1">
                      {/* Bouton "+" upload — membres uniquement */}
                      {!canManage && col.key !== 'done' && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setUploadTargetTask(task); setTimeout(() => fileInputRef.current?.click(), 30); }}
                          className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${uploading && uploadTargetTask?.id === task.id ? 'text-brand-500 animate-pulse' : 'text-dark-400 hover:text-brand-500 hover:bg-brand-500/10'}`}
                          title="Joindre un fichier"
                          disabled={uploading}
                        >
                          {uploading && uploadTargetTask?.id === task.id
                            ? <i className="fa-solid fa-spinner fa-spin text-[9px]"></i>
                            : <i className="fa-solid fa-plus text-[9px]"></i>}
                        </button>
                      )}
                      <div className="flex -space-x-1">
                        <div className={`w-6 h-6 rounded-full bg-gradient-to-br ${task.gradient} border border-dark-700 flex items-center justify-center text-[9px] font-bold text-white`}>{task.assignee}</div>
                        {task.assignee2 && <div className={`w-6 h-6 rounded-full bg-gradient-to-br ${task.gradient2} border border-dark-700 flex items-center justify-center text-[9px] font-bold text-white`}>{task.assignee2}</div>}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Modal Mise à Jour Tâche */}
      {updateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setUpdateModal(null)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-md">
            {/* Header */}
            <div className="flex items-start justify-between mb-5">
              <div>
                <h2 className="font-syne font-bold text-white text-lg">{updateModal.title}</h2>
                <p className="text-xs text-dark-400 mt-0.5">{updateModal.cat} · {updateModal.prio}</p>
              </div>
              <button onClick={() => setUpdateModal(null)} className="text-dark-400 hover:text-white ml-4 flex-shrink-0">
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            {/* Progress actuel - slider caché pour admin/chef */}
            <div className="bg-dark-700 border border-dark-600 rounded-xl p-4 mb-4">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-dark-400 font-semibold uppercase tracking-wider">Avancement actuel</span>
                <span className="text-white font-bold">{updateProgress}%</span>
              </div>
              <div className="h-2 bg-dark-600 rounded-full overflow-hidden mb-3">
                <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${updateProgress}%` }}></div>
              </div>
              {!canManage && (
                <>
                  <input
                    type="range" min="0" max="100" step="5"
                    value={updateProgress}
                    onChange={(e) => setUpdateProgress(Number(e.target.value))}
                    className="w-full accent-blue-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-dark-500 mt-1">
                    <span>0%</span><span>50%</span><span>100%</span>
                  </div>
                </>
              )}
            </div>

            {/* IA Warning si risque */}
            {updateModal.aiRisk && (
              <div className={`mb-4 p-3 rounded-lg border text-xs ${updateModal.aiRisk.level === 'critical' ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'}`}>
                <i className="fa-solid fa-brain mr-2"></i>
                <strong>IA:</strong> {updateModal.aiRisk.msg}
                <div className="text-[10px] mt-1 opacity-80">Recommandation: signalez la tâche comme bloquée pour obtenir de l'aide.</div>
              </div>
            )}

            {/* Raison blocage - caché pour admin/chef */}
            {!canManage && (
              <div className="mb-4">
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">
                  Raison si bloquée <span className="text-dark-500 normal-case font-normal">(optionnel)</span>
                </label>
                <input
                  type="text"
                  value={updateBlockReason}
                  onChange={(e) => setUpdateBlockReason(e.target.value)}
                  placeholder="Ex: En attente validation, manque de ressources..."
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600"
                />
              </div>
            )}

            {/* Pièces jointes */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">
                  <i className="fa-solid fa-paperclip mr-1"></i>Pièces jointes
                  {updateModal.attachmentsList?.length > 0 && <span className="ml-1 bg-dark-600 text-dark-300 text-[10px] px-1.5 py-0.5 rounded-full">{updateModal.attachmentsList.length}</span>}
                </span>
                {!canManage && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="flex items-center gap-1 text-[11px] bg-brand-500/10 text-brand-400 border border-brand-500/30 px-2 py-1 rounded-lg hover:bg-brand-500/20 transition-colors disabled:opacity-50"
                  >
                    {uploading ? <i className="fa-solid fa-spinner fa-spin text-[10px]"></i> : <i className="fa-solid fa-plus text-[10px]"></i>}
                    {uploading ? 'Envoi...' : 'Joindre'}
                  </button>
                )}
              </div>
              {updateModal.attachmentsList?.length > 0 ? (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {updateModal.attachmentsList.map((att, i) => {
                    const ext = att.originalName?.split('.').pop()?.toLowerCase() || '';
                    const iconMap = { pdf: 'fa-file-pdf text-red-400', doc: 'fa-file-word text-blue-400', docx: 'fa-file-word text-blue-400', xls: 'fa-file-excel text-green-400', xlsx: 'fa-file-excel text-green-400', png: 'fa-file-image text-purple-400', jpg: 'fa-file-image text-purple-400', jpeg: 'fa-file-image text-purple-400', gif: 'fa-file-image text-purple-400', zip: 'fa-file-zipper text-yellow-400', txt: 'fa-file-lines text-dark-300', ppt: 'fa-file-powerpoint text-orange-400', pptx: 'fa-file-powerpoint text-orange-400' };
                    const icon = iconMap[ext] || 'fa-file text-dark-400';
                    const sizeKB = att.size ? (att.size / 1024).toFixed(0) + ' KB' : '';
                    return (
                      <div key={i} className="flex items-center gap-2 bg-dark-700 border border-dark-600 rounded-lg px-3 py-2">
                        <i className={`fa-solid ${icon} text-sm flex-shrink-0`}></i>
                        <div className="flex-1 min-w-0">
                          <a
                            href={`/uploads/${att.filename}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-white hover:text-brand-400 truncate block transition-colors"
                            title={att.originalName}
                          >
                            {att.originalName}
                          </a>
                          {sizeKB && <span className="text-[9px] text-dark-500">{sizeKB}</span>}
                        </div>
                        {!canManage && (
                          <button
                            onClick={() => handleDeleteAttachment(att.filename)}
                            className="flex-shrink-0 text-dark-500 hover:text-red-400 transition-colors ml-1"
                            title="Supprimer"
                          >
                            <i className="fa-solid fa-trash text-[10px]"></i>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-dark-500 italic">
                  {canManage ? 'Aucun fichier joint' : 'Aucun fichier joint — cliquez sur Joindre pour ajouter'}
                </p>
              )}
            </div>

            {/* Section Commentaires */}
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <i className="fa-solid fa-comments text-brand-500 text-xs"></i>
                <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">Commentaires</span>
                {comments.length > 0 && <span className="bg-dark-600 text-dark-300 text-[10px] px-1.5 py-0.5 rounded-full">{comments.length}</span>}
              </div>

              {/* Liste des commentaires */}
              {commentsLoading ? (
                <div className="text-center py-3"><i className="fa-solid fa-spinner fa-spin text-brand-500 text-sm"></i></div>
              ) : comments.length > 0 ? (
                <div className="space-y-2 max-h-44 overflow-y-auto mb-2 pr-1">
                  {comments.map(c => (
                    <div key={c._id} className="flex gap-2">
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-brand-600 to-blue-500 flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
                        {c.author?.initials || '??'}
                      </div>
                      <div className="flex-1 bg-dark-700 border border-dark-600 rounded-lg px-3 py-2">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-semibold text-white">{c.author?.firstName} {c.author?.lastName}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-[9px] text-dark-500">
                              {new Date(c.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {(user?._id === c.author?._id || canManage) && (
                              <button onClick={() => handleDeleteComment(c._id)} className="text-dark-500 hover:text-red-400 transition-colors" title="Supprimer">
                                <i className="fa-solid fa-trash text-[9px]"></i>
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-dark-300 leading-relaxed whitespace-pre-wrap break-words">{c.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-dark-500 italic mb-2">Aucun commentaire — soyez le premier !</p>
              )}

              {/* Zone de saisie */}
              <div className="relative">
                <textarea
                  value={commentText}
                  onChange={handleCommentInput}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmitComment(); } }}
                  placeholder="Ajouter un commentaire... (@ pour mentionner)"
                  rows="2"
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2 px-3 text-xs focus:outline-none focus:border-brand-600 resize-none pr-10"
                />
                {/* Dropdown @mentions */}
                {mentionDropdown.length > 0 && (
                  <div className="absolute bottom-full left-0 mb-1 bg-dark-700 border border-dark-500 rounded-lg shadow-xl z-20 w-44 overflow-hidden">
                    {mentionDropdown.map(m => (
                      <button key={m._id} onMouseDown={(e) => { e.preventDefault(); insertMention(m); }}
                        className="w-full text-left px-3 py-2 text-xs text-white hover:bg-dark-600 flex items-center gap-2 transition-colors">
                        <div className="w-5 h-5 rounded-full bg-brand-500/30 flex items-center justify-center text-[9px] font-bold text-brand-400 flex-shrink-0">
                          {(m.initials || `${m.firstName?.[0] || ''}${m.lastName?.[0] || ''}`).toUpperCase()}
                        </div>
                        <span className="truncate">{m.firstName} {m.lastName}</span>
                      </button>
                    ))}
                  </div>
                )}
                <button onClick={handleSubmitComment} disabled={!commentText.trim() || commentSubmitting}
                  className="absolute right-2 bottom-2 bg-brand-600 hover:bg-brand-700 text-dark-900 rounded px-2 py-1 text-[10px] font-bold transition-colors disabled:opacity-40">
                  {commentSubmitting ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-paper-plane"></i>}
                </button>
              </div>
            </div>

            {/* 3 boutons action — masqués si transition non valide, cachés pour admin/chef */}
            {!canManage && (() => {
              const allowed = VALID_TRANSITIONS[updateModal.status] || [];
              return (
                <div className={`grid gap-2 ${allowed.length === 1 ? 'grid-cols-1' : allowed.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {allowed.includes('inprogress') && (
                    <button onClick={() => handleSaveUpdate('inprogress')} disabled={updateSaving}
                      className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 hover:bg-blue-500/20 transition-colors disabled:opacity-50">
                      <i className="fa-solid fa-spinner text-lg"></i>
                      <span className="text-[11px] font-semibold">En cours</span>
                      <span className="text-[9px] opacity-70">{updateProgress}%</span>
                    </button>
                  )}
                  {allowed.includes('done') && (
                    <button onClick={() => handleSaveUpdate('done')} disabled={updateSaving}
                      className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-brand-500/10 border border-brand-500/30 text-brand-400 hover:bg-brand-500/20 transition-colors disabled:opacity-50">
                      <i className="fa-solid fa-circle-check text-lg"></i>
                      <span className="text-[11px] font-semibold">Terminée</span>
                      <span className="text-[9px] opacity-70">100%</span>
                    </button>
                  )}
                  {allowed.includes('blocked') && (
                    <button onClick={() => handleSaveUpdate('blocked')} disabled={updateSaving || !updateBlockReason.trim()}
                      className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50">
                      <i className="fa-solid fa-lock text-lg"></i>
                      <span className="text-[11px] font-semibold">Bloquée</span>
                      <span className="text-[9px] opacity-70">+ raison</span>
                    </button>
                  )}
                  {allowed.length === 0 && (
                    <div className="col-span-3 text-center py-3 text-brand-500 text-xs bg-brand-500/5 border border-brand-500/20 rounded-xl">
                      <i className="fa-solid fa-circle-check mr-2"></i>Cette tâche est <strong>terminée</strong> — aucune modification possible.
                    </div>
                  )}
                </div>
              );
            })()}
            {canManage && (
              <div className="text-center py-3 text-dark-400 text-xs bg-dark-700 border border-dark-600 rounded-xl">
                <i className="fa-solid fa-eye mr-2"></i>Mode lecture seule — Seul le membre assigné peut modifier cette tâche.
              </div>
            )}

            {updateSaving && (
              <div className="text-center mt-3 text-xs text-brand-500">
                <i className="fa-solid fa-spinner fa-spin mr-1"></i>Sauvegarde...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Nouvelle Tâche */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setShowModal(false)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-syne font-bold text-white text-xl">Nouvelle Tâche</h2>
              <button onClick={() => setShowModal(false)} className="text-dark-400 hover:text-white"><i className="fa-solid fa-xmark text-lg"></i></button>
            </div>
            <div className="space-y-4">
              <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Titre *</label>
                <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Nom de la tâche" className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600" /></div>
              <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows="2" placeholder="Détails..." className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600 resize-none"></textarea></div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Projet</label>
                  <select value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)} className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600">
                    {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                  </select></div>
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Statut</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600"><option value="todo">À faire</option><option value="inprogress">En cours</option><option value="blocked">Bloqué</option><option value="done">Terminé</option></select></div>
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Priorité</label>
                  <select id="priority-select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600">
                    <option value="Haute">Haute</option>
                    <option value="Moyenne">Moyenne</option>
                    <option value="Basse">Basse</option>
                  </select>
                </div>
                <div><label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Catégorie</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600"><option value="Dev">Dev</option><option value="Backend">Backend</option><option value="Feature">Feature</option><option value="Bug">Bug</option><option value="Test">Test</option><option value="Database">Database</option><option value="DevOps">DevOps</option><option value="Documentation">Documentation</option><option value="Backlog">Backlog</option></select></div>
              </div>

              {/* Assignee */}
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-2 block">
                  <i className="fa-solid fa-user-check mr-1 text-brand-500"></i>Assigner à
                </label>
                <div className="grid grid-cols-3 gap-2 max-h-32 overflow-y-auto">
                  {members.map(m => {
                    const initials = m.initials || `${m.firstName?.[0] || ''}${m.lastName?.[0] || ''}`;
                    const selected = form.assignee === m._id;
                    return (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() => setForm(prev => ({ ...prev, assignee: selected ? '' : m._id }))}
                        className={`flex flex-col items-center gap-1.5 p-2.5 rounded-lg border transition-all ${
                          selected
                            ? 'bg-brand-600/15 border-brand-500/50'
                            : 'bg-dark-700 border-dark-600 hover:border-dark-500'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold text-white bg-gradient-to-br ${selected ? 'from-brand-600 to-blue-500' : 'from-dark-500 to-dark-600'} relative`}>
                          {initials.toUpperCase()}
                          {selected && <div className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-brand-500 rounded-full flex items-center justify-center"><i className="fa-solid fa-check text-dark-900 text-[8px]"></i></div>}
                        </div>
                        <div className="text-center">
                          <div className={`text-[10px] font-medium truncate max-w-full ${selected ? 'text-brand-400' : 'text-dark-400'}`}>{m.firstName}</div>
                          <div className="text-[9px] text-dark-500 truncate">{m.role?.split(' ')[0]}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {members.length === 0 && <p className="text-xs text-dark-500 italic mt-1">Aucun membre disponible</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider">Durée Estimée (jours)</label>
                  {(() => {
                    const proj = projects.find(p => p._id === selectedProjectId);
                    if (!proj?.deadline) return null;
                    const today = new Date(); today.setHours(0, 0, 0, 0);
                    const daysLeft = Math.ceil((new Date(proj.deadline) - today) / 86400000);
                    const duration = Number(form.duration);
                    const over = duration > daysLeft;
                    return (
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${over ? 'bg-red-500/10 text-red-400' : 'bg-brand-500/10 text-brand-400'}`}>
                        {over ? <><i className="fa-solid fa-triangle-exclamation mr-1"></i>Dépasse</> : <><i className="fa-solid fa-clock mr-1"></i></>}
                        {daysLeft} jours restants
                      </span>
                    );
                  })()}
                </div>
                <input
                  type="number" min="1"
                  max={(() => {
                    const proj = projects.find(p => p._id === selectedProjectId);
                    if (!proj?.deadline) return undefined;
                    const today = new Date(); today.setHours(0, 0, 0, 0);
                    return Math.max(1, Math.ceil((new Date(proj.deadline) - today) / 86400000));
                  })()}
                  value={form.duration}
                  onChange={(e) => setForm({ ...form, duration: e.target.value })}
                  placeholder="Ex: 5"
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600"
                />
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="flex-1 py-2.5 rounded-lg border border-dark-500 text-sm text-dark-400 hover:text-white transition-colors">Annuler</button>
              <button onClick={handleCreate} className="flex-1 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm transition-colors">Créer la Tâche</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Déclaration */}
      {declarationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setDeclarationModal(null)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-lg">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-syne font-bold text-white text-xl">Déclaration de Tâche</h2>
              <button onClick={() => setDeclarationModal(null)} className="text-dark-400 hover:text-white"><i className="fa-solid fa-xmark text-lg"></i></button>
            </div>
            <div className="space-y-4">
              <div className="bg-dark-700/50 border border-dark-600 rounded-lg p-3">
                <p className="text-sm font-semibold text-white mb-1">{declarationModal.title}</p>
                <p className="text-xs text-dark-400">{declarationModal.desc || 'Aucune description'}</p>
              </div>
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Raison de la déclaration *</label>
                <textarea
                  value={declarationReason}
                  onChange={(e) => setDeclarationReason(e.target.value)}
                  rows="4"
                  placeholder="Expliquez pourquoi vous ne pouvez pas compléter cette tâche..."
                  className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600 resize-none"
                ></textarea>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setDeclarationModal(null)} className="flex-1 py-2.5 rounded-lg border border-dark-500 text-sm text-dark-400 hover:text-white transition-colors" disabled={declarationSubmitting}>Annuler</button>
              <button onClick={handleSubmitDeclaration} className="flex-1 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm transition-colors disabled:opacity-50" disabled={declarationSubmitting}>
                {declarationSubmitting ? <><i className="fa-solid fa-spinner fa-spin mr-2"></i>Envoi...</> : 'Envoyer la Déclaration'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Revue de Déclaration (Admin/Chef) */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-dark-900/85 backdrop-blur-sm" onClick={() => setReviewModal(null)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-lg">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-syne font-bold text-white text-xl">Revue de Déclaration</h2>
              <button onClick={() => setReviewModal(null)} className="text-dark-400 hover:text-white"><i className="fa-solid fa-xmark text-lg"></i></button>
            </div>
            <div className="space-y-4">
              <div className="bg-dark-700/50 border border-dark-600 rounded-lg p-3">
                <p className="text-sm font-semibold text-white mb-1">{reviewModal.title}</p>
                <p className="text-xs text-dark-400">{reviewModal.desc || 'Aucune description'}</p>
              </div>
              {reviewModal.declaration && (
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
                  <p className="text-xs font-semibold text-blue-400 mb-1">Déclaration du membre :</p>
                  <p className="text-sm text-white">{reviewModal.declaration}</p>
                </div>
              )}
              <div>
                <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-2 block">Décision *</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setReviewStatus('accepted')}
                    className={`py-2.5 rounded-lg border text-sm font-semibold transition-colors ${reviewStatus === 'accepted' ? 'bg-brand-600 border-brand-500 text-dark-900' : 'bg-dark-700 border-dark-600 text-white hover:border-brand-500'}`}
                  >
                    <i className="fa-solid fa-check mr-2"></i>Accepter
                  </button>
                  <button
                    onClick={() => setReviewStatus('rejected')}
                    className={`py-2.5 rounded-lg border text-sm font-semibold transition-colors ${reviewStatus === 'rejected' ? 'bg-red-600 border-red-500 text-white' : 'bg-dark-700 border-dark-600 text-white hover:border-red-500'}`}
                  >
                    <i className="fa-solid fa-xmark mr-2"></i>Refuser
                  </button>
                </div>
              </div>
              {reviewStatus === 'rejected' && (
                <div>
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Commentaire de refus (optionnel)</label>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    rows="3"
                    placeholder="Expliquez pourquoi vous refusez cette déclaration..."
                    className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600 resize-none"
                  ></textarea>
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setReviewModal(null)} className="flex-1 py-2.5 rounded-lg border border-dark-500 text-sm text-dark-400 hover:text-white transition-colors" disabled={reviewSubmitting}>Annuler</button>
              <button onClick={handleSubmitReview} className="flex-1 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm transition-colors disabled:opacity-50" disabled={reviewSubmitting || !reviewStatus}>
                {reviewSubmitting ? <><i className="fa-solid fa-spinner fa-spin mr-2"></i>Sauvegarde...</> : 'Confirmer la Décision'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Modal IA — Suggestions d'aide (Admin uniquement) ===== */}
      {aiSuggestModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-dark-900/90 backdrop-blur-sm" onClick={() => setAiSuggestModal(null)}></div>
          <div className="relative z-10 bg-dark-800 border border-dark-600 rounded-2xl w-full max-w-lg shadow-2xl shadow-black/60 overflow-hidden">

            {/* Header */}
            <div className="bg-gradient-to-r from-brand-600/20 to-blue-600/10 border-b border-dark-600 px-5 py-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-brand-500/20 border border-brand-500/30 flex items-center justify-center flex-shrink-0">
                    <i className="fa-solid fa-brain text-brand-400 text-sm"></i>
                  </div>
                  <div>
                    <h2 className="font-syne font-bold text-white text-base leading-tight">Suggestions IA — Aide</h2>
                    <p className="text-[11px] text-dark-400 mt-0.5">Analyse basée sur la similarité des descriptions</p>
                  </div>
                </div>
                <button onClick={() => setAiSuggestModal(null)} className="text-dark-400 hover:text-white transition-colors ml-3 flex-shrink-0">
                  <i className="fa-solid fa-xmark text-lg"></i>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">

              {/* Tâche analysée */}
              <div className="bg-dark-700/50 border border-dark-600 rounded-xl p-3.5">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-bold text-dark-400 uppercase tracking-wider">Tâche analysée</span>
                  {aiSuggestModal.task.status === 'blocked' && (
                    <span className="text-[9px] bg-red-500/20 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded-full">Bloquée</span>
                  )}
                </div>
                <p className="text-sm font-semibold text-white mb-1">{aiSuggestModal.task.title}</p>
                {aiSuggestModal.task.desc && (
                  <p className="text-[11px] text-dark-400 leading-relaxed">{aiSuggestModal.task.desc}</p>
                )}
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <span className="text-[10px] bg-dark-600 text-dark-300 px-2 py-0.5 rounded-full">{aiSuggestModal.task.cat}</span>
                  {aiSuggestModal.task.blockedBy && (
                    <span className="text-[10px] text-red-400 flex items-center gap-1">
                      <i className="fa-solid fa-lock text-[8px]"></i>{aiSuggestModal.task.blockedBy}
                    </span>
                  )}
                </div>
              </div>

              {/* Profil de référence : compétences du membre assigné */}
              {!aiSuggestModal.loading && (aiSuggestModal.referenceRole || aiSuggestModal.referenceSkills?.length > 0) && (
                <div className="bg-dark-700/40 border border-dark-600 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 mb-2">
                    <i className="fa-solid fa-user-circle text-brand-400 text-xs"></i>
                    <span className="text-[10px] font-bold text-dark-400 uppercase tracking-wider">Profil de référence — membre assigné</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {aiSuggestModal.referenceRole && (
                      <span className="text-[10px] bg-brand-500/15 text-brand-400 border border-brand-500/30 px-2 py-0.5 rounded-full font-semibold capitalize">
                        <i className="fa-solid fa-id-badge mr-1 text-[8px]"></i>{aiSuggestModal.referenceRole}
                      </span>
                    )}
                    {aiSuggestModal.referenceSkills.map((sk, i) => (
                      <span key={i} className="text-[10px] bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-full">
                        {sk}
                      </span>
                    ))}
                    {aiSuggestModal.domain && (
                      <span className="ml-auto text-[10px] text-dark-400 flex items-center gap-1">
                        <i className="fa-solid fa-tag text-[8px]"></i>{aiSuggestModal.domain}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-dark-500 mt-2">
                    <i className="fa-solid fa-circle-info mr-1"></i>
                    Les suggestions ci-dessous partagent ces mêmes compétences
                  </p>
                </div>
              )}

              {/* Chargement */}
              {aiSuggestModal.loading && (
                <div className="flex flex-col items-center justify-center py-10 gap-3">
                  <div className="w-12 h-12 rounded-full bg-brand-500/10 border border-brand-500/30 flex items-center justify-center">
                    <i className="fa-solid fa-brain text-brand-400 text-lg fa-pulse"></i>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold text-white mb-1">Analyse en cours...</p>
                    <p className="text-[11px] text-dark-400">Comparaison des descriptions et compétences</p>
                  </div>
                  <div className="flex gap-1.5 mt-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-bounce" style={{animationDelay:'0ms'}}></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-bounce" style={{animationDelay:'150ms'}}></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-bounce" style={{animationDelay:'300ms'}}></div>
                  </div>
                </div>
              )}

              {/* Résultats */}
              {!aiSuggestModal.loading && aiSuggestModal.suggestions.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <i className="fa-solid fa-ranking-star text-brand-500 text-xs"></i>
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Membres recommandés</span>
                    <span className="text-[10px] text-dark-500 ml-auto flex items-center gap-1">
                      <i className="fa-solid fa-database text-[9px]"></i>Données temps réel
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {aiSuggestModal.suggestions.map((s, i) => {
                      const activeTasks = s.active_tasks ?? 0;
                      const workload = s.workload ?? Math.min(100, activeTasks * 20);
                      const avail = s.availability ?? (100 - workload);
                      const isOverloaded = s.is_overloaded || workload >= 80;
                      const availColor = isOverloaded ? 'text-red-400' : avail >= 60 ? 'text-green-400' : avail >= 30 ? 'text-yellow-400' : 'text-orange-400';
                      const barColor = isOverloaded ? 'bg-red-500' : avail >= 60 ? 'bg-green-500' : avail >= 30 ? 'bg-yellow-500' : 'bg-orange-500';
                      const medalColors = ['text-yellow-400', 'text-gray-300', 'text-orange-500'];
                      const medalIcons = ['fa-medal', 'fa-medal', 'fa-medal'];
                      return (
                        <div key={i}
                          className={`rounded-xl border p-3.5 transition-all ${isOverloaded
                            ? 'bg-red-500/5 border-red-500/20 opacity-75'
                            : 'bg-dark-700/60 border-dark-600 hover:border-brand-500/40 hover:bg-dark-700'}`}
                        >
                          {/* Rang + Nom + Dispo */}
                          <div className="flex items-center gap-2.5 mb-2.5">
                            <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
                              <i className={`fa-solid ${medalIcons[i]} text-sm ${medalColors[i]}`}></i>
                              <span className="text-[9px] text-dark-500 font-mono">#{i + 1}</span>
                            </div>
                            <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold text-white flex-shrink-0
                              ${isOverloaded ? 'bg-red-500/30' : i === 0 ? 'bg-brand-600/70' : 'bg-dark-600'}`}>
                              {s.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-sm font-semibold ${isOverloaded ? 'text-red-400' : 'text-white'}`}>{s.name}</span>
                                {s.similarity_score > 0 && (
                                  <span className="text-[9px] bg-brand-500/20 text-brand-400 border border-brand-500/30 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                                    <i className="fa-solid fa-check text-[7px]"></i>{s.similarity_score} match
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-dark-500">{s.role}</span>
                            </div>
                            <div className="flex flex-col items-end flex-shrink-0">
                              <span className={`text-sm font-bold font-mono ${availColor}`}>{avail}%</span>
                              <span className="text-[9px] text-dark-500">disponible</span>
                            </div>
                          </div>

                          {/* Mots-clés correspondants */}
                          {s.matched_words && s.matched_words.length > 0 && (
                            <div className="flex flex-wrap gap-1 mb-2">
                              {s.matched_words.map((word, wi) => (
                                <span key={wi} className="text-[9px] bg-brand-500/10 text-brand-400 border border-brand-500/20 px-1.5 py-0.5 rounded-full">
                                  {word}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Compétences */}
                          {s.skills && s.skills.length > 0 && (
                            <div className="flex flex-wrap gap-1 mb-2.5">
                              {s.skills.map((skill, si) => (
                                <span key={si} className="text-[9px] bg-dark-600 text-dark-300 px-1.5 py-0.5 rounded">{skill}</span>
                              ))}
                            </div>
                          )}

                          {/* Barre de charge */}
                          <div className="mb-2.5">
                            <div className="flex justify-between text-[10px] text-dark-500 mb-1">
                              <span className="font-mono">
                                <i className="fa-solid fa-database mr-1 text-[8px]"></i>
                                {activeTasks} tâche{activeTasks !== 1 ? 's' : ''} active{activeTasks !== 1 ? 's' : ''} × 20% = {workload}% charge
                              </span>
                            </div>
                            <div className="h-1.5 bg-dark-600 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full transition-all duration-700 ${barColor}`} style={{ width: `${avail}%` }}></div>
                            </div>
                          </div>

                          {/* Bouton Réaffecter */}
                          {isOverloaded ? (
                            <div className="text-[10px] text-red-400 flex items-center gap-1">
                              <i className="fa-solid fa-triangle-exclamation"></i>Surchargé — non recommandé
                            </div>
                          ) : (
                            <button
                              onClick={() => handleReassignFromModal(aiSuggestModal.task.id, s.id, s.name)}
                              className="w-full py-2 rounded-lg bg-brand-500/10 border border-brand-500/30 text-brand-400 hover:bg-brand-500 hover:text-dark-900 hover:border-brand-500 transition-all text-xs font-semibold flex items-center justify-center gap-2"
                            >
                              <i className="fa-solid fa-user-plus"></i>
                              Assigner {s.name.split(' ')[0]} à cette tâche
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Aucun résultat */}
              {!aiSuggestModal.loading && aiSuggestModal.suggestions.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <i className="fa-solid fa-users-slash text-dark-500 text-2xl mb-3"></i>
                  <p className="text-sm text-dark-400">Aucun membre disponible trouvé</p>
                  <p className="text-[11px] text-dark-500 mt-1">Tous les membres sont surchargés ou aucune correspondance</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-dark-600 px-5 py-3 flex items-center justify-between">
              <span className="text-[10px] text-dark-500 flex items-center gap-1">
                <i className="fa-solid fa-circle-info text-[9px]"></i>
                Similarité calculée sur description + compétences + historique
              </span>
              <button onClick={() => setAiSuggestModal(null)} className="text-xs text-dark-400 hover:text-white transition-colors px-3 py-1.5 rounded-lg border border-dark-600 hover:border-dark-500">
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
