function renderGenerators() {
  const container = document.getElementById('generators-list');
  container.innerHTML = '';
  for (const gen of state.generators) {
    const info = getGenPurchaseInfo(gen);
    const nextM = getNextMilestone(gen.count);
    const prevM = [...MILESTONES].reverse().find(m => gen.count >= m) || 0;
    const mPct = nextM ? Math.min(100, ((gen.count - prevM) / (nextM - prevM)) * 100) : 100;
    const mMult = getMilestoneMult(gen.count);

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
          +${info.amount} · ${formatNum(info.cost)}
        </button>
      </div>
      <div class="bar-row">
        <div class="bar-track"><div id="bar-${gen.id}" class="bar-fill" style="width:${gen.progress * 100}%"></div></div>
        <span class="bar-cps mono tabular">${formatNum(getGenCps(gen))} / s</span>
      </div>
      <div class="mile-row mono tabular">
        <span>Meilenstein ${nextM ? `${gen.count}/${nextM} (×2)` : 'MAX'}</span>
        <div class="mile-track"><div class="mile-fill" style="width:${mPct}%"></div></div>
      </div>
    `;
    container.appendChild(card);
  }
}

function renderUpgrades() {
  const container = document.getElementById('upgrades-list');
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
  }
}

function renderSkills() {
  const container = document.getElementById('skills-list');
  if (!container) return;
  document.getElementById('skill-stars-avail').textContent = `${state.stars} ★`;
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
  const totalCps = getTotalCps();
  document.getElementById('currency-display').textContent = formatNum(state.commits);
  document.getElementById('lifetime-display').textContent = formatNum(state.lifetimeCommits);
  document.getElementById('cps-display').textContent = formatNum(totalCps);
  document.getElementById('click-power-display').textContent = `+${formatNum(state.clickPower * state.globalMult * getStarMult() * getAchievementMult() * getEventMult() * getPenaltyMult())} Commit`;
  document.getElementById('rank-display').textContent = getCurrentRank();
  document.getElementById('version-badge').textContent = getVersionLabel(state.releaseCount);
  document.getElementById('next-version-label').textContent = getVersionLabel(state.releaseCount + 1);
  document.getElementById('stars-count').textContent = state.stars;
  document.getElementById('stars-bonus').textContent = `(+${getStarBonusPercent()}%)`;
  document.title = `${formatNum(state.commits)} Commits · VeloxOS Idle`;

  const skillTab = document.getElementById('skill-tab-count');
  if (skillTab) skillTab.textContent = `${state.stars} ★`;
  const tabCount = document.getElementById('ach-tab-count');
  if (tabCount) tabCount.textContent = `${state.achievements.length}/${defs.achievements.length}`;

  const pill = document.getElementById('event-pill');
  if (activeEvent && Date.now() < activeEvent.endsAt) {
    const rem = Math.ceil((activeEvent.endsAt - Date.now()) / 1000);
    pill.classList.remove('hidden');
    document.getElementById('event-pill-text').textContent = `PR Merge ×${activeEvent.mult} (${rem}s)`;
  } else {
    activeEvent = null;
    pill.classList.add('hidden');
  }

  const penPill = document.getElementById('penalty-pill');
  const penMult = getPenaltyMult();
  if (penMult < 1) {
    const maxRem = Math.ceil((Math.max(...penalties) - Date.now()) / 1000);
    const lossPct = Math.round((1 - penMult) * 100);
    penPill.classList.remove('hidden');
    document.getElementById('penalty-pill-text').textContent = `Malus -${lossPct}% (${maxRem}s)`;
  } else {
    penPill.classList.add('hidden');
  }

  const pending = getPendingStars();
  document.getElementById('pending-stars').textContent = `+${pending} ★`;
  const pBtn = document.getElementById('prestige-btn');
  pBtn.disabled = pending <= 0;
  pBtn.classList.toggle('ready', pending > 0);

  for (const gen of state.generators) {
    const bar = document.getElementById(`bar-${gen.id}`);
    if (bar) bar.style.width = `${Math.min(100, gen.progress * 100)}%`;
    const btn = document.getElementById(`buy-${gen.id}`);
    if (btn) {
      const info = getGenPurchaseInfo(gen);
      btn.classList.toggle('ready', info.canBuy);
      if (buyMode === 'max') btn.textContent = `+${info.amount} · ${formatNum(info.cost)}`;
    }
  }
  for (const up of state.upgrades) {
    if (up.bought) continue;
    const btn = document.getElementById(`up-${up.id}`);
    if (btn) btn.classList.toggle('ready', state.commits >= up.cost);
  }
}

function getRuntimeSnapshot() {
  return { activeEvent, pendingEvent, nextEventAt, activeHack, hackResolved, nextHackAt };
}

function restoreRuntimeState(runtime, now = Date.now()) {
  const validTime = (value, fallback) =>
    typeof value === 'number' && Number.isFinite(value) &&
    value >= now - 86400000 && value <= now + 86400000 ? value : fallback;

  activeEvent = runtime?.activeEvent?.kind === 'boost' &&
    Number.isFinite(runtime.activeEvent.mult) && Number.isFinite(runtime.activeEvent.endsAt) &&
    runtime.activeEvent.endsAt > now
      ? { kind: 'boost', mult: sanitizeNumber(runtime.activeEvent.mult, 1, 1, 10), endsAt: validTime(runtime.activeEvent.endsAt, now) }
      : null;

  if (runtime?.pendingEvent?.kind === 'boost') {
    pendingEvent = { kind: 'boost', mult: sanitizeNumber(runtime.pendingEvent.mult, 3, 1, 10), durationSec: sanitizeNumber(runtime.pendingEvent.durationSec, 30, 1, 300) };
  } else if (runtime?.pendingEvent?.kind === 'bounty') {
    pendingEvent = { kind: 'bounty', bonus: sanitizeNumber(runtime.pendingEvent.bonus, 100, 0, Number.MAX_SAFE_INTEGER) };
  } else pendingEvent = null;

  nextEventAt = validTime(runtime?.nextEventAt, now + 45000);

  const hack = runtime?.activeHack;
  if (hack?.type === 'click' && Number.isFinite(hack.endsAt) && Number.isFinite(hack.totalMs) &&
      Number.isFinite(hack.clicksNeeded) && Number.isFinite(hack.clicksDone)) {
    activeHack = {
      type: 'click',
      clicksDone: Math.floor(sanitizeNumber(hack.clicksDone, 0, 0, 1000)),
      clicksNeeded: Math.floor(sanitizeNumber(hack.clicksNeeded, 6, 1, 1000)),
      totalMs: sanitizeNumber(hack.totalMs, 13000, 1000, 300000),
      endsAt: validTime(hack.endsAt, now),
    };
  } else if (hack?.type === 'choice' && Array.isArray(hack.options) && hack.options.length > 0 &&
      hack.options.length <= 20 && Number.isFinite(hack.endsAt) && Number.isFinite(hack.totalMs)) {
    activeHack = {
      type: 'choice',
      options: hack.options.filter(opt => opt && typeof opt.label === 'string').map(opt => ({ label: opt.label.slice(0, 200), ok: Boolean(opt.ok) })),
      totalMs: sanitizeNumber(hack.totalMs, 15000, 1000, 300000),
      endsAt: validTime(hack.endsAt, now),
    };
    if (!activeHack.options.length) activeHack = null;
  } else activeHack = null;

  hackResolved = activeHack ? false : Boolean(runtime?.hackResolved);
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

