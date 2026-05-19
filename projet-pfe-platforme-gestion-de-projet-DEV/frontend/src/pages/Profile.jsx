import { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';

export default function Profile() {
  const { user, updateUser, updateUserAvatar } = useAuth();

  const [contactEmail, setContactEmail] = useState(user?.contactEmail || '');
  const [skills, setSkills] = useState(user?.skills || []);
  const [skillInput, setSkillInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const fileRef = useRef();

  const avatarSrc = avatarPreview
    || (user?.avatar ? `http://localhost:5000${user.avatar}` : null);

  const handleAvatarChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleAvatarUpload = async () => {
    if (!avatarFile) return;
    setAvatarUploading(true);
    setError('');
    try {
      const res = await updateUserAvatar(avatarFile);
      if (!res.success) setError(res.message || 'Erreur lors du téléchargement');
      else { setAvatarFile(null); }
    } catch {
      setError('Erreur lors du téléchargement de l\'avatar');
    } finally {
      setAvatarUploading(false);
    }
  };

  const addSkill = () => {
    const trimmed = skillInput.trim();
    if (trimmed && !skills.includes(trimmed)) {
      setSkills(prev => [...prev, trimmed]);
    }
    setSkillInput('');
  };

  const removeSkill = (skill) => setSkills(prev => prev.filter(s => s !== skill));

  const handleSkillKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill();
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSuccess(false);
    try {
      const res = await updateUser({ contactEmail, skills });
      if (res.success) setSuccess(true);
      else setError(res.message || 'Erreur lors de la sauvegarde');
    } catch {
      setError('Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-xl font-bold text-white mb-6">Mon Profil</h1>

      {/* Avatar */}
      <div className="bg-dark-800 border border-dark-600/60 rounded-2xl p-6 mb-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-dark-400 mb-4">Photo de profil</h2>
        <div className="flex items-center gap-5">
          <div
            className="w-20 h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-violet-600 to-indigo-500 flex items-center justify-center text-2xl font-bold text-white flex-shrink-0 cursor-pointer relative group"
            onClick={() => fileRef.current.click()}
          >
            {avatarSrc
              ? <img src={avatarSrc} alt="avatar" className="w-full h-full object-cover" />
              : <span>{user?.initials || 'U'}</span>
            }
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <i className="fa-solid fa-camera text-white text-lg"></i>
            </div>
          </div>
          <div>
            <p className="text-sm text-white font-semibold mb-1">{user?.fullName}</p>
            <p className="text-xs text-dark-400 mb-3">{user?.role}</p>
            <div className="flex gap-2">
              <button
                onClick={() => fileRef.current.click()}
                className="text-xs px-3 py-1.5 rounded-lg bg-dark-700 border border-dark-600 text-dark-300 hover:text-white hover:border-dark-500 transition-all"
              >
                Choisir une image
              </button>
              {avatarFile && (
                <button
                  onClick={handleAvatarUpload}
                  disabled={avatarUploading}
                  className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-500 transition-all disabled:opacity-50"
                >
                  {avatarUploading ? <i className="fa-solid fa-spinner fa-spin mr-1"></i> : null}
                  Enregistrer l'avatar
                </button>
              )}
            </div>
            <p className="text-[10px] text-dark-500 mt-2">JPG, PNG, GIF ou WebP · max 5 Mo</p>
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
        </div>
      </div>

      {/* Email de contact */}
      <div className="bg-dark-800 border border-dark-600/60 rounded-2xl p-6 mb-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-dark-400 mb-4">Coordonnées</h2>
        <div className="mb-4">
          <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Email principal</label>
          <input
            type="email"
            value={user?.email || ''}
            disabled
            className="w-full bg-dark-700/50 border border-dark-600 text-dark-400 rounded-lg py-2.5 px-3 text-sm cursor-not-allowed"
          />
          <p className="text-[10px] text-dark-500 mt-1">L'email principal ne peut pas être modifié</p>
        </div>
        <div>
          <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">Email de contact</label>
          <input
            type="email"
            value={contactEmail}
            onChange={e => setContactEmail(e.target.value)}
            placeholder="ex: contact@domaine.com"
            className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600 placeholder-dark-500"
          />
          <p className="text-[10px] text-dark-500 mt-1">Affiché aux autres membres de l'équipe</p>
        </div>
      </div>

      {/* Compétences */}
      <div className="bg-dark-800 border border-dark-600/60 rounded-2xl p-6 mb-6">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-dark-400 mb-4">Compétences</h2>
        <div className="flex flex-wrap gap-2 mb-3">
          {skills.map(skill => (
            <span key={skill} className="flex items-center gap-1.5 bg-brand-600/15 text-brand-400 text-xs px-2.5 py-1 rounded-lg font-medium">
              {skill}
              <button onClick={() => removeSkill(skill)} className="text-brand-500 hover:text-red-400 transition-colors ml-0.5">
                <i className="fa-solid fa-xmark text-[10px]"></i>
              </button>
            </span>
          ))}
          {skills.length === 0 && (
            <p className="text-xs text-dark-500">Aucune compétence ajoutée</p>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={skillInput}
            onChange={e => setSkillInput(e.target.value)}
            onKeyDown={handleSkillKeyDown}
            placeholder="Ajouter une compétence (Entrée pour confirmer)"
            className="flex-1 bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600 placeholder-dark-500"
          />
          <button
            onClick={addSkill}
            className="px-4 py-2.5 rounded-lg bg-dark-700 border border-dark-600 text-dark-300 hover:text-white hover:border-dark-500 text-sm transition-all"
          >
            <i className="fa-solid fa-plus"></i>
          </button>
        </div>
      </div>

      {/* Actions */}
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 text-green-400 text-sm flex items-center gap-2">
          <i className="fa-solid fa-check-circle"></i>
          Profil mis à jour avec succès
        </div>
      )}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-semibold transition-all disabled:opacity-50"
        >
          {saving ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-floppy-disk"></i>}
          Enregistrer les modifications
        </button>
      </div>
    </div>
  );
}
