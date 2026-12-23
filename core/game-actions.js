function setRightTab(tab) {
  rightTab = tab;
  document.getElementById('tab-infra').classList.toggle('active', tab === 'infra');
  document.getElementById('tab-skills').classList.toggle('active', tab === 'skills');
  document.getElementById('tab-research').classList.toggle('active', tab === 'research');
  document.getElementById('tab-operations').classList.toggle('active', tab === 'operations');
  document.getElementById('tab-ach').classList.toggle('active', tab === 'ach');
  document.getElementById('buy-mode-group').classList.toggle('hidden', tab !== 'infra');
  document.getElementById('generators-list').classList.toggle('hidden', tab !== 'infra');
  document.getElementById('skills-panel').classList.toggle('hidden', tab !== 'skills');
  document.getElementById('research-panel').classList.toggle('hidden', tab !== 'research');
  document.getElementById('operations-panel').classList.toggle('hidden', tab !== 'operations');
  document.getElementById('achievements-panel').classList.toggle('hidden', tab !== 'ach');
  if (tab === 'skills') renderSkills();
  if (tab === 'research') renderResearch();
  if (tab === 'operations') renderOperations();
  if (tab === 'ach') renderAchievements();
}

function evalRule(rule, s) {
  if (!rule) return false;
  const left = rule.metric === 'genCount'
    ? (s.generators.find(g => g.id === rule.target)?.count || 0)
    : Number(s[rule.metric] || 0);
  const right = Number(rule.value);
  if (rule.op === '>=') return left >= right;
  if (rule.op === '>') return left > right;
  if (rule.op === '==') return left === right;
  return false;
}

function getOperationMetric(metric, targetId = null) {
  if (metric === 'researchLevels') {
    return Object.values(state.researchLevels || {}).reduce((sum, level) => sum + Number(level || 0), 0);
  }
  if (metric === 'genCount') {
    return Number(state.generators.find(gen => gen.id === targetId)?.count || 0);
  }
  return Number(state[metric] || 0);
}

function evaluateOperations() {
  if (!state || !Array.isArray(state.completedOperations)) return;
  let changed = false;
  const newlyCompleted = [];
  for (const op of defs.operations?.milestones || []) {
    if (state.completedOperations.includes(op.id)) continue;
    if (op.requires && !state.completedOperations.includes(op.requires)) continue;
    if (getOperationMetric(op.metric, op.targetId) < op.target) continue;
    state.completedOperations.push(op.id);
    state.operationPoints += op.reward;
    newlyCompleted.push(op);
    showToast(`Etappe abgeschlossen: ${op.name} (+${op.reward} Intel)`, 'amber');
    changed = true;
  }
  if (changed) {
    const unlocked = (defs.operations?.directives || [])
      .filter(d => d.requires && newlyCompleted.some(op => op.id === d.requires));
    for (const directive of unlocked) {
      showToast(`Neues Protokoll freigeschaltet: ${directive.name}`, 'amber');
    }
    playSfx('achievement');
    if (rightTab === 'operations') renderOperations();
    saveGame();
  }
}

function buyDirective(id) {
  const d = defs.operations?.directives?.find(item => item.id === id);
  if (!d) return;
  if (d.requires && !state.completedOperations.includes(d.requires)) return;
  const level = getOperationLevel(id);
  if (level >= d.maxLevel) return;
  const cost = d.cost + level * d.costStep;
  if (state.operationPoints < cost) return;
  state.operationPoints -= cost;
  state.operationLevels[id] = level + 1;
  playSfx('milestone');
  showToast(`Protokoll aktiviert: ${d.name} · Lvl ${level + 1}`, 'amber');
  renderOperations();
  updateUI();
  saveGame();
}

function evaluateAchievements() {
  let unlockedNew = false;
  for (const def of defs.achievements) {
    if (!state.achievements.includes(def.id) && evalRule(def.rule, state)) {
      state.achievements.push(def.id);
      unlockedNew = true;
      showToast(`Achievement: ${def.name}`, 'amber');
    }
  }
  if (unlockedNew) {
    playSfx('achievement');
    renderAchievements();
  }
}

