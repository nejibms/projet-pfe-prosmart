const computeDuration = ({ complexity = 3, nb_deps = 0 }) => {
  const comp = Number(complexity) || 3;
  const deps = Number(nb_deps) || 0;
  return Math.max(1, Math.round((8 + comp * 4 + deps * 2) * 10) / 10);
};

const computeRisk = ({ progress = 0, team_load = 50, deps = 0, history_delays = 0 }) => {
  const A = Math.min(100, Math.max(0, Number(progress) || 0));
  const C = Math.min(100, Math.max(0, Number(team_load) || 0));
  const D = Math.min(1, Math.max(0, Number(deps) || 0));
  const H = Math.min(100, Math.max(0, Number(history_delays) || 0));

  const riskScore = Math.min(
    100,
    Math.max(0, +(0.35 * (100 - A) + 0.30 * C + 0.20 * (D * 100) + 0.15 * H).toFixed(1))
  );

  return {
    riskScore,
    delayProbability: `${riskScore}%`,
    earlyAlerts: [
      riskScore >= 60 ? 'Risque eleve de retard' : riskScore >= 30 ? 'Risque moyen a surveiller' : 'Risque faible'
    ]
  };
};

const computeReassignment = ({ current_members = [] }) => {
  const ranked = current_members
    .map((member) => {
      const workload = Math.min(100, Math.max(0, Number(member.workload) || 0));
      const is_overloaded = workload >= 80;
      const availability = 100 - workload;
      const score = is_overloaded
        ? Math.round(availability * 0.3 * 10) / 10
        : Math.round(availability * 0.7 * 10) / 10;
      return {
        id: member.id || '',
        name: member.name || 'Membre',
        role: member.role || '',
        workload,
        availability,
        active_tasks: member.activeTasks || 0,
        score,
        is_overloaded
      };
    })
    .sort((a, b) => b.score - a.score);

  return {
    rankedSuggestions: ranked.slice(0, 3),
    overloadDetected: ranked.some((m) => m.is_overloaded)
  };
};

module.exports = {
  computeDuration,
  computeRisk,
  computeReassignment
};
