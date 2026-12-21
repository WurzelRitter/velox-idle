const SAVE_KEY = 'veloxos_idle_save_v2';
const OLD_SAVE_KEY = 'veloxos_idle_save_v1';
const MILESTONES = [10, 25, 50, 100, 200, 500];
const STAR_THRESHOLD = 10000000;
const STAR_BONUS_PER_STAR = 0.03;
const MAX_MIGRATED_STARS = 120;
const PENALTY_DURATION_MS = 120000;
const BASE_PENALTY_STEP = 0.08;
const MIN_PENALTY_MULT = 0.25;

const COMMIT_MSGS = [
  'git commit -m "fix"',
  'git commit -m "chore: update deps"',
  'git commit -m "feat: works on my machine"',
  'git commit -m "hotfix: revert panic"',
  'git commit -m "refactor: drop systemd?"',
  'git commit -m "docs: add TODO later"',
];

const RANKS = [
  { min: 0, name: 'Garage Dev' },
  { min: 250, name: 'Script Kiddie' },
  { min: 2500, name: 'Homelab-Tüftler' },
  { min: 25000, name: 'Sysadmin' },
  { min: 250000, name: 'DevOps Engineer' },
  { min: 2500000, name: 'Cloud-Architekt' },
  { min: 50000000, name: 'Infra-Legende' },
];

const GEN_DEFS = [
  { id: 'script', tier: 'Tier 1 · Dev', name: 'Bash-Skript', desc: 'Automatisiert nervige Routineklicks.', baseCost: 15, baseCps: 0.5, cycleSec: 1.0 },
  { id: 'cron', tier: 'Tier 1 · Dev', name: 'Cronjob', desc: 'Läuft pünktlich, auch ohne Kaffee.', baseCost: 90, baseCps: 2.5, cycleSec: 1.3 },
  { id: 'container', tier: 'Tier 2 · Homelab', name: 'Docker-Container', desc: 'Isoliert, reproduzierbar, schlank.', baseCost: 550, baseCps: 12, cycleSec: 1.7 },
  { id: 'nuc', tier: 'Tier 2 · Homelab', name: 'Mini-Server (NUC)', desc: 'Summt leise im Flur und trägt das Lab.', baseCost: 3400, baseCps: 58, cycleSec: 2.2 },
  { id: 'pipeline', tier: 'Tier 3 · Enterprise', name: 'CI/CD Pipeline', desc: 'Baut und signiert ISOs vollautomatisch.', baseCost: 22000, baseCps: 290, cycleSec: 2.8 },
  { id: 'proxmox', tier: 'Tier 3 · Enterprise', name: 'Proxmox HA-Cluster', desc: 'Zwei Nodes, QDevice und ruhiger Schlaf.', baseCost: 150000, baseCps: 1450, cycleSec: 3.6 },
  { id: 'mirror', tier: 'Tier 4 · Global', name: 'EU Mirror-Netzwerk', desc: 'Liefert Pakete mit 10 Gbit/s aus.', baseCost: 1100000, baseCps: 7800, cycleSec: 4.5 },
  { id: 'kernel', tier: 'Tier 4 · Global', name: 'Kernel-Maintainer', desc: 'Schickt Patches direkt nach Upstream.', baseCost: 9500000, baseCps: 46000, cycleSec: 6.0 },
];

