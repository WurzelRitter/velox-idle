const SAVE_KEY = 'veloxos_idle_save_v2';
const OLD_SAVE_KEY = 'veloxos_idle_save_v1';
const MILESTONES = [10, 25, 50, 100, 200, 500];
const STAR_THRESHOLD = 10000000;
const STAR_BONUS_PER_STAR = 0.03;
const MAX_STARS_PER_RELEASE = 5;
const MAX_MIGRATED_STARS = 120;
const FALLBACK_OPERATIONS = { campaigns: [], milestones: [], directives: [] };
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

const FALLBACK_GENERATORS = [
  { id: 'script', tier: 'Tier 1 · Dev', name: 'Bash-Skript', desc: 'Automatisiert nervige Routineklicks.', baseCost: 15, baseCps: 0.5, cycleSec: 1.0 },
];
const FALLBACK_UPGRADES = [
  { id: 'u_mech', name: 'Mechanische Tastatur', desc: 'Klick-Kraft ×2', cost: 50, type: 'click', mult: 2 },
];
const FALLBACK_SKILLS = [
  { id: 's_headstart', name: 'Headstart: Bash', desc: 'Startet nach jedem Release mit +5 Bash-Skripten pro Level.', maxLevel: 10, baseCost: 2, costStep: 2, effect: { type: 'headstart_gen', target: 'script', perLevel: 5 } },
];
const FALLBACK_RESEARCH = [
  { id: 'r_auto_pipeline', category: 'Automation', icon: 'automation', name: 'Pipeline Orchestration', desc: 'Automatisierte Abläufe steigern die gesamte Commit-Produktion.', maxLevel: 5, baseCost: 2, costStep: 2, effect: { type: 'production_mult', perLevel: 0.04 }, effectLabel: '+4% Gesamtproduktion je Level' },
];
const FALLBACK_ACHIEVEMENTS = [
  { id: 'a_first_commit', name: 'Hello World', desc: 'Erreiche 100 Lifetime-Commits.', rule: { metric: 'lifetimeCommits', op: '>=', value: 100 } },
];
const FALLBACK_HACKS = [
  { type: 'click', title: 'SSH Brute-Force', desc: 'Botnet hämmert auf Port 22. Schnell patchen!', clicks: 6, durationSec: 13 },
];

let defs = {
  generators: [...FALLBACK_GENERATORS],
  upgrades: [...FALLBACK_UPGRADES],
  skills: [...FALLBACK_SKILLS],
  research: [...FALLBACK_RESEARCH],
  operations: { ...FALLBACK_OPERATIONS },
  achievements: [...FALLBACK_ACHIEVEMENTS],
  hacks: [...FALLBACK_HACKS],
};

let state = null;
let buyMode = 1;
let rightTab = 'infra';
let soundEnabled = true;
let audioCtx = null;
let audioMaster = null;
let commitIdx = 0;
let activeEvent = null;
let pendingEvent = null;
let nextEventAt = Date.now() + 45000;
let activeHack = null;
let hackResolved = false;
let nextHackAt = Date.now() + 85000;
let penalties = [];
let modalMode = 'export';
let pendingConfirmAction = null;
let loopStarted = false;
let lastOperationsRenderAt = 0;
