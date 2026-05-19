import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getUsersByRole } from '../services/api';

const ROLE_TABS = [
  { label: 'Admin',       role: 'Administrateur' },
  { label: 'Chef Projet', role: 'Chef projet' },
  { label: 'Membre',      role: 'Développeur' },
  { label: 'Direction',   role: 'Direction' },
];

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activeTab, setActiveTab] = useState(null);
  const [roleUsers, setRoleUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();

  const getErrorMessage = (err, fallback) => {
    const payload = err?.response?.data;
    if (typeof payload?.message === 'string' && payload.message.trim()) return payload.message;
    if (typeof payload?.detail === 'string' && payload.detail.trim()) return payload.detail;
    if (Array.isArray(payload?.detail) && payload.detail.length > 0) {
      const first = payload.detail[0];
      if (typeof first === 'string') return first;
      if (first?.msg) return first.msg;
    }
    if (err?.request) return 'Serveur indisponible. Verifiez que le backend est lance.';
    return fallback;
  };

  const handleRoleTab = async (tab) => {
    setActiveTab(tab.role);
    setEmail('');
    setPassword('');
    setError('');
    setRoleUsers([]);
    setLoadingUsers(true);
    try {
      const res = await getUsersByRole(tab.role);
      setRoleUsers(res.data.data || []);
    } catch {
      setRoleUsers([]);
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Erreur de connexion'));
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-grid flex items-center justify-center relative overflow-hidden p-4">
      {/* Ambient glows */}
      <div className="absolute w-96 h-96 rounded-full blur-[80px] pointer-events-none" style={{ background: 'rgba(52,211,153,0.06)', top: '-10%', left: '-10%' }}></div>
      <div className="absolute w-80 h-80 rounded-full blur-[80px] pointer-events-none" style={{ background: 'rgba(96,165,250,0.05)', bottom: '-5%', right: '-5%' }}></div>

      {/* Floating elements */}
      <div className="float absolute top-20 right-24 opacity-20">
        <div className="w-16 h-16 rounded-2xl border border-brand-600/40 flex items-center justify-center">
          <i className="fa-solid fa-chart-gantt text-brand-500 text-xl"></i>
        </div>
      </div>
      <div className="float absolute bottom-32 left-20 opacity-15" style={{ animationDelay: '1s' }}>
        <div className="w-12 h-12 rounded-xl border border-blue-500/40 flex items-center justify-center">
          <i className="fa-solid fa-brain text-blue-400"></i>
        </div>
      </div>

      {/* MAIN CONTAINER */}
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8 fade-up" style={{ animationDelay: '0.1s' }}>
          <div className="inline-flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-brand-600 flex items-center justify-center" style={{ boxShadow: '0 0 30px rgba(52,211,153,0.3)' }}>
              <i className="fa-solid fa-bolt text-dark-900 text-xl"></i>
            </div>
            <div className="text-left">
              <div className="font-syne font-bold text-white text-2xl leading-tight">ProSmart</div>
              <div className="text-[11px] text-brand-500 font-medium tracking-widest uppercase">AI · Gestion de Projets</div>
            </div>
          </div>
          <p className="text-sm text-dark-400">Plateforme intelligente de gestion de projets</p>
        </div>

        {/* CARD */}
        <div className="bg-dark-800/90 backdrop-blur-xl border border-dark-600 rounded-2xl p-8 fade-up" style={{ animationDelay: '0.2s' }}>
          <h2 className="font-syne font-bold text-white text-lg mb-6">Connexion</h2>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              <i className="fa-solid fa-circle-exclamation mr-2"></i>{error}
            </div>
          )}

          <div>
              {/* Quick role tabs */}
              <div className="mb-5">
                <p className="text-xs text-dark-400 mb-2 flex items-center gap-1.5">
                  <i className="fa-solid fa-bolt text-brand-500 text-[10px]"></i>
                  Connexion rapide — choisir un rôle
                </p>
                <div className="flex gap-2 flex-wrap mb-3">
                  {ROLE_TABS.map((r) => (
                    <button
                      key={r.role}
                      onClick={() => handleRoleTab(r)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-all ${
                        activeTab === r.role
                          ? 'bg-brand-500/10 border-brand-500/30 text-brand-500'
                          : 'bg-dark-700 border-dark-600 text-dark-400 hover:border-brand-500/30 hover:text-brand-500'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                {/* Liste users du rôle sélectionné */}
                {activeTab && (
                  <div className="bg-dark-700 border border-dark-600 rounded-lg overflow-hidden">
                    {loadingUsers ? (
                      <div className="p-3 text-xs text-dark-400 flex items-center gap-2">
                        <i className="fa-solid fa-spinner fa-spin text-brand-500"></i> Chargement...
                      </div>
                    ) : roleUsers.length === 0 ? (
                      <div className="p-3 text-xs text-dark-400 italic">Aucun utilisateur pour ce rôle.</div>
                    ) : (
                      roleUsers.map((u) => (
                        <button
                          key={u._id}
                          onClick={() => { setEmail(u.email); setPassword('password123'); }}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-brand-500/10 transition-colors border-b border-dark-600 last:border-0 ${email === u.email ? 'bg-brand-500/10' : ''}`}
                        >
                          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-600 to-blue-500 flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
                            {u.initials || `${u.firstName[0]}${u.lastName[0]}`}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-white">{u.firstName} {u.lastName}</div>
                            <div className="text-[10px] text-dark-400 truncate">{u.email}</div>
                          </div>
                          {email === u.email && <i className="fa-solid fa-check text-brand-500 text-[10px]"></i>}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-4 mb-5">
                <div>
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Adresse Email</label>
                  <div className="relative">
                    <i className="fa-solid fa-envelope absolute left-3 top-1/2 -translate-y-1/2 text-dark-400 text-xs"></i>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="votre@email.tn"
                      className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 pl-9 pr-4 text-sm focus:outline-none focus:border-brand-600 transition-colors" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Mot de passe</label>
                  <div className="relative">
                    <i className="fa-solid fa-lock absolute left-3 top-1/2 -translate-y-1/2 text-dark-400 text-xs"></i>
                    <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 pl-9 pr-10 text-sm focus:outline-none focus:border-brand-600 transition-colors" />
                    <button onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 hover:text-white transition-colors" type="button">
                      <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-xs`}></i>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between mb-5">
                <label className="flex items-center gap-2 text-xs text-dark-400 cursor-pointer">
                  <input type="checkbox" defaultChecked className="accent-brand-600" /> Se souvenir de moi
                </label>
                <a href="#" className="text-xs text-brand-500 hover:text-brand-600 transition-colors">Mot de passe oublié ?</a>
              </div>

              <button onClick={handleLogin} disabled={loading}
                className="w-full bg-gradient-to-r from-brand-600 to-brand-700 text-dark-900 font-bold rounded-lg py-3 text-sm font-syne tracking-wide hover:opacity-90 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand-600/30 transition-all disabled:opacity-50">
                {loading ? <><i className="fa-solid fa-spinner fa-spin mr-2"></i>Connexion...</> : <><i className="fa-solid fa-arrow-right-to-bracket mr-2"></i>Se connecter</>}
              </button>

              <div className="flex items-center gap-3 my-5 text-xs text-dark-400">
                <div className="flex-1 h-px bg-dark-600"></div>ou continuer avec<div className="flex-1 h-px bg-dark-600"></div>
              </div>

              <div className="flex gap-3">
                {['fa-github', 'fa-google', 'fa-id-card'].map((icon, i) => (
                  <button key={i} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg bg-dark-700 border border-dark-600 text-dark-400 text-sm hover:border-dark-500 hover:text-white transition-all">
                    <i className={`${i < 2 ? 'fa-brands' : 'fa-solid'} ${icon}`}></i>
                    {['GitHub', 'Google', 'SSO'][i]}
                  </button>
                ))}
              </div>
            </div>
        </div>

        {/* AI Badge */}
        <div className="text-center mt-6 fade-up" style={{ animationDelay: '0.3s' }}>
          <div className="inline-flex items-center gap-2 text-xs text-dark-400 bg-dark-800 border border-dark-600 rounded-full px-4 py-2">
            <span className="w-2 h-2 bg-brand-500 rounded-full ai-pulse"></span>
            Module IA actif · Prédiction · Optimisation · Estimation
          </div>
        </div>

        {/* Features */}
        <div className="grid grid-cols-3 gap-3 mt-4 fade-up" style={{ animationDelay: '0.4s' }}>
          {[
            { icon: 'fa-chart-gantt', color: 'text-brand-500', label: 'Gantt Dynamique' },
            { icon: 'fa-brain', color: 'text-blue-400', label: 'IA Prédictive' },
            { icon: 'fa-users', color: 'text-purple-400', label: 'Équipes & Rôles' },
          ].map((f) => (
            <div key={f.label} className="text-center p-3 bg-dark-800 border border-dark-600 rounded-xl">
              <i className={`fa-solid ${f.icon} ${f.color} mb-1.5 block`}></i>
              <div className="text-[10px] text-dark-400">{f.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
