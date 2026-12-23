function saveGame() {
  if (!state) return;
  state.lastTick = Date.now();
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, penalties, runtime: getRuntimeSnapshot() }));
    const ind = document.getElementById('save-indicator');
    if (ind) {
      ind.textContent = 'gespeichert';
      ind.style.opacity = '1';
      setTimeout(() => { ind.style.opacity = '0'; }, 1200);
    }
  } catch (err) {
    console.warn('Spielstand konnte nicht gespeichert werden:', err);
    const ind = document.getElementById('save-indicator');
    if (ind) {
      ind.textContent = 'Speichern fehlgeschlagen';
      ind.style.opacity = '1';
    }
  }
}

function loadGame() {
  let raw;
  try {
    raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY);
  } catch (err) {
    console.warn('Lokaler Spielstand ist nicht lesbar:', err);
    penalties = [];
    return createFreshState();
  }
  if (!raw) {
    penalties = [];
    return createFreshState();
  }
  try {
    const parsed = JSON.parse(raw);
    restoreRuntimeState(parsed.runtime);
    const fresh = createFreshState();
    fresh.commits = sanitizeNumber(parsed.commits, 0, 0, 1e100);
    fresh.lifetimeCommits = sanitizeNumber(parsed.lifetimeCommits ?? parsed.totalCommits, 0, 0, 1e100);
    fresh.runCommits = parsed.schemaVersion >= 3
      ? sanitizeNumber(parsed.runCommits, 0, 0, 1e100)
      : Math.min(fresh.commits, STAR_THRESHOLD * 2);
    fresh.stars = parsed.schemaVersion >= 3
      ? Math.floor(sanitizeNumber(parsed.stars, 0, 0, 5000))
      : Math.min(Math.floor(sanitizeNumber(parsed.stars, 0, 0)), MAX_MIGRATED_STARS);
    // Legacy saves only tracked spendable Stars. Preserve their existing bonus
    // and treat the current balance as the best recoverable lifetime total.
    fresh.researchPoints = Math.floor(sanitizeNumber(parsed.researchPoints, 0, 0, 100000));
    fresh.researchLevels = parsed.researchLevels && typeof parsed.researchLevels === 'object' && !Array.isArray(parsed.researchLevels) ? { ...parsed.researchLevels } : {};
    fresh.operationPoints = Math.floor(sanitizeNumber(parsed.operationPoints, 0, 0, 100000));
    fresh.completedOperations = Array.isArray(parsed.completedOperations) ? parsed.completedOperations.filter(id => typeof id === 'string') : [];
    fresh.operationLevels = parsed.operationLevels && typeof parsed.operationLevels === 'object' && !Array.isArray(parsed.operationLevels) ? { ...parsed.operationLevels } : {};
    fresh.totalStars = parsed.schemaVersion >= 5
      ? Math.max(fresh.stars, Math.floor(sanitizeNumber(parsed.totalStars, fresh.stars, 0, 5000)))
      : fresh.stars;
    fresh.releaseCount = Math.floor(sanitizeNumber(parsed.releaseCount, 0, 0, 10000));
    fresh.eventsTriggered = Math.floor(sanitizeNumber(parsed.eventsTriggered, 0, 0, 1e9));
    fresh.hacksDefended = Math.floor(sanitizeNumber(parsed.hacksDefended, 0, 0, 1e9));
    fresh.offlineReturns = Math.floor(sanitizeNumber(parsed.offlineReturns, 0, 0, 1e9));
    const knownAchievementIds = new Set(defs.achievements.map(def => def.id));
    fresh.achievements = Array.isArray(parsed.achievements)
      ? [...new Set(parsed.achievements.filter(id => typeof id === 'string' && knownAchievementIds.has(id)))]
      : [];
    fresh.skills = parsed.skills && typeof parsed.skills === 'object' ? { ...parsed.skills } : {};
    fresh.clickPower = sanitizeNumber(parsed.clickPower, 1, 1, 1e12);
    fresh.globalMult = sanitizeNumber(parsed.globalMult, 1, 1, 1e12);
    fresh.generators = Array.isArray(parsed.generators) ? parsed.generators : [];
    fresh.upgrades = Array.isArray(parsed.upgrades) ? parsed.upgrades : [];

    mergeStateWithDefs(fresh);

    const now = Date.now();
    const savedLastTick = sanitizeNumber(parsed.lastTick, now, 0, now);
    const cappedSec = Math.min(Math.max(0, (now - savedLastTick) / 1000), 86400);
    const offlineStart = now - cappedSec * 1000;

    // Keep penalties that were active at any point in the offline interval,
    // including ones that expired before the player returned.
    const offlinePenalties = Array.isArray(parsed.penalties)
      ? parsed.penalties
          .filter(t => typeof t === 'number' && Number.isFinite(t) &&
            t > offlineStart && t <= now + PENALTY_DURATION_MS)
          .slice(0, 6)
      : [];

    // A hacker attack that timed out while the game was closed applies the
    // normal penalty from its actual expiry time.
    const savedHack = parsed.runtime?.activeHack;
    if (savedHack && Number.isFinite(savedHack.endsAt) &&
        savedHack.endsAt > offlineStart && savedHack.endsAt <= now &&
        ['click', 'choice'].includes(savedHack.type) &&
        offlinePenalties.filter(t => t > savedHack.endsAt &&
          t - PENALTY_DURATION_MS <= savedHack.endsAt).length < 6) {
      const penaltyExpiry = savedHack.endsAt + PENALTY_DURATION_MS;
      if (penaltyExpiry > offlineStart && penaltyExpiry <= now + PENALTY_DURATION_MS) {
        offlinePenalties.push(penaltyExpiry);
      }
    }

    penalties = offlinePenalties.filter(t => t > now).slice(0, 6);
    const offlineMult = 1 + getSkillEffectSum('offline_mult', null, fresh) + getResearchEffectSum('offline_mult', fresh) + getOperationEffectSum('offline_mult', fresh);
    const cps = fresh.generators.reduce((s, g) =>
      s + g.count * g.baseCps * g.upMult * getMilestoneMult(g.count) *
        fresh.globalMult * (1 + getResearchEffectSum('production_mult', fresh) + getResearchEffectSum('generator_mult', fresh) + getOperationEffectSum('production_mult', fresh)) * (1 + fresh.totalStars * STAR_BONUS_PER_STAR) *
        (1 + fresh.achievements.length * 0.02), 0);

    const savedBoost = parsed.runtime?.activeEvent;
    const boostEnd = savedBoost?.kind === 'boost' && savedBoost.mult === 3 &&
      Number.isFinite(savedBoost.endsAt) && savedBoost.endsAt > offlineStart &&
      savedBoost.endsAt <= savedLastTick + 30000
        ? savedBoost.endsAt : null;
    const boostStart = boostEnd === null ? null : boostEnd - 30000;
    const penaltyStep = Math.max(0.01,
      BASE_PENALTY_STEP - getSkillEffectSum('penalty_reduction', null, fresh) - getResearchEffectSum('penalty_reduction', fresh));

    if (cappedSec > 10 && cps > 0) {
      const boundaries = new Set([offlineStart, now]);
      if (boostStart > offlineStart && boostStart < now) boundaries.add(boostStart);
      if (boostEnd > offlineStart && boostEnd < now) boundaries.add(boostEnd);
      for (const expiry of offlinePenalties) {
        const penaltyStart = expiry - PENALTY_DURATION_MS;
        if (penaltyStart > offlineStart && penaltyStart < now) boundaries.add(penaltyStart);
        if (expiry > offlineStart && expiry < now) boundaries.add(expiry);
      }

      const points = [...boundaries].sort((a, b) => a - b);
      let gained = 0;
      for (let i = 0; i < points.length - 1; i++) {
        const segmentStart = points[i];
        const segmentSec = (points[i + 1] - segmentStart) / 1000;
        const activePenaltyCount = offlinePenalties.filter(t =>
          t > segmentStart && t - PENALTY_DURATION_MS <= segmentStart).length;
        const penaltyMult = Math.max(MIN_PENALTY_MULT, 1 - activePenaltyCount * penaltyStep);
        const eventMult = boostStart !== null && segmentStart >= boostStart && segmentStart < boostEnd ? 3 : 1;
        gained += cps * segmentSec * offlineMult * penaltyMult * eventMult;
      }
      gained = Number.isFinite(gained) ? Math.min(gained, 1e100) : 1e100;
      fresh.commits += gained; fresh.runCommits += gained; fresh.lifetimeCommits += gained;
      fresh.offlineReturns += 1;
      setTimeout(() => {
        document.getElementById('offline-banner').classList.remove('hidden');
        document.getElementById('offline-text').textContent = `Deine Infrastruktur lief ${Math.floor(cappedSec)}s weiter und hat +${formatNum(gained)} Commits erzeugt.`;
      }, 200);
    }
    fresh.lastTick = now;
    return fresh;
  } catch (err) {
    console.warn('Spielstand konnte nicht geladen werden:', err);
    penalties = [];
    return createFreshState();
  }
}

