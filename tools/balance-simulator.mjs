#!/usr/bin/env node
/**
 * Deterministic, event-free balance simulator for VeloxOS Idle.
 *
 * Run from the repository root:
 *   node tools/balance-simulator.mjs
 *
 * The model treats manual clicking as a configurable continuous input and
 * excludes random events, hacks, penalties, offline rewards and achievements.
 * CLICK_RATE sets manual clicks per second (default: 2). For a comparison
 * matrix, use CLICK_RATES=0,0.5,2,5. A zero-click run needs BOOTSTRAP_COMMITS
 * to fund the first generator; time spent earning that seed is excluded.
 * The model tracks clicks, passive production, upgrades, milestones, prestige
 * and Stars.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const generatorsDef = readJson('data/generators.json');
const upgradesDef = readJson('data/upgrades.json');
const config = readConfig();
const THRESHOLD = config.starThreshold;
const MAX_RELEASES = Number(process.env.RELEASES || 20);
const MAX_STEPS = 2_000_000;
const STRATEGIES = ['roi', 'generator-first', 'upgrade-first'];
const rawClickRates = process.env.CLICK_RATES ?? process.env.CLICK_RATE ?? '2';
const CLICK_RATES = rawClickRates.split(',').map(value => Number(value.trim()));
const BOOTSTRAP_COMMITS = Number(process.env.BOOTSTRAP_COMMITS ?? 0);
if (!CLICK_RATES.length || CLICK_RATES.some(rate => !Number.isFinite(rate) || rate < 0)) {
  throw new Error('CLICK_RATE(S) must contain finite, non-negative numbers.');
}
if (!Number.isFinite(BOOTSTRAP_COMMITS) || BOOTSTRAP_COMMITS < 0) {
  throw new Error('BOOTSTRAP_COMMITS must be a finite, non-negative number.');
}
if (CLICK_RATES.some(rate => rate === 0) && BOOTSTRAP_COMMITS === 0) {
  throw new Error('A zero-click scenario needs BOOTSTRAP_COMMITS to fund the first generator.');
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
}

// Keep the small set of balance constants synchronized with core/game-config.js.
function readConfig() {
  const source = fs.readFileSync(path.join(ROOT, 'core/game-config.js'), 'utf8');
  const read = (name, fallback) => {
    const match = source.match(new RegExp('const ' + name + ' = ([^;]+);'));
    return match ? Number(match[1]) : fallback;
  };
  return {
    starThreshold: read('STAR_THRESHOLD', 10_000_000),
    starBonusPerStar: read('STAR_BONUS_PER_STAR', 0.03),
    maxStarsPerRelease: read('MAX_STARS_PER_RELEASE', 5),
    milestones: [10, 25, 50, 100, 200, 500],
  };
}

function milestoneMult(count) {
  return config.milestones.reduce((mult, milestone) => count >= milestone ? mult * 2 : mult, 1);
}

function releaseTierStars(releaseCount) {
  return Math.min(config.maxStarsPerRelease, Math.max(1, releaseCount + 1));
}

function pendingStars(runCommits, releaseCount) {
  const base = Math.max(0, Math.floor(Math.pow(runCommits / THRESHOLD, 0.45)));
  return Math.max(base, releaseTierStars(releaseCount));
}

function makeRun(totalStars) {
  return {
    balance: BOOTSTRAP_COMMITS,
    runCommits: BOOTSTRAP_COMMITS,
    clickPower: 1,
    globalMult: 1,
    totalStars,
    generators: generatorsDef.map(def => ({ ...def, count: 0, upMult: 1 })),
    upgrades: upgradesDef.map(def => ({ ...def, bought: false })),
    purchaseCounts: { generators: {}, upgrades: [] },
  };
}

function starMult(run) {
  return 1 + run.totalStars * config.starBonusPerStar;
}

function generatorCps(gen, run) {
  return gen.count * gen.baseCps * gen.upMult * milestoneMult(gen.count) *
    run.globalMult * starMult(run);
}

let activeClickRate = 0;

function clickCps(run) {
  return run.clickPower * activeClickRate * run.globalMult * starMult(run);
}

function totalCps(run) {
  return run.generators.reduce((sum, gen) => sum + generatorCps(gen, run), 0) + clickCps(run);
}

function purchaseCandidates(run) {
  const currentCps = totalCps(run);
  const candidates = [];

  for (const gen of run.generators) {
    const cost = Math.floor(gen.baseCost * Math.pow(1.15, gen.count));
    const oldCount = gen.count;
    gen.count += 1;
    const deltaCps = totalCps(run) - currentCps;
    gen.count = oldCount;
    if (Number.isFinite(cost) && deltaCps > 0) {
      candidates.push({ kind: 'generator', id: gen.id, cost, deltaCps, payback: cost / deltaCps });
    }
  }

  for (const upgrade of run.upgrades) {
    if (upgrade.bought) continue;
    let deltaCps = 0;
    if (upgrade.type === 'click') {
      deltaCps = clickCps(run) * (upgrade.mult - 1);
    } else if (upgrade.type === 'global') {
      deltaCps = currentCps * (upgrade.mult - 1);
    } else if (upgrade.type === 'gen') {
      const gen = run.generators.find(item => item.id === upgrade.target);
      if (gen) deltaCps = generatorCps({ ...gen, upMult: gen.upMult * upgrade.mult }, run) -
        generatorCps(gen, run);
    }
    if (deltaCps > 0) {
      candidates.push({
        kind: 'upgrade', id: upgrade.id, cost: upgrade.cost,
        deltaCps, payback: upgrade.cost / deltaCps,
      });
    }
  }
  return candidates;
}

function chooseCandidate(candidates, strategy) {
  const sorted = [...candidates].sort((a, b) => a.payback - b.payback);
  const best = sorted[0];
  if (strategy === 'roi') return best;

  // Bias the purchase category only when its best option is reasonably close
  // to the globally best payback. This avoids pathological upgrade hoarding.
  const preferredKind = strategy === 'generator-first' ? 'generator' : 'upgrade';
  const preferred = sorted.find(item =>
    item.kind === preferredKind && item.payback <= best.payback * 1.5
  );
  return preferred || best;
}

function buy(run, candidate) {
  run.balance -= candidate.cost;
  if (candidate.kind === 'generator') {
    run.generators.find(item => item.id === candidate.id).count += 1;
    run.purchaseCounts.generators[candidate.id] =
      (run.purchaseCounts.generators[candidate.id] || 0) + 1;
  } else {
    const upgrade = run.upgrades.find(item => item.id === candidate.id);
    upgrade.bought = true;
    run.purchaseCounts.upgrades.push(candidate.id);
    if (upgrade.type === 'click') run.clickPower *= upgrade.mult;
    if (upgrade.type === 'global') run.globalMult *= upgrade.mult;
    if (upgrade.type === 'gen') {
      const gen = run.generators.find(item => item.id === upgrade.target);
      if (gen) gen.upMult *= upgrade.mult;
    }
  }
}

function simulate(strategy, clickRate) {
  activeClickRate = clickRate;
  let totalStars = 0;
  let lifetimeSeconds = 0;
  const releases = [];
  let cumulativeLifetimeCommits = 0;

  for (let release = 0; release < MAX_RELEASES; release += 1) {
    const run = makeRun(totalStars);
    // Optional seed commits are available to spend normally. Their clicking
    // time is excluded; otherwise manual clicking generates commits at CLICK_RATE.
    cumulativeLifetimeCommits += BOOTSTRAP_COMMITS;
    const startSeconds = lifetimeSeconds;
    let steps = 0;

    while (run.runCommits < THRESHOLD) {
      if (++steps > MAX_STEPS) throw new Error('Safety limit reached; balance may be pathological.');
      const cps = totalCps(run);
      const candidates = purchaseCandidates(run);
      if (!candidates.length) throw new Error('No productive purchase candidate remains.');

      // Let the strategy choose its next target before advancing time. Waiting
      // only for the cheapest affordable item would make all strategies identical.
      const candidate = chooseCandidate(candidates, strategy);
      if (candidate.cost <= run.balance) {
        buy(run, candidate);
        continue;
      }

      // Advance to the selected purchase threshold, or prestige if it comes first.
      if (cps <= 0) throw new Error('Production stalled before the next purchase.');
      const timeToPurchase = (candidate.cost - run.balance) / cps;
      const timeToPrestige = (THRESHOLD - run.runCommits) / cps;
      const wait = Math.min(timeToPurchase, timeToPrestige);
      if (!Number.isFinite(wait) || wait <= 0) throw new Error('Invalid simulation time step.');
      run.balance += cps * wait;
      run.runCommits += cps * wait;
      cumulativeLifetimeCommits += cps * wait;
      lifetimeSeconds += wait;
    }

    const starsEarned = pendingStars(run.runCommits, release);
    totalStars += starsEarned;
    const boughtUpgrades = run.upgrades.filter(item => item.bought).map(item => item.id);
    const generatorCounts = Object.fromEntries(run.generators.map(item => [item.id, item.count]));
    releases.push({
      release: release + 1,
      seconds: lifetimeSeconds - startSeconds,
      cumulativeHours: lifetimeSeconds / 3600,
      runCommits: run.runCommits,
      starsEarned,
      totalStars,
      permanentBonusPct: totalStars * config.starBonusPerStar * 100,
      endCps: totalCps(run),
      upgrades: boughtUpgrades,
      generators: generatorCounts,
      purchases: run.purchaseCounts,
    });
  }

  return { strategy, releases, lifetimeHours: lifetimeSeconds / 3600, cumulativeLifetimeCommits };
}

function format(value, digits = 2) {
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: digits });
}

for (const clickRate of CLICK_RATES) {
  console.log('\n########################################');
  console.log(`CLICK RATE: ${format(clickRate)} clicks/s · Bootstrap: ${format(BOOTSTRAP_COMMITS)} commits/release`);
  console.log('########################################');

  for (const strategy of STRATEGIES) {
    const result = simulate(strategy, clickRate);
    console.log('\n=== ' + strategy.toUpperCase() + ' ===');
    console.log('Release | Run hours | Total hours | Stars | Bonus | End CPS | Upgrades');
    for (const row of result.releases) {
      console.log([
        String(row.release).padStart(7),
        format(row.seconds / 3600).padStart(10),
        format(row.cumulativeHours).padStart(12),
        String(row.totalStars).padStart(5),
        (format(row.permanentBonusPct, 0) + '%').padStart(6),
        format(row.endCps).padStart(10),
        row.upgrades.length + '/' + upgradesDef.filter(item => item.type !== 'click').length,
      ].join(' | '));
      console.log('  Buys: ' +
        Object.entries(row.purchases.generators).map(([id, count]) => `${id} ×${count}`).join(', ') +
        ' | Upgrades: ' + (row.purchases.upgrades.join(', ') || 'none'));
    }
    console.log('Total simulated time to ' + MAX_RELEASES + ' releases: ' + format(result.lifetimeHours) + ' h');
  }
}