const UPGRADE_DEFS = [
  { id: 'u_mech', name: 'Mechanische Tastatur', desc: 'Klick-Kraft ×2', cost: 50, type: 'click', mult: 2 },
  { id: 'u_tmux', name: 'tmux Sessions', desc: 'Bash-Skripte ×2', cost: 220, type: 'gen', target: 'script', mult: 2 },
  { id: 'u_nvim', name: 'Neovim Config', desc: 'Klick-Kraft ×3', cost: 600, type: 'click', mult: 3 },
  { id: 'u_compose', name: 'Docker Compose Stacks', desc: 'Docker-Container ×2', cost: 2400, type: 'gen', target: 'container', mult: 2 },
  { id: 'u_btrfs', name: 'Btrfs Snapshots', desc: 'Alle Generatoren ×1.5', cost: 8000, type: 'global', mult: 1.5 },
  { id: 'u_ansible', name: 'Ansible Playbooks', desc: 'Alle Generatoren ×2', cost: 45000, type: 'global', mult: 2 },
  { id: 'u_zdt', name: 'Zero-Downtime Deploys', desc: 'CI/CD Pipelines ×2.5', cost: 120000, type: 'gen', target: 'pipeline', mult: 2.5 },
  { id: 'u_san', name: 'Fibre Channel SAN', desc: 'Alle Generatoren ×2', cost: 400000, type: 'global', mult: 2 },
  { id: 'u_ipv6', name: 'IPv6 Everywhere', desc: 'Alle Generatoren ×2.5', cost: 2500000, type: 'global', mult: 2.5 },
];

const SKILL_DEFS = [
  { id: 's_headstart', name: 'Headstart: Bash', desc: 'Startet nach jedem Release mit +5 Bash-Skripten pro Level.', maxLevel: 10, baseCost: 2, costStep: 2 },
  { id: 's_firewall', name: 'Firewall-Hardening', desc: 'Jeder Hacker-Malus wirkt 1% schwächer pro Level.', maxLevel: 6, baseCost: 3, costStep: 3 },
  { id: 's_discount', name: 'Schlanke Infra', desc: 'Senkt den Kostenanstieg der Generatoren leicht pro Level.', maxLevel: 4, baseCost: 8, costStep: 8 },
  { id: 's_offline', name: 'Offline-Overclock', desc: 'Erhöht deinen Offline-Ertrag um +10% pro Level.', maxLevel: 5, baseCost: 4, costStep: 4 },
];

const ACHIEVEMENT_DEFS = [
  { id: 'a_first_commit', name: 'Hello World', desc: 'Erreiche 100 Lifetime-Commits.', check: s => s.lifetimeCommits >= 100 },
  { id: 'a_scripts_100', name: 'Shell-Meister', desc: 'Besitze 100 Bash-Skripte.', check: s => (s.generators.find(g => g.id === 'script')?.count || 0) >= 100 },
  { id: 'a_homelab', name: 'Homelab steht', desc: 'Besitze mindestens 1 Mini-Server (NUC).', check: s => (s.generators.find(g => g.id === 'nuc')?.count || 0) >= 1 },
  { id: 'a_100k', name: 'Six Figures', desc: 'Erreiche 100 K Lifetime-Commits.', check: s => s.lifetimeCommits >= 100000 },
  { id: 'a_prestige', name: 'Release Manager', desc: 'Veröffentliche dein erstes Major Release.', check: s => s.releaseCount >= 1 },
  { id: 'a_event', name: 'Hotfix Hero', desc: 'Löse mindestens ein Event aus.', check: s => s.eventsTriggered >= 1 },
  { id: 'a_hack_defend', name: 'Blue Team', desc: 'Wehre erfolgreich ein Hacker-Event ab.', check: s => s.hacksDefended >= 1 },
  { id: 'a_10m', name: 'Infra-Legende', desc: 'Erreiche 10 M Lifetime-Commits.', check: s => s.lifetimeCommits >= 10000000 },
];

