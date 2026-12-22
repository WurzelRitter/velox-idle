function createFreshState(keepMeta = null) {
  const skills = keepMeta && keepMeta.skills ? { ...keepMeta.skills } : {};
  return {
    schemaVersion: 7,
    commits: 0,
    runCommits: 0,
    lifetimeCommits: keepMeta ? keepMeta.lifetimeCommits : 0,
    stars: keepMeta ? keepMeta.stars : 0,
    totalStars: keepMeta ? (keepMeta.totalStars ?? keepMeta.stars ?? 0) : 0,
    releaseCount: keepMeta ? keepMeta.releaseCount : 0,
    eventsTriggered: keepMeta ? keepMeta.eventsTriggered : 0,
    hacksDefended: keepMeta ? keepMeta.hacksDefended : 0,
    offlineReturns: keepMeta ? keepMeta.offlineReturns : 0,
    achievements: keepMeta ? [...keepMeta.achievements] : [],
    skills,
    researchPoints: keepMeta ? (keepMeta.researchPoints || 0) : 0,
    researchLevels: keepMeta && keepMeta.researchLevels ? { ...keepMeta.researchLevels } : {},
    operationPoints: keepMeta ? (keepMeta.operationPoints || 0) : 0,
    completedOperations: keepMeta && Array.isArray(keepMeta.completedOperations) ? [...keepMeta.completedOperations] : [],
    operationLevels: keepMeta && keepMeta.operationLevels ? { ...keepMeta.operationLevels } : {},
    clickPower: 1,
    globalMult: 1,
    lastTick: Date.now(),
    generators: defs.generators.map(d => {
      let startCount = 0;
      for (const sDef of defs.skills) {
        const eff = sDef.effect;
        if (eff && eff.type === 'headstart_gen' && eff.target === d.id) {
          startCount += (skills[sDef.id] || 0) * Number(eff.perLevel || 0);
        }
      }
      return { ...d, count: startCount, progress: 0, upMult: 1 };
    }),
    upgrades: defs.upgrades.map(u => ({ ...u, bought: false })),
  };
}

function mergeStateWithDefs(loaded) {
  const skillMap = {};
  for (const sDef of defs.skills) {
    skillMap[sDef.id] = Math.floor(sanitizeNumber(loaded.skills?.[sDef.id], 0, 0, sDef.maxLevel));
  }
  loaded.skills = skillMap;

  const researchMap = {};
  for (const def of defs.research) {
    researchMap[def.id] = Math.floor(sanitizeNumber(loaded.researchLevels?.[def.id], 0, 0, def.maxLevel));
  }
  loaded.researchLevels = researchMap;
  loaded.researchPoints = Math.floor(sanitizeNumber(loaded.researchPoints, 0, 0, 100000));
  loaded.operationPoints = Math.floor(sanitizeNumber(loaded.operationPoints, 0, 0, 100000));
  const knownOperations = new Set((defs.operations?.milestones || []).map(item => item.id));
  loaded.completedOperations = Array.isArray(loaded.completedOperations) ? [...new Set(loaded.completedOperations.filter(id => knownOperations.has(id)))] : [];
  const operationLevels = {};
  for (const directive of defs.operations?.directives || []) operationLevels[directive.id] = Math.floor(sanitizeNumber(loaded.operationLevels?.[directive.id], 0, 0, directive.maxLevel));
  loaded.operationLevels = operationLevels;

  const oldGens = Array.isArray(loaded.generators) ? loaded.generators : [];
  const hasMatchingGenId = defs.generators.some(d => oldGens.some(x => x && x.id === d.id));
  loaded.generators = defs.generators.map((d, idx) => {
    const old =
      oldGens.find(x => x && x.id === d.id) ||
      (!hasMatchingGenId && oldGens.length === defs.generators.length ? oldGens[idx] : null);
    return {
      ...d,
      count: old ? Math.floor(sanitizeNumber(old.count, 0, 0, 1e9)) : 0,
      progress: old ? sanitizeNumber(old.progress, 0, 0, 0.999) : 0,
      upMult: old ? sanitizeNumber(old.upMult, 1, 1, 1e9) : 1,
    };
  });

  const oldUps = Array.isArray(loaded.upgrades) ? loaded.upgrades : [];
  loaded.upgrades = defs.upgrades.map(u => {
    const old = oldUps.find(x => x && x.id === u.id);
    return { ...u, bought: Boolean(old && old.bought) };
  });
}