function resetGame() {
  openConfirmModal({
    title: 'Hard Reset bestätigen',
    desc: 'Löscht den kompletten lokalen Spielstand inklusive Stars, Skilltree, Forschung und Achievements unwiderruflich.',
    stats: [
      { label: 'Aktueller Stand', value: `${state.stars} ★ · ${state.achievements.length} Ach.`, color: '#fca5a5' },
      { label: 'Wirkung', value: 'Komplett leer', color: '#f87171' },
    ],
    confirmLabel: 'Alles löschen',
    variant: 'danger',
    onConfirm: () => {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(OLD_SAVE_KEY);
      penalties = [];
      activeEvent = null;
      pendingEvent = null;
      activeHack = null;
      hackResolved = false;
      nextEventAt = Date.now() + 45000;
      nextHackAt = Date.now() + 85000;
      document.getElementById('event-banner').classList.add('hidden');
      document.getElementById('hack-banner').classList.add('hidden');
      state = createFreshState();
      renderUpgrades(); renderGenerators(); renderSkills(); renderResearch(); renderAchievements(); updateUI();
      showToast('Spielstand komplett zurückgesetzt.', 'danger');
    },
  });
}

function spawnHackEvent(now) {
  const sc = defs.hacks[Math.floor(Math.random() * defs.hacks.length)];
  const banner = document.getElementById('hack-banner');
  const patchBtn = document.getElementById('hack-btn');
  const choicesEl = document.getElementById('hack-choices');
  hackResolved = false;
  document.getElementById('hack-title').textContent = sc.title;
  document.getElementById('hack-desc').textContent = sc.desc;

  if (sc.type === 'choice' && Array.isArray(sc.options) && sc.options.length) {
    const shuffled = shuffle(sc.options);
    activeHack = {
      type: 'choice',
      options: shuffled,
      totalMs: (sc.durationSec || 15) * 1000,
      endsAt: now + (sc.durationSec || 15) * 1000,
    };
    patchBtn.classList.add('hidden');
    choicesEl.classList.remove('hidden');
    choicesEl.innerHTML = shuffled.map((opt, idx) =>
      `<button class="hack-choice-btn mono" data-hack-choice="${idx}">${opt.label}</button>`
    ).join('');
  } else {
    activeHack = {
      type: 'click',
      clicksDone: 0,
      clicksNeeded: sc.clicks || 6,
      totalMs: (sc.durationSec || 13) * 1000,
      endsAt: now + (sc.durationSec || 13) * 1000,
    };
    choicesEl.classList.add('hidden');
    choicesEl.innerHTML = '';
    patchBtn.classList.remove('hidden');
  }

  banner.classList.remove('hidden');
  playSfx('hack-fail');
  updateHackUI();
  saveGame();
}