const HACK_SCENARIOS = [
  { type: 'click', title: 'SSH Brute-Force', desc: 'Botnet hämmert auf Port 22. Schnell patchen!', clicks: 6, durationSec: 13 },
  { type: 'click', title: 'Supply-Chain-Inject', desc: 'Verdächtiges Paket im Mirror erkannt.', clicks: 8, durationSec: 14 },
  {
    type: 'choice',
    title: 'Firewall-Alarm: Port 22',
    desc: 'Unbekannte IPs fluten SSH. Welche Maßnahme hilft sofort?',
    durationSec: 15,
    options: [
      { label: 'fail2ban aktivieren', ok: true },
      { label: 'Port 22 für alle öffnen', ok: false },
      { label: 'rm -rf /var/log/*', ok: false },
    ],
  },
  {
    type: 'choice',
    title: 'Verdächtiger Cronjob',
    desc: 'Ein fremder Job zieht alle 60s Daten ab. Was tun?',
    durationSec: 15,
    options: [
      { label: 'crontab -e & entfernen', ok: true },
      { label: 'chmod 777 /etc/shadow', ok: false },
      { label: 'Swap deaktivieren', ok: false },
    ],
  },
  {
    type: 'choice',
    title: 'Abgelaufenes TLS-Zertifikat',
    desc: 'Dein Reverse-Proxy warnt. Womit erneuerst du es sauber?',
    durationSec: 15,
    options: [
      { label: 'ACME / Certbot renew', ok: true },
      { label: 'HTTPS komplett abschalten', ok: false },
      { label: 'DNS-Cache löschen', ok: false },
    ],
  },
];

let buyMode = 1;
let rightTab = 'infra';
let soundEnabled = true;
let audioCtx = null;
let commitIdx = 0;
let activeEvent = null;
let pendingEvent = null;
let nextEventAt = Date.now() + 45000;
let activeHack = null;
let nextHackAt = Date.now() + 85000;
let penalties = [];
let modalMode = 'export';

function playTone(freq, duration = 0.045, type = 'triangle', gainVal = 0.04) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {}
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  const btn = document.getElementById('sound-btn');
  btn.textContent = soundEnabled ? 'Sound: AN' : 'Sound: AUS';
  btn.classList.toggle('active', soundEnabled);
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getSkillLevel(id) {
  return (state && state.skills && state.skills[id]) ? state.skills[id] : 0;
}

function getSkillCost(def) {
  return def.baseCost + getSkillLevel(def.id) * def.costStep;
}

function createFreshState(keepMeta = null) {
  const skills = keepMeta && keepMeta.skills ? { ...keepMeta.skills } : {};
  const headstartCount = (skills.s_headstart || 0) * 5;
  return {
    schemaVersion: 4,
    commits: 0,
    runCommits: 0,
    lifetimeCommits: keepMeta ? keepMeta.lifetimeCommits : 0,
    stars: keepMeta ? keepMeta.stars : 0,
    releaseCount: keepMeta ? keepMeta.releaseCount : 0,
    eventsTriggered: keepMeta ? keepMeta.eventsTriggered : 0,
    hacksDefended: keepMeta ? keepMeta.hacksDefended : 0,
    offlineReturns: keepMeta ? keepMeta.offlineReturns : 0,
    achievements: keepMeta ? [...keepMeta.achievements] : [],
    skills,
    clickPower: 1,
    globalMult: 1,
    lastTick: Date.now(),
    generators: GEN_DEFS.map(d => ({
      ...d,
      count: d.id === 'script' ? headstartCount : 0,
      progress: 0,
      upMult: 1,
    })),
    upgrades: UPGRADE_DEFS.map(u => ({ ...u, bought: false })),
  };
}

let state = loadGame();

function formatNum(n) {
  if (n < 1000) return Math.floor(n).toLocaleString('de-DE');
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let i = -1;
  let val = n;
  while (val >= 1000 && i < units.length - 1) { val /= 1000; i++; }
  return val.toFixed(val < 10 ? 2 : 1).replace('.', ',') + ' ' + units[i];
}

function getVersionLabel(r) { return r === 0 ? 'v0.1' : r < 9 ? `v0.${r + 1}` : `v${r - 8}.0`; }
function getStarBonusPercent() { return Math.round(state.stars * STAR_BONUS_PER_STAR * 100); }
function getStarMult() { return 1 + state.stars * STAR_BONUS_PER_STAR; }
function getAchievementMult() { return 1 + state.achievements.length * 0.02; }
function getEventMult() { return activeEvent && Date.now() < activeEvent.endsAt ? activeEvent.mult : 1; }
function getCostGrowth() { return Math.max(1.10, 1.15 - getSkillLevel('s_discount') * 0.01); }

