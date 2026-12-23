const domCache = {
  staticReady: false,
  el: Object.create(null),
  genBars: new Map(),
  genBuyBtns: new Map(),
  genBuyLabels: new Map(),
  tierStats: new Map(),
  nextTierGen: null,
  upBtns: new Map(),
  lastTitle: '',
  lastValues: new Map(),
};

function clearDomCache(keepStatic = true) {
  domCache.genBars.clear();
  domCache.genBuyBtns.clear();
  domCache.genBuyLabels.clear();
  domCache.tierStats.clear();
  domCache.nextTierGen = null;
  domCache.upBtns.clear();
  domCache.lastValues.clear();
  if (!keepStatic) {
    domCache.el = Object.create(null);
    domCache.staticReady = false;
  }
}

function ensureStaticDomCache() {
  if (domCache.staticReady) return;
  const ids = [
    'currency-display',
    'lifetime-display',
    'cps-display',
    'click-power-display',
    'rank-display',
    'version-badge',
    'next-version-label',
    'stars-count',
    'stars-bonus',
    'skill-tab-count',
    'research-tab-count',
    'operations-tab-count',
    'ach-tab-count',
    'event-pill',
    'event-pill-text',
    'penalty-pill',
    'penalty-pill-text',
    'pending-stars',
    'prestige-btn',
  ];
  for (const id of ids) {
    domCache.el[id] = document.getElementById(id);
  }
  domCache.staticReady = true;
}

function setTextCached(key, nextText) {
  const el = domCache.el[key];
  if (!el) return;
  if (domCache.lastValues.get(key) === nextText) return;
  el.textContent = nextText;
  domCache.lastValues.set(key, nextText);
}

function setTitleCached(nextTitle) {
  if (domCache.lastTitle === nextTitle) return;
  document.title = nextTitle;
  domCache.lastTitle = nextTitle;
}

function syncGeneratorBars() {
  if (!state || !Array.isArray(state.generators)) return;
  for (const [id, bar] of domCache.genBars) {
    if (!bar.isConnected) {
      domCache.genBars.delete(id);
      continue;
    }
    const gen = state.generators.find(item => item.id === id);
    if (!gen) continue;
    const progress = gen.count > 0 ? Math.max(0, Math.min(1, Number(gen.progress) || 0)) : 0;
    bar.style.transform = `scaleX(${progress.toFixed(4)})`;
  }
}

function renderGeneratorCard(gen, container) {
  const info = getGenPurchaseInfo(gen);
  const nextM = getNextMilestone(gen.count);
  const prevM = [...MILESTONES].reverse().find(m => gen.count >= m) || 0;
  const mPct = nextM ? Math.min(100, ((gen.count - prevM) / (nextM - prevM)) * 100) : 100;
  const mMult = getMilestoneMult(gen.count);
  const initScale = gen.count > 0 ? Math.max(0, Math.min(1, Number(gen.progress) || 0)) : 0;
  const buyLabel = `+${info.amount} · ${formatNum(info.cost)}`;

  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <div class="gen-top">
      <div>
        <div class="gen-meta mono">
          <span class="gen-tier">${gen.tier}</span>
          ${mMult > 1 ? `<span class="gen-mult">×${mMult}</span>` : ''}
        </div>
        <div class="gen-name-row">
          <h3 class="gen-name">${gen.name}</h3>
          <span class="gen-count mono tabular">${gen.count}</span>
        </div>
        <p class="gen-desc">${gen.desc}</p>
      </div>
      <button id="buy-${gen.id}" class="buy-btn mono tabular ${info.canBuy ? 'ready' : ''}" data-buy-gen="${gen.id}">
        ${buyLabel}
      </button>
    </div>
    <div class="bar-row">
      <div class="bar-track"><div id="bar-${gen.id}" class="bar-fill" style="transform:scaleX(${initScale.toFixed(4)})"></div></div>
      <span class="bar-cps mono tabular">${formatNum(getGenCps(gen))} / s</span>
    </div>
    <div class="mile-row mono tabular">
      <span>Meilenstein ${nextM ? `${gen.count}/${nextM} (×2)` : 'MAX'}</span>
      <div class="mile-track"><div class="mile-fill" style="width:${mPct}%"></div></div>
    </div>
  `;
  container.appendChild(card);

  const barEl = card.querySelector(`#bar-${gen.id}`);
  const buyEl = card.querySelector(`#buy-${gen.id}`);
  if (barEl) domCache.genBars.set(gen.id, barEl);
  if (buyEl) {
    domCache.genBuyBtns.set(gen.id, buyEl);
    domCache.genBuyLabels.set(gen.id, buyLabel);
  }
}

