import axios from 'axios';

// Utiliser l'URL complète du backend
const API_URL = 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
});

// Ajouter le token à chaque requête
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('prosmart_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// --- AUTH ---
export const login = (email, password) => api.post('/auth/login', { email, password });
export const register = (userData) => api.post('/auth/register', userData);
export const getUsersByRole = (role) => api.get(`/auth/users-by-role${role ? `?role=${encodeURIComponent(role)}` : ''}`);
export const updateProfile = (data) => api.put('/auth/profile', data);
export const uploadAvatar = (file) => {
  const formData = new FormData();
  formData.append('avatar', file);
  return api.post('/auth/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
};

// --- PROJECTS ---
export const getProjects = () => api.get('/projects');
export const createProject = (data) => api.post('/projects', data);
export const deleteProject = (id) => api.delete(`/projects/${id}`);
export const getProjectStats = () => api.get('/projects/stats/overview');

// --- TASKS ---
export const getTasksKanban = () => api.get('/tasks/kanban');
export const getAllTasks = () => api.get('/tasks');
export const getTasksByProject = (projectId) => api.get(`/tasks?project=${projectId}`);
export const createTask = (data) => api.post('/tasks', data);
export const updateTask = (id, data) => api.put(`/tasks/${id}`, data);
export const updateTaskStatus = (id, status, blockedBy) => api.put(`/tasks/${id}/status`, { status, ...(blockedBy ? { blockedBy } : {}) });
export const updateTaskProgress = (id, progress) => api.put(`/tasks/${id}/progress`, { progress });
export const deleteTask = (id) => api.delete(`/tasks/${id}`);
export const uploadTaskAttachment = (id, file) => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post(`/tasks/${id}/upload`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
};
export const deleteTaskAttachment = (taskId, filename) => api.delete(`/tasks/${taskId}/attachments/${filename}`);
export const createTaskDeclaration = (taskId, reason) => api.post(`/tasks/${taskId}/declaration`, { reason });
export const reviewTaskDeclaration = (taskId, status, reviewComment) => api.put(`/tasks/${taskId}/declaration/review`, { status, reviewComment });

// --- TEAMS / USERS ---
export const getMembers = () => api.get('/teams');
export const addMember = (data) => api.post('/teams', data);
export const deleteMember = (id) => api.delete(`/teams/${id}`);

// --- ROLES ---
export const getRoles = () => api.get('/roles');
export const getPermissions = () => api.get('/roles/permissions');
export const createRole = (data) => api.post('/roles', data);
export const updateRole = (id, data) => api.put(`/roles/${id}`, data);
export const deleteRole = (id) => api.delete(`/roles/${id}`);

// --- DASHBOARD ---
export const getDashboardStats = () => api.get('/dashboard/stats');

// --- NOTIFICATIONS ---
export const getNotifications = () => api.get('/notifications');
export const markNotificationAsRead = (id) => api.put(`/notifications/${id}/read`);
export const markAllNotificationsAsRead = () => api.put('/notifications/read-all');
export const getUnreadNotificationCount = () => api.get('/notifications/unread-count');

// --- ANALYTICS ---
export const getAnalytics = () => api.get('/analytics');

// --- 5.1, 5.2, 5.3 MODULE IA ---
export const predictTaskDuration = (data) => api.post('/ai/predict-duration', data);
export const getTaskRiskScore = (data) => api.post('/ai/risk-score', data);
export const getAIReassignmentSuggestions = (data) => api.post('/ai/suggest-reassignment', data);

// --- 5.2 DELAY PREDICTION ---
export const getDelayPrediction = (projectId) => api.get(`/projects/${projectId}/delay-prediction`);

// --- COMMENTAIRES ---
export const getTaskComments = (taskId) => api.get(`/tasks/${taskId}/comments`);
export const createTaskComment = (taskId, text, mentions) => api.post(`/tasks/${taskId}/comments`, { text, mentions });
export const deleteTaskComment = (taskId, commentId) => api.delete(`/tasks/${taskId}/comments/${commentId}`);

// --- 6. SETTINGS ---
export const getSettings = () => api.get('/settings');
export const updateSettings = (data) => api.put('/settings', data);

export default api;