function getPenaltyMult() {
  const now = Date.now();
  penalties = penalties.filter(t => t > now);
  if (!penalties.length) return 1;
  const perStackLoss = Math.max(0.01, BASE_PENALTY_STEP - getSkillLevel('s_firewall') * 0.01);
  return Math.max(MIN_PENALTY_MULT, 1 - penalties.length * perStackLoss);
}

function getPendingStars() {
  if (state.runCommits < STAR_THRESHOLD) return 0;
  return Math.max(0, Math.floor(Math.pow(state.runCommits / STAR_THRESHOLD, 0.45)));
}

function getMilestoneMult(count) { return MILESTONES.reduce((m, x) => count >= x ? m * 2 : m, 1); }
function getNextMilestone(count) { return MILESTONES.find(x => count < x) || null; }

function getGenCost(gen, amount = 1) {
  const growth = getCostGrowth();
  let total = 0;
  for (let i = 0; i < amount; i++) total += Math.floor(gen.baseCost * Math.pow(growth, gen.count + i));
  return total;
}

function getMaxBuyInfo(gen) {
  const growth = getCostGrowth();
  let amount = 0;
  let total = 0;
  while (amount < 500) {
    const nextCost = Math.floor(gen.baseCost * Math.pow(growth, gen.count + amount));
    if (total + nextCost > state.commits) break;
    total += nextCost;
    amount += 1;
  }
  return { amount, total };
}

function getGenPurchaseInfo(gen) {
  if (buyMode === 'max') {
    const { amount, total } = getMaxBuyInfo(gen);
    if (amount > 0) return { amount, cost: total, canBuy: true };
    return { amount: 1, cost: getGenCost(gen, 1), canBuy: false };
  }
  const cost = getGenCost(gen, buyMode);
  return { amount: buyMode, cost, canBuy: state.commits >= cost };
}

function getGenCps(gen) {
  return gen.count * gen.baseCps * gen.upMult * getMilestoneMult(gen.count) * state.globalMult * getStarMult() * getAchievementMult() * getEventMult() * getPenaltyMult();
}

function getTotalCps() { return state.generators.reduce((s, g) => s + getGenCps(g), 0); }

function getCurrentRank() {
  let rank = RANKS[0].name;
  for (const r of RANKS) if (state.lifetimeCommits >= r.min) rank = r.name;
  return rank;
}

function setRightTab(tab) {
  rightTab = tab;
  document.getElementById('tab-infra').classList.toggle('active', tab === 'infra');
  document.getElementById('tab-skills').classList.toggle('active', tab === 'skills');
  document.getElementById('tab-ach').classList.toggle('active', tab === 'ach');
  document.getElementById('buy-mode-group').classList.toggle('hidden', tab !== 'infra');
  document.getElementById('generators-list').classList.toggle('hidden', tab !== 'infra');
  document.getElementById('skills-panel').classList.toggle('hidden', tab !== 'skills');
  document.getElementById('achievements-panel').classList.toggle('hidden', tab !== 'ach');
  if (tab === 'skills') renderSkills();
  if (tab === 'ach') renderAchievements();
}

function evaluateAchievements() {
  let unlockedNew = false;
  for (const def of ACHIEVEMENT_DEFS) {
    if (!state.achievements.includes(def.id) && def.check(state)) {
      state.achievements.push(def.id);
      unlockedNew = true;
    }
  }
  if (unlockedNew) {
    playTone(920, 0.18, 'triangle', 0.05);
    renderAchievements();
  }
}