function clearTierGeneratorCards(details, generators) {
  const content = details.querySelector('.tier-content');
  if (content) content.replaceChildren();
  details.dataset.rendered = 'false';
  for (const gen of generators) {
    domCache.genBars.delete(gen.id);
    domCache.genBuyBtns.delete(gen.id);
    domCache.genBuyLabels.delete(gen.id);
  }
}

function renderTierGeneratorCards(details, generators) {
  if (details.dataset.rendered === 'true') return;
  const content = details.querySelector('.tier-content');
  if (!content) return;
  content.replaceChildren();
  for (const gen of generators) renderGeneratorCard(gen, content);
  details.dataset.rendered = 'true';
}

function renderGenerators() {
  const container = document.getElementById('generators-list');
  if (!container) return;

  const previouslyOpen = new Set(
    [...container.querySelectorAll('.tier-group[open]')].map(item => item.dataset.tier)
  );
  container.replaceChildren();
  domCache.genBars.clear();
  domCache.genBuyBtns.clear();
  domCache.genBuyLabels.clear();
  domCache.tierStats.clear();

  const groups = new Map();
  for (const gen of state.generators) {
    if (!groups.has(gen.tier)) groups.set(gen.tier, []);
    groups.get(gen.tier).push(gen);
  }

  const tiers = [...groups.entries()];
  const highestActiveIndex = tiers.reduce((highest, [, generators], index) =>
    generators.some(gen => gen.count > 0) ? index : highest, -1);
  const hasRestorableOpenTier = tiers.some(([tier], index) =>
    (index === 0 || groups.get(tier).some(gen => gen.count > 0) ||
      state.commits >= getGenCost(groups.get(tier)[0], 1)) && previouslyOpen.has(tier)
  );
  domCache.nextTierGen = null;

  tiers.forEach(([tier, generators], index) => {
    const owned = generators.reduce((sum, gen) => sum + gen.count, 0);
    const firstCost = getGenCost(generators[0], 1);
    const isVisible = index === 0 || owned > 0 || state.commits >= firstCost;
    if (!isVisible) {
      if (!domCache.nextTierGen) domCache.nextTierGen = generators[0];
      return;
    }

    const details = document.createElement('details');
    details.className = 'tier-group';
    details.dataset.tier = tier;
    const shouldOpen = previouslyOpen.has(tier) ||
      (!hasRestorableOpenTier && index === (highestActiveIndex >= 0 ? highestActiveIndex : 0));
    details.open = shouldOpen;

    const summary = document.createElement('summary');
    summary.className = 'tier-summary';
    summary.innerHTML = `
      <span class="tier-summary-main">
        <span class="tier-summary-title">${tier}</span>
        <span class="tier-summary-meta mono">${generators.length} Generatoren</span>
      </span>
      <span class="tier-summary-stats mono">
        <span class="tier-owned">${owned} aktiv</span>
      </span>
      <span class="tier-chevron" aria-hidden="true">⌄</span>
    `;
    details.appendChild(summary);

    const content = document.createElement('div');
    content.className = 'tier-content';
    details.appendChild(content);
    const ownedEl = summary.querySelector('.tier-owned');
    domCache.tierStats.set(tier, { ownedEl, generators });

    details.addEventListener('toggle', () => {
      if (details.open) renderTierGeneratorCards(details, generators);
      else clearTierGeneratorCards(details, generators);
    });

    container.appendChild(details);
    if (shouldOpen) renderTierGeneratorCards(details, generators);
  });
}
function renderUpgrades() {
  const container = document.getElementById('upgrades-list');
  if (!container) return;
  domCache.upBtns.clear();
  const available = state.upgrades.filter(u => !u.bought);
  if (!available.length) {
    container.innerHTML = '<div class="mono" style="font-size:12px;color:#71717a">Alle Upgrades installiert.</div>';
    return;
  }
  container.innerHTML = '';
  for (const up of available) {
    const canBuy = state.commits >= up.cost;
    const btn = document.createElement('button');
    btn.id = `up-${up.id}`;
    btn.className = `up-btn ${canBuy ? 'ready' : ''}`;
    btn.dataset.buyUpgrade = up.id;
    btn.innerHTML = `
      <div>
        <div style="font-size:12px;font-weight:600;color:#e4e4e7">${up.name}</div>
        <div style="font-size:11px;color:#71717a">${up.desc}</div>
      </div>
      <span class="mono tabular" style="font-size:12px;font-weight:600;color:#34d399">${formatNum(up.cost)}</span>
    `;
    container.appendChild(btn);
    domCache.upBtns.set(up.id, btn);
  }
}

