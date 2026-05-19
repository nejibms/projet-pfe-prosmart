import { useState, useEffect } from 'react';
import { getSettings, updateSettings } from '../services/api';
import api from '../services/api';

const Field = ({ label, name, value, onChange, type = 'text', placeholder, hint, masked }) => (
  <div>
    <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1.5 block">{label}</label>
    <input
      type={type}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={masked || placeholder}
      autoComplete="off"
      className="w-full bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600 placeholder-dark-500"
    />
    {hint && <p className="text-[10px] text-dark-500 mt-1">{hint}</p>}
  </div>
);

export default function Settings() {
  const [form, setForm] = useState({ SMTP_USER: '', SMTP_PASS: '', ADMIN_EMAIL: '', GOOGLE_SHEET_ID: '' });
  const [masked, setMasked] = useState({ SMTP_PASS_MASKED: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await getSettings();
      const data = res.data.data;
      setForm({
        SMTP_USER: data.SMTP_USER || '',
        SMTP_PASS: '',
        ADMIN_EMAIL: data.ADMIN_EMAIL || '',
        GOOGLE_SHEET_ID: data.GOOGLE_SHEET_ID || '',
      });
      setMasked({ SMTP_PASS_MASKED: data.SMTP_PASS_MASKED || '' });
    } catch (err) {
      setError('Impossible de charger les paramètres');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setSuccess(false);
    setError('');
  };

  const handleSave = async () => {
    setSaving(true);
    setSuccess(false);
    setError('');
    try {
      await updateSettings(form);
      setSuccess(true);
      setForm(prev => ({ ...prev, SMTP_PASS: '' }));
      await loadSettings();
    } catch (err) {
      setError(err.response?.data?.message || 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await api.post('/settings/test-email');
      setTestResult({ ok: true, msg: res.data.message });
    } catch (err) {
      setTestResult({ ok: false, msg: err.response?.data?.message || 'Échec du test email' });
    } finally {
      setTestLoading(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <i className="fa-solid fa-spinner fa-spin text-brand-500 text-2xl"></i>
    </div>
  );

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-syne font-bold text-2xl text-white mb-1">Paramètres</h1>
        <p className="text-sm text-dark-400">Configuration SMTP et Google Sheets pour les notifications</p>
      </div>

      {/* Section SMTP */}
      <div className="bg-dark-800 border border-dark-600 rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center">
            <i className="fa-solid fa-envelope text-blue-400"></i>
          </div>
          <div>
            <h2 className="font-semibold text-white">Configuration Email (SMTP)</h2>
            <p className="text-xs text-dark-400">Gmail utilisé pour envoyer les notifications</p>
          </div>
        </div>

        <div className="space-y-4">
          <Field
            label="Email expéditeur (SMTP_USER)"
            name="SMTP_USER"
            value={form.SMTP_USER}
            onChange={handleChange}
            placeholder="houssem2018.abidi@gmail.com"
            hint="Adresse Gmail utilisée pour envoyer les emails"
          />
          <Field
            label="App Password Gmail (SMTP_PASS)"
            name="SMTP_PASS"
            value={form.SMTP_PASS}
            onChange={handleChange}
            type="password"
            placeholder="Laisser vide pour conserver l'actuel"
            masked={masked.SMTP_PASS_MASKED ? `Actuel : ${masked.SMTP_PASS_MASKED}` : ''}
            hint="Mot de passe d'application Gmail (myaccount.google.com → Sécurité → Mots de passe des applications)"
          />
          <Field
            label="Email Admin destinataire (ADMIN_EMAIL)"
            name="ADMIN_EMAIL"
            value={form.ADMIN_EMAIL}
            onChange={handleChange}
            placeholder="nejibmoussa65@gmail.com"
            hint="Reçoit les déclarations d'incapacité soumises par les membres"
          />
        </div>

        {/* Bouton test email */}
        <div className="mt-5 pt-4 border-t border-dark-600">
          <div className="flex items-center justify-between">
            <p className="text-xs text-dark-400">Tester la configuration email actuelle</p>
            <button
              onClick={handleTestEmail}
              disabled={testLoading || !form.SMTP_USER}
              className="flex items-center gap-2 text-xs bg-blue-500/10 text-blue-400 border border-blue-500/30 px-3 py-1.5 rounded-lg hover:bg-blue-500/20 transition-colors disabled:opacity-50"
            >
              {testLoading
                ? <><i className="fa-solid fa-spinner fa-spin"></i> Envoi...</>
                : <><i className="fa-solid fa-paper-plane"></i> Envoyer email test</>}
            </button>
          </div>
          {testResult && (
            <div className={`mt-2 text-xs px-3 py-2 rounded-lg ${testResult.ok ? 'bg-brand-500/10 text-brand-400' : 'bg-red-500/10 text-red-400'}`}>
              <i className={`fa-solid ${testResult.ok ? 'fa-circle-check' : 'fa-circle-xmark'} mr-1`}></i>
              {testResult.msg}
            </div>
          )}
        </div>
      </div>

      {/* Section Google Sheets */}
      <div className="bg-dark-800 border border-dark-600 rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-brand-500/10 flex items-center justify-center">
            <i className="fa-solid fa-table text-brand-500"></i>
          </div>
          <div>
            <h2 className="font-semibold text-white">Google Sheets (Log des emails)</h2>
            <p className="text-xs text-dark-400">Chaque email envoyé est loggé dans le sheet</p>
          </div>
        </div>

        <div className="space-y-4">
          <Field
            label="Google Sheet ID"
            name="GOOGLE_SHEET_ID"
            value={form.GOOGLE_SHEET_ID}
            onChange={handleChange}
            placeholder="1dtIjjRe42vP_sDwT_B4CCq3OB-EZ0I592_QJVw7SUGk"
            hint="Extrait de l'URL : docs.google.com/spreadsheets/d/[ID]/edit"
          />
        </div>

        <div className="mt-4 p-3 bg-dark-700 rounded-lg border border-dark-600">
          <p className="text-[11px] text-dark-400 leading-relaxed">
            <i className="fa-solid fa-circle-info text-brand-500 mr-1"></i>
            Le fichier <code className="text-brand-400">google-credentials.json</code> doit être placé dans{' '}
            <code className="text-brand-400">backend/config/</code> et partagé avec{' '}
            <code className="text-brand-400">prosmart-sheets@modified-tome-481914-b3.iam.gserviceaccount.com</code>
          </p>
        </div>
      </div>

      {/* Feedback */}
      {success && (
        <div className="mb-4 flex items-center gap-2 text-sm text-brand-400 bg-brand-500/10 border border-brand-500/20 px-4 py-3 rounded-xl">
          <i className="fa-solid fa-circle-check"></i>
          Paramètres sauvegardés avec succès
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-center gap-2 text-sm text-red-400 bg-red-500/10 border border-red-500/20 px-4 py-3 rounded-xl">
          <i className="fa-solid fa-circle-xmark"></i>
          {error}
        </div>
      )}

      {/* Bouton Sauvegarder */}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-dark-900 font-semibold text-sm px-6 py-2.5 rounded-lg transition-colors disabled:opacity-50"
        >
          {saving
            ? <><i className="fa-solid fa-spinner fa-spin"></i> Sauvegarde...</>
            : <><i className="fa-solid fa-floppy-disk"></i> Sauvegarder</>}
        </button>
      </div>
    </div>
  );
}
