import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SearchProvider } from './context/SearchContext';
import Layout from './components/layout/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import Tasks from './pages/Tasks';
import Gantt from './pages/Gantt';
import Teams from './pages/Teams';
import Estimation from './pages/Estimation';
import Analytics from './pages/Analytics';
import Settings from './pages/Settings';
import Profile from './pages/Profile';

function AppRoutes() {
  const ProtectedRoute = ({ children }) => {
    const { user, loading } = useAuth();
    if (loading) return <div className="flex items-center justify-center h-screen bg-dark-900"><i className="fa-solid fa-spinner fa-spin text-brand-500 text-2xl"></i></div>;
    if (!user) return <Navigate to="/login" />;
    return children;
  };

  const RoleRoute = ({ children, roles }) => {
    const { user, loading } = useAuth();
    if (loading) return <div className="flex items-center justify-center h-screen bg-dark-900"><i className="fa-solid fa-spinner fa-spin text-brand-500 text-2xl"></i></div>;
    if (!user) return <Navigate to="/login" />;
    if (!roles.includes(user.role)) return <Navigate to="/dashboard" />;
    return children;
  };

  const PublicRoute = ({ children }) => {
    const { user, loading } = useAuth();
    if (loading) return null;
    if (user) return <Navigate to="/dashboard" />;
    return children;
  };

  return (
    <Routes>
      <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Navigate to="/dashboard" />} />
        {/* Accessible à tous les utilisateurs connectés */}
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="projects" element={<Projects />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="gantt" element={<Gantt />} />
        <Route path="teams" element={<Teams />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="profile" element={<Profile />} />
        <Route path="estimation" element={
          <RoleRoute roles={['Administrateur', 'Chef projet', 'Direction']}>
            <Estimation />
          </RoleRoute>
        } />
        <Route path="settings" element={
          <RoleRoute roles={['Administrateur']}>
            <Settings />
          </RoleRoute>
        } />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" />} />
    </Routes>
  );
}

export default function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <SearchProvider>
          <AppRoutes />
        </SearchProvider>
      </AuthProvider>
    </Router>
  );
}