function renderSkills() {
  const container = document.getElementById('skills-list');
  if (!container) return;
  const availEl = document.getElementById('skill-stars-avail');
  if (availEl) availEl.textContent = `${state.stars} ★`;
  container.innerHTML = '';
  for (const def of defs.skills) {
    const lvl = getSkillLevel(def.id);
    const isMax = lvl >= def.maxLevel;
    const cost = getSkillCost(def);
    const canBuy = !isMax && state.stars >= cost;
    const card = document.createElement('div');
    card.className = `skill-item ${isMax ? 'maxed' : ''}`;
    card.innerHTML = `
      <div>
        <div class="ach-top">
          <span>${def.name}</span>
          <span class="mono tabular" style="color:${isMax ? '#34d399' : '#fcd34d'}">Lvl ${lvl}/${def.maxLevel}</span>
        </div>
        <div class="ach-desc">${def.desc}</div>
      </div>
      <div class="skill-foot">
        <span class="mono" style="font-size:11px;color:#a1a1aa">${isMax ? 'Maximum erreicht' : `Kosten: ${cost} ★`}</span>
        <button class="buy-btn amber mono ${canBuy ? 'ready' : ''}" data-buy-skill="${def.id}" ${canBuy ? '' : 'disabled'}>
          ${isMax ? 'MAX' : 'Verbessern'}
        </button>
      </div>
    `;
    container.appendChild(card);
  }
}

const RESEARCH_ICONS = {
  automation: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h6l2 3h8M8 7V4m8 6v4m-4 0v4m-4 0h8"/><circle cx="4" cy="7" r="1.5"/><circle cx="20" cy="10" r="1.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 19 6v5c0 4.5-2.8 7.8-7 10-4.2-2.2-7-5.5-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  activity: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>',
  cpu: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/><path d="M10 10h4v4h-4z"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="11" cy="18" r="2"/></svg>',
  flask: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6m-5 0v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M8 15h8"/></svg>',
  network: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-5h14v5"/></svg>'
};