function manualClick(e) {
  const gain = state.clickPower * state.globalMult * getStarMult() * getAchievementMult() * getEventMult() * getPenaltyMult();
  state.commits += gain;
  state.runCommits += gain;
  state.lifetimeCommits += gain;
  playTone(420 + (commitIdx % 4) * 35, 0.035, 'square', 0.018);

  commitIdx = (commitIdx + 1) % COMMIT_MSGS.length;
  document.getElementById('commit-msg').textContent = COMMIT_MSGS[commitIdx];

  const el = document.createElement('div');
  el.className = 'float-num mono';
  el.textContent = `+${formatNum(gain)}`;
  el.style.left = `${e.clientX + (Math.random() * 20 - 10)}px`;
  el.style.top = `${e.clientY - 12}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 750);

  evaluateAchievements();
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
  if (getMilestoneMult(gen.count) > prevMult) playTone(780, 0.14, 'triangle', 0.05);
  else playTone(520, 0.05, 'sine', 0.03);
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
  playTone(660, 0.12, 'triangle', 0.045);
  renderUpgrades();
  renderGenerators();
  updateUI();
  saveGame();
}

function buySkill(id) {
  const def = SKILL_DEFS.find(s => s.id === id);
  if (!def) return;
  const lvl = getSkillLevel(id);
  if (lvl >= def.maxLevel) return;
  const cost = getSkillCost(def);
  if (state.stars < cost) return;
  state.stars -= cost;
  state.skills[id] = lvl + 1;

  if (id === 's_headstart') {
    const scriptGen = state.generators.find(g => g.id === 'script');
    if (scriptGen) scriptGen.count += 5;
  }

  playTone(760, 0.14, 'triangle', 0.05);
  renderSkills();
  renderGenerators();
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
    playTone(880, 0.16, 'triangle', 0.05);
  } else {
    activeEvent = { kind: 'boost', mult: pendingEvent.mult, endsAt: Date.now() + pendingEvent.durationSec * 1000 };
    playTone(620, 0.15, 'sawtooth', 0.03);
  }
  pendingEvent = null;
  nextEventAt = Date.now() + 75000;
  document.getElementById('event-banner').classList.add('hidden');
  evaluateAchievements();
  updateUI();
  saveGame();
}

function winHack() {
  const reward = Math.max(50, getTotalCps() * 14);
  state.commits += reward;
  state.runCommits += reward;
  state.lifetimeCommits += reward;
  state.hacksDefended += 1;
  activeHack = null;
  nextHackAt = Date.now() + 105000;
  document.getElementById('hack-banner').classList.add('hidden');
  playTone(960, 0.18, 'triangle', 0.05);
  evaluateAchievements();
  updateUI();
  saveGame();
}

function defendHack() {
  if (!activeHack || activeHack.type !== 'click') return;
  activeHack.clicksDone += 1;
  playTone(540 + activeHack.clicksDone * 45, 0.04, 'square', 0.025);
  if (activeHack.clicksDone >= activeHack.clicksNeeded) {
    winHack();
    return;
  }
  updateHackUI();
}

function pickHackChoice(idx) {
  if (!activeHack || activeHack.type !== 'choice') return;
  const opt = activeHack.options[idx];
  if (opt && opt.ok) {
    winHack();
  } else {
    failHack();
  }
}

function failHack() {
  if (!activeHack) return;
  activeHack = null;
  nextHackAt = Date.now() + 95000;
  document.getElementById('hack-banner').classList.add('hidden');
  if (penalties.length < 6) {
    penalties.push(Date.now() + PENALTY_DURATION_MS);
  }
  playTone(190, 0.25, 'sawtooth', 0.045);
  updateUI();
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

function doPrestige() {
  const pending = getPendingStars();
  if (pending <= 0) return;
  const nextVer = getVersionLabel(state.releaseCount + 1);
  const bonusPct = Math.round(pending * STAR_BONUS_PER_STAR * 100);
  if (!confirm(`Neues Release ${nextVer} veröffentlichen? Du erhältst +${pending} ★ (+${bonusPct}%).`)) return;
  state = createFreshState({
    lifetimeCommits: state.lifetimeCommits,
    stars: state.stars + pending,
    releaseCount: state.releaseCount + 1,
    eventsTriggered: state.eventsTriggered,
    hacksDefended: state.hacksDefended,
    offlineReturns: state.offlineReturns,
    achievements: state.achievements,
    skills: state.skills,
  });
  evaluateAchievements();
  renderUpgrades();
  renderGenerators();
  renderSkills();
  renderAchievements();
  updateUI();
  saveGame();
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
  const modal = document.getElementById('save-modal');
  const title = document.getElementById('save-modal-title');
  const desc = document.getElementById('save-modal-desc');
  const area = document.getElementById('save-modal-area');
  const status = document.getElementById('save-modal-status');
  const primary = document.getElementById('save-modal-primary');
  status.style.color = '#34d399';
  status.textContent = '';

  if (mode === 'export') {
    title.textContent = 'Spielstand Export';
    desc.textContent = 'Kopiere diesen Code, um deinen Fortschritt im Browser zu sichern oder zu übertragen.';
    area.value = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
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

function closeSaveModal(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('save-modal').classList.add('hidden');
}

async function submitSaveModal() {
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

  try {
    const json = decodeURIComponent(escape(atob(area.value.trim())));
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed.commits !== 'number' || !Array.isArray(parsed.generators)) {
      throw new Error('invalid');
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
    state = loadGame();
    evaluateAchievements();
    renderUpgrades();
    renderGenerators();
    renderSkills();
    renderAchievements();
    updateUI();
    status.style.color = '#34d399';
    status.textContent = 'Spielstand importiert.';
    setTimeout(() => closeSaveModal(), 600);
  } catch {
    status.style.color = '#f87171';
    status.textContent = 'Ungültiger Spielstand-Code.';
  }
}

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
            <span class="gen-count mono">${gen.count}</span>
          </div>
          <p class="gen-desc">${gen.desc}</p>
        </div>
        <button id="buy-${gen.id}" class="buy-btn mono ${info.canBuy ? 'ready' : ''}" onclick="buyGenerator('${gen.id}')">
          +${info.amount} · ${formatNum(info.cost)}
        </button>
      </div>
      <div class="bar-row">
        <div class="bar-track"><div id="bar-${gen.id}" class="bar-fill" style="width:${gen.progress * 100}%"></div></div>
        <span class="bar-cps mono">${formatNum(getGenCps(gen))} / s</span>
      </div>
      <div class="mile-row mono">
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
    btn.onclick = () => buyUpgrade(up.id);
    btn.innerHTML = `
      <div>
        <div style="font-size:12px;font-weight:600;color:#e4e4e7">${up.name}</div>
        <div style="font-size:11px;color:#71717a">${up.desc}</div>
      </div>
      <span class="mono" style="font-size:12px;font-weight:600;color:#34d399">${formatNum(up.cost)}</span>
    `;
    container.appendChild(btn);
  }
}

function renderSkills() {
  const container = document.getElementById('skills-list');
  if (!container) return;
  document.getElementById('skill-stars-avail').textContent = `${state.stars} ★`;
  container.innerHTML = '';
  for (const def of SKILL_DEFS) {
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
          <span class="mono" style="color:${isMax ? '#34d399' : '#fcd34d'}">Lvl ${lvl}/${def.maxLevel}</span>
        </div>
        <div class="ach-desc">${def.desc}</div>
      </div>
      <div class="skill-foot">
        <span class="mono" style="font-size:11px;color:#a1a1aa">${isMax ? 'Maximum erreicht' : `Kosten: ${cost} ★`}</span>
        <button class="buy-btn amber mono ${canBuy ? 'ready' : ''}" onclick="buySkill('${def.id}')" ${canBuy ? '' : 'disabled'}>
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
  if (prog) prog.textContent = `${unlocked} / ${ACHIEVEMENT_DEFS.length}`;
  if (bonus) bonus.textContent = `+${unlocked * 2}%`;
  if (tabCount) tabCount.textContent = `${unlocked}/${ACHIEVEMENT_DEFS.length}`;

  container.innerHTML = '';
  for (const def of ACHIEVEMENT_DEFS) {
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
  if (tabCount) tabCount.textContent = `${state.achievements.length}/${ACHIEVEMENT_DEFS.length}`;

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
      if (buyMode === 'max') {
        btn.textContent = `+${info.amount} · ${formatNum(info.cost)}`;
      }
    }
  }
  for (const up of state.upgrades) {
    if (up.bought) continue;
    const btn = document.getElementById(`up-${up.id}`);
    if (btn) btn.classList.toggle('ready', state.commits >= up.cost);
  }
}

function saveGame() {
  state.lastTick = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  const ind = document.getElementById('save-indicator');
  ind.style.opacity = '1';
  setTimeout(() => { ind.style.opacity = '0'; }, 1200);
}

function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY);
  if (!raw) return createFreshState();
  try {
    const parsed = JSON.parse(raw);
    const fresh = createFreshState();
    fresh.commits = parsed.commits || 0;
    fresh.lifetimeCommits = parsed.lifetimeCommits || parsed.totalCommits || 0;
    fresh.runCommits = parsed.schemaVersion >= 3
      ? (parsed.runCommits || 0)
      : Math.min(fresh.commits, STAR_THRESHOLD * 2);
    fresh.stars = parsed.schemaVersion >= 3
      ? (parsed.stars || 0)
      : Math.min(parsed.stars || 0, MAX_MIGRATED_STARS);
    fresh.releaseCount = parsed.releaseCount || 0;
    fresh.eventsTriggered = parsed.eventsTriggered || 0;
    fresh.hacksDefended = parsed.hacksDefended || 0;
    fresh.offlineReturns = parsed.offlineReturns || 0;
    fresh.achievements = Array.isArray(parsed.achievements) ? parsed.achievements : [];
    fresh.skills = parsed.skills && typeof parsed.skills === 'object' ? { ...parsed.skills } : {};
    fresh.clickPower = parsed.clickPower || 1;
    fresh.globalMult = parsed.globalMult || 1;
    for (const g of fresh.generators) {
      const old = (parsed.generators || []).find(x => x.id === g.id);
      if (old) { g.count = old.count || 0; g.progress = old.progress || 0; g.upMult = old.upMult || 1; }
    }
    for (const u of fresh.upgrades) {
      const old = (parsed.upgrades || []).find(x => x.id === u.id);
      if (old && old.bought) u.bought = true;
    }
    const now = Date.now();
    const cappedSec = Math.min(Math.max(0, (now - (parsed.lastTick || now)) / 1000), 86400);
    const offlineMult = 1 + (fresh.skills.s_offline || 0) * 0.10;
    const cps = fresh.generators.reduce((s, g) => s + g.count * g.baseCps * g.upMult * getMilestoneMult(g.count) * fresh.globalMult * (1 + fresh.stars * STAR_BONUS_PER_STAR) * (1 + fresh.achievements.length * 0.02), 0);
    if (cappedSec > 10 && cps > 0) {
      const gained = cps * cappedSec * offlineMult;
      fresh.commits += gained; fresh.runCommits += gained; fresh.lifetimeCommits += gained;
      fresh.offlineReturns += 1;
      setTimeout(() => {
        document.getElementById('offline-banner').classList.remove('hidden');
        document.getElementById('offline-text').textContent = `Deine Infrastruktur lief ${Math.floor(cappedSec)}s weiter und hat +${formatNum(gained)} Commits erzeugt.`;
      }, 200);
    }
    fresh.lastTick = now;
    return fresh;
  } catch { return createFreshState(); }
}

function resetGame() {
  if (!confirm('Spielstand wirklich komplett inklusive Stars, Skills & Achievements zurücksetzen?')) return;
  localStorage.removeItem(SAVE_KEY);
  localStorage.removeItem(OLD_SAVE_KEY);
  penalties = [];
  activeHack = null;
  state = createFreshState();
  renderUpgrades(); renderGenerators(); renderSkills(); renderAchievements(); updateUI();
}

function spawnHackEvent(now) {
  const sc = HACK_SCENARIOS[Math.floor(Math.random() * HACK_SCENARIOS.length)];
  const banner = document.getElementById('hack-banner');
  const patchBtn = document.getElementById('hack-btn');
  const choicesEl = document.getElementById('hack-choices');
  document.getElementById('hack-title').textContent = sc.title;
  document.getElementById('hack-desc').textContent = sc.desc;

  if (sc.type === 'choice') {
    const shuffled = shuffle(sc.options);
    activeHack = {
      type: 'choice',
      options: shuffled,
      totalMs: sc.durationSec * 1000,
      endsAt: now + sc.durationSec * 1000,
    };
    patchBtn.classList.add('hidden');
    choicesEl.classList.remove('hidden');
    choicesEl.innerHTML = shuffled.map((opt, idx) =>
      `<button class="hack-choice-btn mono" onclick="pickHackChoice(${idx})">${opt.label}</button>`
    ).join('');
  } else {
    activeHack = {
      type: 'click',
      clicksDone: 0,
      clicksNeeded: sc.clicks,
      totalMs: sc.durationSec * 1000,
      endsAt: now + sc.durationSec * 1000,
    };
    choicesEl.classList.add('hidden');
    choicesEl.innerHTML = '';
    patchBtn.classList.remove('hidden');
  }

  banner.classList.remove('hidden');
  playTone(260, 0.16, 'sawtooth', 0.035);
  updateHackUI();
}

setInterval(() => {
  const now = Date.now();
  const dt = (now - state.lastTick) / 1000;
  state.lastTick = now;

  for (const gen of state.generators) {
    if (gen.count <= 0) continue;
    gen.progress += dt / gen.cycleSec;
    if (gen.progress >= 1) {
      const cycles = Math.floor(gen.progress);
      gen.progress -= cycles;
      const payout = getGenCps(gen) * gen.cycleSec * cycles;
      state.commits += payout; state.runCommits += payout; state.lifetimeCommits += payout;
    }
  }

  if (!pendingEvent && !activeEvent && now >= nextEventAt && state.lifetimeCommits >= 150) {
    const isBoost = Math.random() < 0.6;
    pendingEvent = isBoost
      ? { kind: 'boost', mult: 3, durationSec: 30 }
      : { kind: 'bounty', bonus: Math.max(100, getTotalCps() * 25) };
    const banner = document.getElementById('event-banner');
    document.getElementById('event-title').textContent = isBoost ? 'PR gemerged (×3 Boost)' : 'Hotfix-Bounty entdeckt';
    document.getElementById('event-desc').textContent = isBoost ? '30 Sekunden lang dreifacher Output auf alles.' : `Sofort +${formatNum(pendingEvent.bonus)} Commits einsammeln.`;
    document.getElementById('event-action').textContent = isBoost ? 'Boost starten' : 'Einsammeln';
    banner.classList.remove('hidden');
  }

  if (!activeHack && now >= nextHackAt && state.lifetimeCommits >= 1000) {
    spawnHackEvent(now);
  } else if (activeHack) {
    if (now >= activeHack.endsAt) {
      failHack();
    } else {
      updateHackUI();
    }
  }

  evaluateAchievements();
  updateUI();
}, 50);

setInterval(saveGame, 5000);
evaluateAchievements();
renderUpgrades(); renderGenerators(); renderSkills(); renderAchievements(); updateUI();
