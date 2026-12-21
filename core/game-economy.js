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
function getCostGrowth() { return Math.max(1.10, 1.15 - getSkillEffectSum('cost_growth_reduction')); }

function getPenaltyMult() {
  const now = Date.now();
  penalties = penalties.filter(t => t > now);
  if (!penalties.length) return 1;
  const perStackLoss = Math.max(0.01, BASE_PENALTY_STEP - getSkillEffectSum('penalty_reduction'));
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


function getStarsForLevelUp(currentLevel) {
  const level = Math.max(1, Number(currentLevel) || 1);
  return Math.min(MAX_STARS_PER_LEVEL_UP, level);
}

function getStarsForLevelRange(fromLevel, toLevel) {
  let total = 0;
  for (let lvl = fromLevel; lvl < toLevel; lvl++) {
    total += getStarsForLevelUp(lvl);
  }
  return total;
}