function renderResearch() {
  const container = document.getElementById('research-list');
  if (!container) return;
  const pointsEl = document.getElementById('research-points');
  const unlockedEl = document.getElementById('research-unlocked');
  const tabEl = document.getElementById('research-tab-count');
  const totalLevels = defs.research.reduce((sum, def) => sum + getResearchLevel(def.id), 0);
  const maxLevels = defs.research.reduce((sum, def) => sum + def.maxLevel, 0);
  if (pointsEl) pointsEl.textContent = String(state.researchPoints);
  if (unlockedEl) unlockedEl.textContent = `${totalLevels} / ${maxLevels}`;
  if (tabEl) tabEl.textContent = `${state.researchPoints} RP`;

  container.innerHTML = '';
  const categories = [...new Set(defs.research.map(def => def.category))];
  for (const category of categories) {
    const group = document.createElement('section');
    group.className = 'research-group';
    const heading = document.createElement('div');
    heading.className = 'research-group-head';
    heading.innerHTML = `<span>${category}</span><span class="mono">${defs.research.filter(def => def.category === category).reduce((sum, def) => sum + getResearchLevel(def.id), 0)} LEVEL</span>`;
    group.appendChild(heading);
    const grid = document.createElement('div');
    grid.className = 'research-group-grid';
    for (const def of defs.research.filter(item => item.category === category)) {
      const level = getResearchLevel(def.id);
      const maxed = level >= def.maxLevel;
      const cost = getResearchCost(def);
      const canBuy = !maxed && state.researchPoints >= cost;
      const card = document.createElement('article');
      card.className = `research-card ${level > 0 ? 'researched' : ''}`;
      const icon = RESEARCH_ICONS[def.icon] || RESEARCH_ICONS.flask;
      card.innerHTML = `
        <div class="research-card-top">
          <div class="research-icon">${icon}</div>
          <span class="research-level mono">${level}/${def.maxLevel}</span>
        </div>
        <h3>${def.name}</h3>
        <p>${def.desc}</p>
        <div class="research-effect mono">${def.effectLabel}</div>
        <div class="research-progress" aria-label="Forschungslevel ${level} von ${def.maxLevel}"><span style="width:${(level / def.maxLevel) * 100}%"></span></div>
        <div class="research-card-foot">
          <span class="mono">${maxed ? 'MAX LEVEL' : `${cost} RP`}</span>
          <button class="buy-btn mono ${canBuy ? 'ready' : ''}" data-buy-research="${def.id}" ${canBuy ? '' : 'disabled'}>${maxed ? 'Abgeschlossen' : 'Erforschen'}</button>
        </div>
      `;
      grid.appendChild(card);
    }
    group.appendChild(grid);
    container.appendChild(group);
  }
}

function renderOperations() {
  const list = document.getElementById('operations-list');
  const shop = document.getElementById('directives-list');
  if (!list || !shop) return;

  const ops = defs.operations?.milestones || [];
  const campaigns = defs.operations?.campaigns || [];
  const dirs = defs.operations?.directives || [];
  const completed = new Set(state.completedOperations || []);
  const points = document.getElementById('operations-points');
  const progress = document.getElementById('operations-progress');
  const badge = document.getElementById('operations-tab-count');
  if (points) points.textContent = String(state.operationPoints);
  if (progress) progress.textContent = `${completed.size} / ${ops.length}`;
  if (badge) badge.textContent = `${state.operationPoints} Intel`;

  list.replaceChildren();
  for (const campaign of campaigns) {
    const stages = ops.filter(op => op.campaignId === campaign.id)
      .sort((a, b) => a.stage - b.stage);
    const doneCount = stages.filter(op => completed.has(op.id)).length;
    const section = document.createElement('section');
    section.className = 'campaign-card';
    const heading = document.createElement('div');
    heading.className = 'campaign-heading';
    heading.innerHTML = `
      <div class="campaign-heading-copy">
        <span class="campaign-kicker mono">${campaign.eyebrow || 'DEVELOPMENT CAMPAIGN'}</span>
        <h3>${campaign.name}</h3>
        <p>${campaign.desc}</p>
      </div>
      <div class="campaign-count mono">${doneCount}/${stages.length}<span>ETAPPEN</span></div>
    `;
    section.appendChild(heading);

    const stageList = document.createElement('div');
    stageList.className = 'campaign-stages';
    for (const op of stages) {
      const done = completed.has(op.id);
      // Older saves may already have completed a later legacy milestone before campaign gating existed.
      const locked = !done && Boolean(op.requires && !completed.has(op.requires));
      const current = getOperationMetric(op.metric, op.targetId);
      const pct = Math.max(0, Math.min(100, current / op.target * 100));
      const card = document.createElement('article');
      card.className = `campaign-stage ${done ? 'completed' : ''} ${locked ? 'locked' : ''}`;
      const targetName = op.metric === 'genCount'
        ? (state.generators.find(gen => gen.id === op.targetId)?.name || 'Generator')
        : null;
      const progressLabel = op.metric === 'genCount'
        ? `${formatNum(Math.min(current, op.target))} / ${formatNum(op.target)} ${targetName}`
        : `${formatNum(Math.min(current, op.target))} / ${formatNum(op.target)}`;
      card.innerHTML = `
        <div class="campaign-stage-top">
          <span class="campaign-stage-number mono">0${op.stage}</span>
          <span class="campaign-stage-status mono">${done ? '✓ ABGESCHLOSSEN' : locked ? 'VORGESCHALTET' : 'ETAPPE'}</span>
          <span class="campaign-stage-reward mono">+${op.reward} Intel</span>
        </div>
        <h4>${op.name}</h4>
        <p>${op.desc}</p>
        <div class="research-effect mono">${done ? 'Ziel erreicht' : locked ? 'Wird nach Abschluss der vorherigen Etappe freigeschaltet' : progressLabel}</div>
        <div class="research-progress"><span style="width:${done ? 100 : pct}%"></span></div>
      `;
      stageList.appendChild(card);
    }
    section.appendChild(stageList);
    list.appendChild(section);
  }

  shop.replaceChildren();
  for (const d of dirs) {
    const level = getOperationLevel(d.id);
    const maxed = level >= d.maxLevel;
    const unlocked = !d.requires || completed.has(d.requires);
    const cost = d.cost + level * d.costStep;
    const canBuy = unlocked && !maxed && state.operationPoints >= cost;
    const requirement = d.requires
      ? ops.find(op => op.id === d.requires)
      : null;
    const card = document.createElement('article');
    card.className = `research-card ${level ? 'researched' : ''} ${unlocked ? '' : 'directive-locked'}`;
    card.innerHTML = `
      <div class="research-card-top"><span class="research-level mono">${unlocked ? `${level}/${d.maxLevel}` : 'GESPERRT'}</span><span class="mono">${unlocked ? 'DAUERHAFT' : 'KAMPAGNEN-UNLOCK'}</span></div>
      <h3>${d.name}</h3><p>${d.desc}</p>
      <div class="research-effect mono">${unlocked ? d.effectLabel : `Freischaltung: ${requirement?.name || 'Kampagnenfortschritt'}`}</div>
      <div class="research-progress"><span style="width:${unlocked ? level / d.maxLevel * 100 : 0}%"></span></div>
      <div class="research-card-foot"><span>${!unlocked ? 'Noch gesperrt' : maxed ? 'MAX LEVEL' : `${cost} Intel`}</span><button class="buy-btn mono ${canBuy ? 'ready' : ''}" data-buy-directive="${d.id}" ${canBuy ? '' : 'disabled'}>${!unlocked ? 'Gesperrt' : maxed ? 'Maximiert' : 'Aktivieren'}</button></div>
    `;
    shop.appendChild(card);
  }
}