function manualClick(e) {
  const gain = state.clickPower * state.globalMult * (1 + getResearchEffectSum('production_mult') + getResearchEffectSum('click_mult') + getOperationEffectSum('production_mult') + getOperationEffectSum('click_mult')) * getStarMult() * getAchievementMult() * getEventMult() * getPenaltyMult();
  state.commits += gain;
  state.runCommits += gain;
  state.lifetimeCommits += gain;
  playSfx('click');

  commitIdx = (commitIdx + 1) % COMMIT_MSGS.length;
  document.getElementById('commit-msg').textContent = COMMIT_MSGS[commitIdx];

  const el = document.createElement('div');
  el.className = 'float-num mono tabular';
  el.textContent = `+${formatNum(gain)}`;
  el.style.left = `${(e?.clientX || 240) + (Math.random() * 20 - 10)}px`;
  el.style.top = `${(e?.clientY || 240) - 12}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 750);

  evaluateAchievements();
  evaluateOperations();
  updateUI();
}

function buyGenerator(id) {
  const gen = state.generators.find(g => g.id === id);
  if (!gen) return;
  const info = getGenPurchaseInfo(gen);
  if (!info.canBuy) return;
  const prevMult = getMilestoneMult(gen.count);
  state.commits -= info.cost;
  gen.count += info.amount;
  if (getMilestoneMult(gen.count) > prevMult) {
    playSfx('milestone');
    showToast(`Meilenstein erreicht: ${gen.name} (×${getMilestoneMult(gen.count)})`, 'amber');
  } else {
    playSfx('buy');
  }
  evaluateAchievements();
  renderGenerators();
  updateUI();
  saveGame();
}

function buyUpgrade(id) {
  const up = state.upgrades.find(u => u.id === id);
  if (!up || up.bought || state.commits < up.cost) return;
  state.commits -= up.cost;
  up.bought = true;
  if (up.type === 'click') state.clickPower *= up.mult;
  if (up.type === 'global') state.globalMult *= up.mult;
  if (up.type === 'gen') {
    const g = state.generators.find(x => x.id === up.target);
    if (g) g.upMult *= up.mult;
  }
  playSfx('buy');
  showToast(`Upgrade aktiv: ${up.name}`);
  renderUpgrades();
  renderGenerators();
  updateUI();
  saveGame();
}

function buySkill(id) {
  const def = defs.skills.find(s => s.id === id);
  if (!def) return;
  const lvl = getSkillLevel(id);
  if (lvl >= def.maxLevel) return;
  const cost = getSkillCost(def);
  if (state.stars < cost) return;
  state.stars -= cost;
  state.skills[id] = lvl + 1;

  if (def.effect?.type === 'headstart_gen') {
    const g = state.generators.find(x => x.id === def.effect.target);
    if (g) g.count += Number(def.effect.perLevel || 0);
  }

  playSfx('milestone');
  showToast(`Skill verbessert: ${def.name} (Lvl ${lvl + 1})`, 'amber');
  renderSkills();
  renderGenerators();
  updateUI();
  saveGame();
}

function buyResearch(id) {
  const def = defs.research.find(item => item.id === id);
  if (!def) return;
  const level = getResearchLevel(id);
  if (level >= def.maxLevel) return;
  const cost = getResearchCost(def);
  if (state.researchPoints < cost) return;
  state.researchPoints -= cost;
  state.researchLevels[id] = level + 1;
  playSfx('milestone');
  showToast(`Forschung abgeschlossen: ${def.name} · Lvl ${level + 1}`, 'amber');
  renderResearch();
  evaluateOperations();
  updateUI();
  saveGame();
}

function triggerEvent() {
  if (!pendingEvent) return;
  state.eventsTriggered += 1;
  if (pendingEvent.kind === 'bounty') {
    state.commits += pendingEvent.bonus;
    state.runCommits += pendingEvent.bonus;
    state.lifetimeCommits += pendingEvent.bonus;
    playSfx('milestone');
    showToast(`Hotfix-Bounty: +${formatNum(pendingEvent.bonus)} Commits`);
  } else {
    activeEvent = { kind: 'boost', mult: pendingEvent.mult, endsAt: Date.now() + pendingEvent.durationSec * 1000 };
    playSfx('buy');
    showToast(`PR Merge Boost ×${pendingEvent.mult} aktiv`, 'amber');
  }
  pulseBanner('event-banner', 'fx-success');
  pendingEvent = null;
  nextEventAt = Date.now() + 75000;
  document.getElementById('event-banner').classList.add('hidden');
  evaluateAchievements();
  updateUI();
  saveGame();
}

function winHack() {
  if (hackResolved) return;
  hackResolved = true;
  const reward = Math.max(50, getTotalCps() * 14 * (1 + getResearchEffectSum('hack_reward_mult')));
  state.commits += reward;
  state.runCommits += reward;
  state.lifetimeCommits += reward;
  state.hacksDefended += 1;
  activeHack = null;
  nextHackAt = Date.now() + 105000;
  pulseBanner('hack-banner', 'fx-success');
  document.getElementById('hack-banner').classList.add('hidden');
  playSfx('hack-win');
  showToast(`Angriff abgewehrt! +${formatNum(reward)} Commits`);
  evaluateAchievements();
  updateUI();
  saveGame();
}

function defendHack() {
  if (!activeHack || activeHack.type !== 'click' || hackResolved) return;
  activeHack.clicksDone += 1;
  playSfx('click');
  if (activeHack.clicksDone >= activeHack.clicksNeeded) {
    winHack();
    return;
  }
  updateHackUI();
}

function pickHackChoice(idx) {
  if (!activeHack || activeHack.type !== 'choice' || hackResolved) return;
  document.querySelectorAll('.hack-choice-btn').forEach(b => { b.disabled = true; });
  const opt = activeHack.options[idx];
  if (opt && opt.ok) winHack();
  else failHack('Falsche Maßnahme!');
}

function failHack(reason = 'Zeit abgelaufen!') {
  if (!activeHack || hackResolved) return;
  hackResolved = true;
  activeHack = null;
  nextHackAt = Date.now() + 95000;
  pulseBanner('hack-banner', 'fx-fail');
  document.getElementById('hack-banner').classList.add('hidden');
  if (penalties.length < 6) penalties.push(Date.now() + PENALTY_DURATION_MS);
  playSfx('hack-fail');
  showToast(`Hack fehlgeschlagen: ${reason}`, 'danger');
  updateUI();
  saveGame();
}

function updateHackUI() {
  if (!activeHack) return;
  const remMs = Math.max(0, activeHack.endsAt - Date.now());
  const pct = Math.max(0, Math.min(100, (remMs / activeHack.totalMs) * 100));
  document.getElementById('hack-timer').textContent = `${(remMs / 1000).toFixed(1)}s`;
  document.getElementById('hack-bar-fill').style.width = `${pct}%`;
  if (activeHack.type === 'click') {
    document.getElementById('hack-btn').textContent = `Patch (${activeHack.clicksDone}/${activeHack.clicksNeeded})`;
  }
}

function openConfirmModal({ title, desc, stats = [], confirmLabel, variant = 'amber', onConfirm }) {
  modalMode = 'confirm';
  pendingConfirmAction = onConfirm;

  const modal = document.getElementById('save-modal');
  const titleEl = document.getElementById('save-modal-title');
  const descEl = document.getElementById('save-modal-desc');
  const metaEl = document.getElementById('save-modal-meta');
  const areaEl = document.getElementById('save-modal-area');
  const statusEl = document.getElementById('save-modal-status');
  const cancelBtn = document.getElementById('save-modal-cancel');
  const primaryBtn = document.getElementById('save-modal-primary');

  titleEl.textContent = title;
  descEl.textContent = desc;
  statusEl.textContent = '';

  if (stats.length) {
    metaEl.classList.remove('hidden');
    metaEl.innerHTML = stats.map(s => `
      <div class="modal-stat">
        <span>${s.label}</span>
        <strong style="color:${s.color || '#f4f4f5'}">${s.value}</strong>
      </div>
    `).join('');
  } else {
    metaEl.classList.add('hidden');
    metaEl.innerHTML = '';
  }

  areaEl.classList.add('hidden');
  cancelBtn.classList.remove('hidden');

  primaryBtn.textContent = confirmLabel;
  primaryBtn.className = variant === 'danger'
    ? 'buy-btn danger-solid mono'
    : 'buy-btn amber ready mono';

  modal.classList.remove('hidden');
}

function doPrestige() {
  const pending = getPendingStars();
  if (pending <= 0) return;
  const nextVer = getVersionLabel(state.releaseCount + 1);
  const bonusPct = Math.round(pending * STAR_BONUS_PER_STAR * 100);

  openConfirmModal({
    title: `Major Release ${nextVer}`,
    desc: 'Commits, Generatoren und Upgrades werden für das neue Release zurückgesetzt. Stars, Skilltree, Forschung und Achievements bleiben erhalten.',
    stats: [
      { label: 'Neue Stars', value: `+${pending} ★`, color: '#fcd34d' },
      { label: 'Forschungspunkte', value: `+${getPendingResearchPoints()} RP`, color: '#6ee7b7' },
      { label: 'Forschungsstand', value: `${state.researchPoints} RP verfügbar`, color: '#a1a1aa' },
      { label: 'Zusatz-Bonus', value: `+${bonusPct}%`, color: '#34d399' },
    ],
    confirmLabel: 'Release veröffentlichen',
    variant: 'amber',
    onConfirm: () => {
      activeEvent = null;
      pendingEvent = null;
      activeHack = null;
      hackResolved = false;
      penalties = [];
      nextEventAt = Date.now() + 45000;
      nextHackAt = Date.now() + 85000;
      state = createFreshState({
        lifetimeCommits: state.lifetimeCommits,
        stars: state.stars + pending,
        totalStars: state.totalStars + pending,
        researchPoints: state.researchPoints + getPendingResearchPoints(),
        researchLevels: state.researchLevels,
        releaseCount: state.releaseCount + 1,
        eventsTriggered: state.eventsTriggered,
        hacksDefended: state.hacksDefended,
        offlineReturns: state.offlineReturns,
        achievements: state.achievements,
        skills: state.skills,
        operationPoints: state.operationPoints,
        completedOperations: state.completedOperations,
        operationLevels: state.operationLevels,
      });
      clearDomCache(true);
      playSfx('milestone');
      showToast(`Release ${nextVer} veröffentlicht (+${pending} ★)`, 'amber');
      evaluateAchievements();
      renderUpgrades();
      renderGenerators();
      renderSkills();
      renderResearch();
      renderAchievements();
      updateUI();
      saveGame();
    },
  });
}

function setBuyMode(mode) {
  buyMode = mode;
  [1, 10, 25, 'max'].forEach(m => {
    const el = document.getElementById(`mode-${m}`);
    if (el) el.classList.toggle('active', mode === m);
  });
  renderGenerators();
}

function openSaveModal(mode) {
  modalMode = mode;
  pendingConfirmAction = null;

  const modal = document.getElementById('save-modal');
  const title = document.getElementById('save-modal-title');
  const desc = document.getElementById('save-modal-desc');
  const meta = document.getElementById('save-modal-meta');
  const area = document.getElementById('save-modal-area');
  const status = document.getElementById('save-modal-status');
  const cancelBtn = document.getElementById('save-modal-cancel');
  const primary = document.getElementById('save-modal-primary');

  status.style.color = '#34d399';
  status.textContent = '';
  meta.classList.add('hidden');
  meta.innerHTML = '';
  area.classList.remove('hidden');
  cancelBtn.classList.add('hidden');
  primary.className = 'buy-btn ready mono';

  if (mode === 'export') {
    title.textContent = 'Spielstand Export';
    desc.textContent = 'Kopiere diesen Code (lokal, ohne Server-Übertragung), um deinen Fortschritt zu sichern.';
    area.value = encodeSave({ ...state, penalties, runtime: getRuntimeSnapshot() });
    area.readOnly = true;
    primary.textContent = 'Kopieren';
  } else {
    title.textContent = 'Spielstand Import';
    desc.textContent = 'Füge einen exportierten Code ein und überschreibe deinen aktuellen lokalen Spielstand.';
    area.value = '';
    area.readOnly = false;
    primary.textContent = 'Importieren';
  }
  modal.classList.remove('hidden');
}

function closeSaveModal() {
  pendingConfirmAction = null;
  document.getElementById('save-modal').classList.add('hidden');
}

async function submitSaveModal() {
  if (modalMode === 'confirm') {
    const fn = pendingConfirmAction;
    closeSaveModal();
    if (typeof fn === 'function') fn();
    return;
  }

  const area = document.getElementById('save-modal-area');
  const status = document.getElementById('save-modal-status');
  if (modalMode === 'export') {
    try {
      await navigator.clipboard.writeText(area.value);
      status.style.color = '#34d399';
      status.textContent = 'In Zwischenablage kopiert.';
    } catch {
      area.select();
      status.style.color = '#34d399';
      status.textContent = 'Code markiert – mit Strg+C kopieren.';
    }
    return;
  }

  const previousState = state;
  const previousPenalties = [...penalties];
  const previousRuntime = getRuntimeSnapshot();
  let previousRaw = null;
  let previousOldRaw = null;
  let storageSnapshotTaken = false;

  try {
    const encoded = area.value.trim();
    if (!encoded || encoded.length > 1000000) throw new Error('Import zu groß oder leer');

    const parsed = decodeSave(encoded);
    validateImportPayload(parsed);

    previousRaw = localStorage.getItem(SAVE_KEY);
    previousOldRaw = localStorage.getItem(OLD_SAVE_KEY);
    storageSnapshotTaken = true;

    localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
    const importedState = loadGame();
    if (!importedState || !Array.isArray(importedState.generators) || importedState.generators.length !== defs.generators.length) {
      throw new Error('Spielstand konnte nicht normalisiert werden');
    }
    mergeStateWithDefs(importedState);

    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...importedState, penalties, runtime: getRuntimeSnapshot() }));
    state = importedState;

    clearDomCache(true);
    evaluateAchievements();
    renderUpgrades();
    renderGenerators();
    renderSkills();
    renderAchievements();
    updateUI();
    renderRestoredRuntime();
    status.style.color = '#34d399';
    status.textContent = 'Spielstand geprüft, bereinigt und importiert.';
    setTimeout(() => closeSaveModal(), 600);
  } catch (err) {
    if (storageSnapshotTaken) {
      try {
        if (previousRaw === null) localStorage.removeItem(SAVE_KEY);
        else localStorage.setItem(SAVE_KEY, previousRaw);
        if (previousOldRaw === null) localStorage.removeItem(OLD_SAVE_KEY);
        else localStorage.setItem(OLD_SAVE_KEY, previousOldRaw);
      } catch (restoreErr) {
        console.warn('Vorheriger Spielstand konnte nicht vollständig wiederhergestellt werden:', restoreErr);
      }
    }
    state = previousState;
    penalties = previousPenalties;
    restoreRuntimeState(previousRuntime);
    clearDomCache(true);
    renderUpgrades();
    renderGenerators();
    renderSkills();
    renderAchievements();
    updateUI();
    renderRestoredRuntime();
    console.warn('Spielstand-Import abgelehnt:', err);
    status.style.color = '#f87171';
    status.textContent = 'Ungültiger oder nicht speicherbarer Spielstand. Dein bisheriger Fortschritt bleibt erhalten.';
  }
}
