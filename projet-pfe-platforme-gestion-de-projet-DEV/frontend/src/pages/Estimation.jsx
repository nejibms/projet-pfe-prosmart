import { useState, useEffect } from 'react';
import { getProjects, getDelayPrediction } from '../services/api';

const riskConfig = {
  LOW:    { label: 'Faible',  color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/30',  bar: 'bg-green-500',  icon: 'fa-circle-check' },
  MEDIUM: { label: 'Moyen',   color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', bar: 'bg-yellow-500', icon: 'fa-triangle-exclamation' },
  HIGH:   { label: 'Élevé',   color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30',    bar: 'bg-red-500',    icon: 'fa-circle-exclamation' },
};

const StatCard = ({ icon, iconBg, iconColor, label, value, sub }) => (
  <div className="bg-gradient-to-br from-dark-800 to-dark-700 border border-dark-600 rounded-xl p-5">
    <div className="flex items-center gap-3 mb-3">
      <div className={`w-9 h-9 rounded-lg ${iconBg} flex items-center justify-center`}>
        <i className={`fa-solid ${icon} ${iconColor} text-sm`}></i>
      </div>
      <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">{label}</span>
    </div>
    <div className="text-2xl font-syne font-bold text-white">{value}</div>
    {sub && <div className="text-xs text-dark-400 mt-1">{sub}</div>}
  </div>
);

export default function Estimation() {
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // projectId passé en paramètre évite le bug de stale closure sur selectedId
  const handleAnalyse = async (projectId) => {
    const id = projectId || selectedId;
    if (!id) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const { data } = await getDelayPrediction(id);
      if (data.success) setResult(data.data);
      else setError('Erreur lors du calcul');
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message;
      if (status === 403) setError('Accès refusé — rôle insuffisant');
      else if (status === 404) setError('Projet introuvable');
      else if (status === 400) setError(msg || 'Dates de projet manquantes');
      else if (status === 401) setError('Non authentifié — veuillez vous reconnecter');
      else if (!err.response) setError('Impossible de joindre le serveur — redémarrez le backend');
      else setError(msg || `Erreur ${status}`);
    } finally {
      setLoading(false);
    }
  };

  const handleProjectChange = (e) => {
    const newId = e.target.value;
    setSelectedId(newId);
    setResult(null);
    if (newId) handleAnalyse(newId); // passe l'ID directement, sans attendre le re-render
  };

  useEffect(() => {
    getProjects()
      .then(({ data }) => {
        if (data.data?.length > 0) {
          setProjects(data.data);
          const firstProjectId = data.data[0]._id;
          setSelectedId(firstProjectId);
          handleAnalyse(firstProjectId); // passe l'ID directement
        }
      })
      .catch(() => {});
  }, []);

  const risk = result ? riskConfig[result.riskLevel] : null;

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-syne font-bold text-2xl text-white">
            <i className="fa-solid fa-brain text-brand-500 mr-3"></i>Prédiction des Retards
          </h1>
          <p className="text-sm text-dark-400 mt-1">
            Module IA 5.2 — Détection automatique et estimation intelligente
          </p>
        </div>
      </div>

      {/* Sélection projet + bouton */}
      <div className="bg-dark-800 border border-dark-600 rounded-xl p-5 mb-6">
        <label className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-2 block">
          Sélectionner un projet
        </label>
        <div className="flex gap-3 items-center">
          <select
            value={selectedId}
            onChange={handleProjectChange}
            className="flex-1 bg-dark-700 border border-dark-600 text-white rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-brand-600"
          >
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>
          {loading && (
            <div className="flex items-center gap-2 text-brand-500 text-sm">
              <i className="fa-solid fa-spinner fa-spin"></i>Analyse en cours...
            </div>
          )}
        </div>
        {error && (
          <p className="text-red-400 text-xs mt-2"><i className="fa-solid fa-triangle-exclamation mr-1"></i>{error}</p>
        )}
      </div>

      {/* Résultats */}
      {result && (
        <div className="space-y-5">

          {/* Bannière risque */}
          <div className={`rounded-xl border ${risk.border} ${risk.bg} p-5 flex items-center gap-4`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl ${risk.bg} border ${risk.border}`}>
              <i className={`fa-solid ${risk.icon} ${risk.color}`}></i>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-1">
                <h2 className="font-syne font-bold text-white text-lg">{result.projectName}</h2>
                <span className={`text-xs font-bold px-3 py-1 rounded-full border ${risk.border} ${risk.bg} ${risk.color}`}>
                  RISK {result.riskLevel}
                </span>
              </div>
              <p className={`text-sm ${risk.color}`}>
                {result.riskLevel === 'HIGH'
                  ? `Retard critique de ${result.delay}% — Action immédiate requise`
                  : result.riskLevel === 'MEDIUM'
                  ? `Léger retard de ${result.delay}% — Surveillance recommandée`
                  : 'Projet sur la bonne voie — Aucun retard détecté'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-syne font-bold text-white">{result.totalEstimatedDuration}j</div>
              <div className="text-xs text-dark-400">durée estimée totale</div>
            </div>
          </div>

          {/* Stats cards */}
          <div className="grid grid-cols-4 gap-4">
            <StatCard
              icon="fa-calendar-days" iconBg="bg-blue-500/10" iconColor="text-blue-400"
              label="Jours passés / Total" value={`${result.passedDays} / ${result.totalDays}`}
              sub={`${result.daysLeft} jours restants avant deadline`}
            />
            <StatCard
              icon="fa-list-check" iconBg="bg-brand-600/10" iconColor="text-brand-500"
              label="Tâches terminées" value={`${result.doneTasks} / ${result.totalTasks}`}
              sub={`${result.inprogressTasks} en cours · ${result.blockedTasks} bloquée${result.blockedTasks !== 1 ? 's' : ''}`}
            />
            <StatCard
              icon="fa-gauge-high" iconBg="bg-purple-500/10" iconColor="text-purple-400"
              label="Vélocité" value={`${result.velocity} t/j`}
              sub={result.velocity === 0 ? 'Aucune tâche terminée encore' : 'tâches terminées / jour'}
            />
            <StatCard
              icon="fa-hourglass-half" iconBg="bg-yellow-500/10" iconColor="text-yellow-400"
              label="Jours restants estimés" value={`~${result.estimatedDaysToFinish}j`}
              sub={result.velocity === 0 ? 'Basé sur délai calendaire' : 'basé sur la vélocité actuelle'}
            />
          </div>

          {/* Comparaison progression */}
          <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
            <h3 className="font-syne font-bold text-white text-base mb-5">
              <i className="fa-solid fa-chart-bar text-brand-500 mr-2"></i>Comparaison Progression
            </h3>
            <div className="space-y-5">
              {/* Progression attendue */}
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-dark-400 font-medium">
                    <i className="fa-solid fa-clock mr-2 text-blue-400"></i>Progression attendue
                    <span className="ml-2 text-xs text-dark-500 font-mono">
                      ({result.passedDays}j / {result.totalDays}j) × 100
                    </span>
                  </span>
                  <span className="text-blue-400 font-bold">{result.expectedProgress}%</span>
                </div>
                <div className="h-3 bg-dark-600 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full transition-all duration-1000"
                    style={{ width: `${result.expectedProgress}%` }}></div>
                </div>
              </div>

              {/* Progression réelle (pondérée) */}
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-dark-400 font-medium">
                    <i className="fa-solid fa-check-circle mr-2 text-brand-500"></i>Progression réelle
                    <span className="ml-2 text-xs text-dark-500 font-mono">
                      ({result.doneTasks} terminées + {result.weightedInprogress} eq. en cours) / {result.totalTasks}
                    </span>
                  </span>
                  <span className="text-brand-500 font-bold">{result.actualProgress}%</span>
                </div>
                <div className="h-3 bg-dark-600 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-1000 ${risk.bar}`}
                    style={{ width: `${result.actualProgress}%` }}></div>
                </div>
                {result.blockedTasks > 0 && (
                  <p className="text-[11px] text-red-400 mt-1.5 flex items-center gap-1">
                    <i className="fa-solid fa-lock text-[9px]"></i>
                    {result.blockedTasks} tâche{result.blockedTasks > 1 ? 's' : ''} bloquée{result.blockedTasks > 1 ? 's' : ''} — impact négatif sur le risque
                  </p>
                )}
              </div>

              {/* Retard */}
              <div className={`rounded-lg border ${risk.border} ${risk.bg} px-4 py-3 flex items-center justify-between`}>
                <span className="text-sm font-semibold text-white">
                  <i className={`fa-solid fa-triangle-exclamation ${risk.color} mr-2`}></i>
                  Retard = Attendu − Réel
                  <span className="ml-2 text-xs text-dark-400 font-mono">
                    {result.expectedProgress}% − {result.actualProgress}%
                  </span>
                </span>
                <span className={`text-xl font-syne font-bold ${risk.color}`}>
                  {result.delay > 0 ? '+' : ''}{result.delay}%
                </span>
              </div>
            </div>
          </div>

          {/* Calcul détaillé */}
          <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
            <h3 className="font-syne font-bold text-white text-base mb-4">
              <i className="fa-solid fa-calculator text-brand-500 mr-2"></i>Calcul Détaillé (PFE 5.2)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  label: 'Progression pondérée',
                  formula: `${result.doneTasks} terminées + ${result.weightedInprogress} en cours`,
                  result: `= ${result.actualProgress}% réel`
                },
                {
                  label: 'Vélocité (tâches/jour)',
                  formula: `${result.doneTasks} tâches / ${result.passedDays} jours`,
                  result: `= ${result.velocity} t/j`
                },
                {
                  label: 'Jours estimés restants',
                  formula: result.velocity > 0
                    ? `(${result.totalTasks} − ${result.doneTasks} − ${result.weightedInprogress}) / ${result.velocity}`
                    : `délai calendaire restant`,
                  result: `≈ ${result.estimatedDaysToFinish} jours`
                },
                {
                  label: 'Durée totale estimée',
                  formula: `${result.passedDays} jours passés + ${result.estimatedDaysToFinish}`,
                  result: `≈ ${result.totalEstimatedDuration} jours`
                },
              ].map((c) => (
                <div key={c.label} className="bg-dark-700 border border-dark-600 rounded-lg px-4 py-3">
                  <div className="text-xs text-dark-400 mb-1">{c.label}</div>
                  <div className="font-mono text-sm text-white">{c.formula}</div>
                  <div className={`font-mono text-sm font-bold mt-1 ${risk.color}`}>{c.result}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Suggestions IA */}
          <div className="bg-dark-800 border border-dark-600 rounded-xl p-5">
            <h3 className="font-syne font-bold text-white text-base mb-4">
              <i className="fa-solid fa-lightbulb text-brand-500 mr-2"></i>Suggestions Automatiques IA
            </h3>
            <div className="space-y-2">
              {result.suggestions.map((s, i) => (
                <div key={i} className={`flex items-center gap-3 px-4 py-3 rounded-lg border ${risk.border} ${risk.bg}`}>
                  <i className={`fa-solid fa-arrow-right ${risk.color} text-xs flex-shrink-0`}></i>
                  <span className="text-sm text-white">{s}</span>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* État vide */}
      {!result && !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mb-4">
            <i className="fa-solid fa-brain text-brand-500 text-2xl"></i>
          </div>
          <h3 className="font-syne font-bold text-white text-lg mb-2">Module Prédiction IA</h3>
          <p className="text-dark-400 text-sm max-w-sm">
            Sélectionnez un projet et cliquez sur <strong className="text-brand-500">Analyser</strong> pour calculer la probabilité de retard et estimer la durée réelle.
          </p>
        </div>
      )}
    </div>
  );
}