function renderAchievements() {
  const container = document.getElementById('achievements-list');
  if (!container) return;
  const unlocked = state.achievements.length;
  const prog = document.getElementById('ach-progress');
  const bonus = document.getElementById('ach-bonus');
  const tabCount = document.getElementById('ach-tab-count');
  if (prog) prog.textContent = `${unlocked} / ${defs.achievements.length}`;
  if (bonus) bonus.textContent = `+${unlocked * 2}%`;
  if (tabCount) tabCount.textContent = `${unlocked}/${defs.achievements.length}`;

  container.innerHTML = '';
  for (const def of defs.achievements) {
    const isUnlocked = state.achievements.includes(def.id);
    const item = document.createElement('div');
    item.className = `ach-item ${isUnlocked ? 'unlocked' : ''}`;
    item.innerHTML = `
      <div class="ach-top">
        <span>${isUnlocked ? '✓' : '○'} ${def.name}</span>
        <span class="mono" style="color:#fcd34d">+2%</span>
      </div>
      <div class="ach-desc">${def.desc}</div>
    `;
    container.appendChild(item);
  }
}

function updateUI() {
  if (!state) return;
  ensureStaticDomCache();

  const now = Date.now();
  const totalCps = getTotalCps();
  const formattedCommits = formatNum(state.commits);
  const clickPowerText = `+${formatNum(state.clickPower * state.globalMult * getStarMult() * getAchievementMult() * getEventMult() * getPenaltyMult())} Commit`;

  setTextCached('currency-display', formattedCommits);
  setTextCached('lifetime-display', formatNum(state.lifetimeCommits));
  setTextCached('cps-display', formatNum(totalCps));
  setTextCached('click-power-display', clickPowerText);
  setTextCached('rank-display', getCurrentRank());
  setTextCached('version-badge', getVersionLabel(state.releaseCount));
  setTextCached('next-version-label', getVersionLabel(state.releaseCount + 1));
  setTextCached('stars-count', String(state.totalStars));
  setTextCached('stars-bonus', `(+${getStarBonusPercent()}%)`);
  setTextCached('skill-tab-count', `${state.stars} ★`);
  setTextCached('ach-tab-count', `${state.achievements.length}/${defs.achievements.length}`);
  setTitleCached(`${formattedCommits} Commits · VeloxOS Idle`);

  const pill = domCache.el['event-pill'];
  if (activeEvent && now < activeEvent.endsAt) {
    const rem = Math.ceil((activeEvent.endsAt - now) / 1000);
    pill?.classList.remove('hidden');
    setTextCached('event-pill-text', `PR Merge ×${activeEvent.mult} (${rem}s)`);
  } else {
    activeEvent = null;
    pill?.classList.add('hidden');
  }

  const penPill = domCache.el['penalty-pill'];
  const penMult = getPenaltyMult();
  if (penMult < 1 && penalties.length) {
    const maxRem = Math.ceil((Math.max(...penalties) - now) / 1000);
    const lossPct = Math.round((1 - penMult) * 100);
    penPill?.classList.remove('hidden');
    setTextCached('penalty-pill-text', `Malus -${lossPct}% (${maxRem}s)`);
  } else {
    penPill?.classList.add('hidden');
  }

  const pending = getPendingStars();
  setTextCached('pending-stars', `+${pending} ★`);
  const pBtn = domCache.el['prestige-btn'];
  if (pBtn) {
    pBtn.disabled = pending <= 0;
    pBtn.classList.toggle('ready', pending > 0);
  }

  if (domCache.nextTierGen && state.commits >= getGenCost(domCache.nextTierGen, 1)) {
    renderGenerators();
  }

  syncGeneratorBars();

  for (const refs of domCache.tierStats.values()) {
    const owned = refs.generators.reduce((sum, gen) => sum + gen.count, 0);
    const ownedText = `${owned} aktiv`;
    if (refs.ownedEl && refs.ownedEl.textContent !== ownedText) refs.ownedEl.textContent = ownedText;
  }

  for (const gen of state.generators) {
    const btn = domCache.genBuyBtns.get(gen.id);
    if (!btn || !btn.isConnected) continue;
    const info = getGenPurchaseInfo(gen);
    btn.classList.toggle('ready', info.canBuy);
    if (buyMode === 'max') {
      const nextLabel = `+${info.amount} · ${formatNum(info.cost)}`;
      if (domCache.genBuyLabels.get(gen.id) !== nextLabel) {
        btn.textContent = nextLabel;
        domCache.genBuyLabels.set(gen.id, nextLabel);
      }
    }
  }

  for (const up of state.upgrades) {
    if (up.bought) {
      domCache.upBtns.delete(up.id);
      continue;
    }
    let btn = domCache.upBtns.get(up.id);
    if (!btn || !btn.isConnected) {
      btn = document.getElementById(`up-${up.id}`);
      if (btn) domCache.upBtns.set(up.id, btn);
    }
    if (btn) btn.classList.toggle('ready', state.commits >= up.cost);
  }
}