function tick() {
  if (!state) return;
  const now = Date.now();
  const dt = Math.min(5, Math.max(0, (now - state.lastTick) / 1000));
  state.lastTick = now;

  for (const gen of state.generators) {
    if (gen.count <= 0) {
      gen.progress = 0;
      continue;
    }
    const cycleSec = Math.max(0.1, Number(gen.cycleSec) || 1.0);
    gen.progress = (Number(gen.progress) || 0) + dt / cycleSec;
    if (gen.progress >= 1) {
      const cycles = Math.floor(gen.progress);
      gen.progress -= cycles;
      const payout = getGenCps(gen) * cycleSec * cycles;
      state.commits += payout; state.runCommits += payout; state.lifetimeCommits += payout;
    }
  }

  if (!pendingEvent && !activeEvent && now >= nextEventAt && state.lifetimeCommits >= 150) {
    const isBoost = Math.random() < 0.6;
    pendingEvent = isBoost
      ? { kind: 'boost', mult: 3, durationSec: 30 }
      : { kind: 'bounty', bonus: Math.max(100, getTotalCps() * 25) };
    saveGame();
    const banner = document.getElementById('event-banner');
    document.getElementById('event-title').textContent = isBoost ? 'PR gemerged (×3 Boost)' : 'Hotfix-Bounty entdeckt';
    document.getElementById('event-desc').textContent = isBoost ? '30 Sekunden lang dreifacher Output auf alles.' : `Sofort +${formatNum(pendingEvent.bonus)} Commits einsammeln.`;
    document.getElementById('event-action').textContent = isBoost ? 'Boost starten' : 'Einsammeln';
    banner.classList.remove('hidden');
  }

  if (!activeHack && now >= nextHackAt && state.lifetimeCommits >= 1000) {
    spawnHackEvent(now);
  } else if (activeHack) {
    if (now >= activeHack.endsAt) failHack('Zeit abgelaufen!');
    else updateHackUI();
  }

  evaluateAchievements();
  evaluateOperations();
  if (rightTab === 'operations' && now - lastOperationsRenderAt >= 1000) {
    lastOperationsRenderAt = now;
    renderOperations();
  }
  updateUI();
}

