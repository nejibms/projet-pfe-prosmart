import { createContext, useContext, useState, useEffect } from 'react';
import { login as loginApi, register as registerApi, updateProfile as updateProfileApi, uploadAvatar as uploadAvatarApi } from '../services/api';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('prosmart_token');
    const savedUser = localStorage.getItem('prosmart_user');
    if (token && savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch (err) {
        console.error('Invalid user data');
      }
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    const { data } = await loginApi(email, password);
    if (data.success) {
      localStorage.setItem('prosmart_token', data.token);
      localStorage.setItem('prosmart_user', JSON.stringify(data.user));
      setUser(data.user);
    }
    return data;
  };

  // Helper: check if current user has a permission
  const hasPermission = (key) => {
    if (!user) return false;
    if (user.role === 'Administrateur') return true;
    
    // Vérifier les permissions individuelles d'abord
    if ((user.permissions || []).includes(key)) return true;
    
    // Si pas de permissions individuelles, vérifier les permissions par défaut du rôle
    const DEFAULT_ROLE_PERMISSIONS = {
      'Administrateur': ['view_dashboard', 'view_projects', 'create_project', 'delete_project', 'view_tasks', 'create_task', 'update_task', 'delete_task', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'manage_members', 'view_gantt', 'use_ai'],
      'Chef projet': ['view_dashboard', 'view_projects', 'create_project', 'delete_project', 'view_tasks', 'create_task', 'update_task', 'delete_task', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'manage_members', 'view_gantt', 'use_ai'],
      'Direction': ['view_dashboard', 'view_projects', 'view_tasks', 'view_teams', 'view_gantt', 'use_ai'],
      'Membre': ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
      'Développeur': ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
      'Designer': ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
      'Data Engineer': ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
      'DevOps': ['view_dashboard', 'view_projects', 'view_tasks', 'update_task_status', 'update_task_progress', 'upload_attachment', 'view_teams', 'view_gantt', 'use_ai'],
    };
    
    const defaultPermissions = DEFAULT_ROLE_PERMISSIONS[user.role] || [];
    return defaultPermissions.includes(key);
  };

  const register = async (userData) => {
    const { data } = await registerApi(userData);
    if (data.success) {
      localStorage.setItem('prosmart_token', data.token);
      localStorage.setItem('prosmart_user', JSON.stringify(data.user));
      setUser(data.user);
    }
    return data;
  };

  const updateUser = async (data) => {
    const { data: res } = await updateProfileApi(data);
    if (res.success) {
      const updated = { ...user, ...res.user };
      localStorage.setItem('prosmart_user', JSON.stringify(updated));
      setUser(updated);
    }
    return res;
  };

  const updateUserAvatar = async (file) => {
    const { data: res } = await uploadAvatarApi(file);
    if (res.success) {
      const updated = { ...user, avatar: res.user.avatar };
      localStorage.setItem('prosmart_user', JSON.stringify(updated));
      setUser(updated);
    }
    return res;
  };

  const logout = () => {
    localStorage.removeItem('prosmart_token');
    localStorage.removeItem('prosmart_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading, hasPermission, updateUser, updateUserAvatar }}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