function getRuntimeSnapshot() {
  return { activeEvent, pendingEvent, nextEventAt, activeHack, hackResolved, nextHackAt };
}

function restoreRuntimeState(runtime, now = Date.now()) {
  const validTime = (value, fallback, allowPast = true) => {
    if (typeof value !== 'number' || !Number.isFinite(value) ||
        value < now - (allowPast ? 86400000 : 0) || value > now + 86400000) return fallback;
    return value;
  };

  activeEvent = null;
  pendingEvent = null;
  activeHack = null;
  hackResolved = false;

  const event = runtime?.activeEvent;
  if (event?.kind === 'boost' && Number.isFinite(event.mult) &&
      Number.isFinite(event.endsAt) && event.mult >= 1 && event.mult <= 10 &&
      event.mult === 3 && event.endsAt > now && event.endsAt <= now + 86400000) {
    activeEvent = { kind: 'boost', mult: event.mult, endsAt: event.endsAt };
  }

  const pending = runtime?.pendingEvent;
  if (!activeEvent && pending?.kind === 'boost' && pending.mult === 3 && pending.durationSec === 30) {
    pendingEvent = {
      kind: 'boost',
      mult: 3,
      durationSec: 30,
    };
  } else if (!activeEvent && pending?.kind === 'bounty' && Number.isFinite(pending.bonus)) {
    pendingEvent = {
      kind: 'bounty',
      bonus: sanitizeNumber(pending.bonus, 100, 0, Number.MAX_SAFE_INTEGER),
    };
  }

  nextEventAt = validTime(runtime?.nextEventAt, now + 45000);

  const hack = runtime?.activeHack;
  if (hack?.type === 'click' && Number.isInteger(hack.clicksDone) &&
      Number.isInteger(hack.clicksNeeded) && hack.clicksDone >= 0 &&
      hack.clicksNeeded >= 1 && hack.clicksNeeded <= 1000 &&
      hack.clicksDone < hack.clicksNeeded && Number.isFinite(hack.totalMs) &&
      hack.totalMs >= 1000 && hack.totalMs <= 300000) {
    const endsAt = validTime(hack.endsAt, null, false);
    if (endsAt !== null && endsAt > now && endsAt <= now + hack.totalMs) {
      activeHack = {
        type: 'click',
        clicksDone: hack.clicksDone,
        clicksNeeded: hack.clicksNeeded,
        totalMs: hack.totalMs,
        endsAt,
      };
    }
  } else if (hack?.type === 'choice' && Array.isArray(hack.options) &&
      hack.options.length > 0 && hack.options.length <= 20 &&
      hack.options.every(opt => opt && typeof opt.label === 'string' &&
        opt.label.length <= 200 && typeof opt.ok === 'boolean') &&
      Number.isFinite(hack.totalMs) && hack.totalMs >= 1000 && hack.totalMs <= 300000) {
    const endsAt = validTime(hack.endsAt, null, false);
    if (endsAt !== null && endsAt > now && endsAt <= now + hack.totalMs) {
      activeHack = {
        type: 'choice',
        options: hack.options.map(opt => ({ label: opt.label, ok: opt.ok })),
        totalMs: hack.totalMs,
        endsAt,
      };
    }
  }

  hackResolved = activeHack ? false : runtime?.hackResolved === true;
  if (activeEvent) pendingEvent = null;
  nextHackAt = validTime(runtime?.nextHackAt, now + 85000);
}

