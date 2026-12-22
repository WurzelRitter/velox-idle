async function initGame() {
  const [generators, upgrades, skills, research, achievements, hacks] = await Promise.all([
    loadJsonSafe('./data/generators.json', FALLBACK_GENERATORS),
    loadJsonSafe('./data/upgrades.json', FALLBACK_UPGRADES),
    loadJsonSafe('./data/skills.json', FALLBACK_SKILLS),
    loadJsonSafe('./data/research.json', FALLBACK_RESEARCH),
    loadJsonSafe('./data/achievements.json', FALLBACK_ACHIEVEMENTS),
    loadJsonSafe('./data/hacks.json', FALLBACK_HACKS),
  ]);
  defs = { generators, upgrades, skills, research, achievements, hacks };

  state = loadGame();
  // Persist offline rewards and the refreshed timestamp immediately to prevent reload farming.
  saveGame();
  clearDomCache(false);
  bindEvents();
  evaluateAchievements();
  renderUpgrades();
  renderGenerators();
  renderSkills();
  renderResearch();
  renderAchievements();
  updateUI();

  if (!loopStarted) {
    loopStarted = true;
    setInterval(tick, 200);
    setInterval(saveGame, 20000);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initGame();
});