function bindEvents() {
  document.addEventListener('click', e => {
    const target = e.target.closest('button, [data-action]');
    if (!target) return;

    const action = target.dataset.action;
    if (action === 'manual-click') return manualClick(e);
    if (action === 'export-save') return openSaveModal('export');
    if (action === 'import-save') return openSaveModal('import');
    if (action === 'toggle-sound') return toggleSound();
    if (action === 'hard-reset') return resetGame();
    if (action === 'trigger-event') return triggerEvent();
    if (action === 'defend-hack') return defendHack();
    if (action === 'dismiss-offline') return document.getElementById('offline-banner').classList.add('hidden');
    if (action === 'do-prestige') return doPrestige();
    if (action === 'close-modal') return closeSaveModal();
    if (action === 'close-modal-backdrop' && e.target === target) return closeSaveModal();
    if (action === 'submit-modal') return submitSaveModal();

    if (target.dataset.tab) return setRightTab(target.dataset.tab);
    if (target.dataset.buyMode) {
      const m = target.dataset.buyMode;
      return setBuyMode(m === 'max' ? 'max' : Number(m));
    }
    if (target.dataset.buyGen) return buyGenerator(target.dataset.buyGen);
    if (target.dataset.buyUpgrade) return buyUpgrade(target.dataset.buyUpgrade);
    if (target.dataset.buySkill) return buySkill(target.dataset.buySkill);
    if (target.dataset.buyResearch) return buyResearch(target.dataset.buyResearch);
    if (target.dataset.buyDirective) return buyDirective(target.dataset.buyDirective);
    if (target.dataset.hackChoice !== undefined) return pickHackChoice(Number(target.dataset.hackChoice));
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('save-modal');
      if (modal && !modal.classList.contains('hidden')) closeSaveModal();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!state) return;
    if (document.visibilityState === 'visible') {
      state.lastTick = Date.now();
      updateUI();
    } else {
      saveGame();
    }
  });
}