function renderRestoredRuntime() {
  if (pendingEvent) {
    const isBoost = pendingEvent.kind === 'boost';
    document.getElementById('event-title').textContent = isBoost ? 'PR gemerged (×3 Boost)' : 'Hotfix-Bounty entdeckt';
    document.getElementById('event-desc').textContent = isBoost ? '30 Sekunden lang dreifacher Output auf alles.' : `Sofort +${formatNum(pendingEvent.bonus)} Commits einsammeln.`;
    document.getElementById('event-action').textContent = isBoost ? 'Boost starten' : 'Einsammeln';
    document.getElementById('event-banner').classList.remove('hidden');
  } else document.getElementById('event-banner').classList.add('hidden');

  if (!activeHack) return;
  document.getElementById('hack-title').textContent = 'Wiederhergestellter Hacker-Angriff';
  document.getElementById('hack-desc').textContent = 'Der laufende Angriff wurde nach dem Neuladen wiederhergestellt.';
  const patchBtn = document.getElementById('hack-btn');
  const choicesEl = document.getElementById('hack-choices');
  if (activeHack.type === 'choice') {
    patchBtn.classList.add('hidden');
    choicesEl.classList.remove('hidden');
    choicesEl.innerHTML = '';
    activeHack.options.forEach((opt, idx) => {
      const button = document.createElement('button');
      button.className = 'hack-choice-btn mono';
      button.dataset.hackChoice = String(idx);
      button.textContent = opt.label;
      choicesEl.appendChild(button);
    });
  } else {
    choicesEl.classList.add('hidden');
    choicesEl.innerHTML = '';
    patchBtn.classList.remove('hidden');
  }
  document.getElementById('hack-banner').classList.remove('hidden');
  updateHackUI();
}
