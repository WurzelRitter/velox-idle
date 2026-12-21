// Application bootstrap. All game modules are loaded in dependency order by index.html.
async function initGame() {
  const [generators, upgrades, skills, achievements, hacks] = await Promise.all([
    loadJsonSafe('./data/generators.json', FALLBACK_GENERATORS),
    loadJsonSafe('./data/upgrades.json', FALLBACK_UPGRADES),
    loadJsonSafe('./data/skills.json', FALLBACK_SKILLS),
    loadJsonSafe('./data/achievements.json', FALLBACK_ACHIEVEMENTS),
    loadJsonSafe('./data/hacks.json', FALLBACK_HACKS),
  ]);
  defs = { generators, upgrades, skills, achievements, hacks };

  state = loadGame();
  // Offline-Ertrag sofort festschreiben, damit ein schneller Reload ihn nicht erneut vergütet.
  saveGame();
  bindEvents();
  evaluateAchievements();
  renderUpgrades();
  renderGenerators();
  renderSkills();
  renderAchievements();
  updateUI();
  renderRestoredRuntime();

  if (!loopStarted) {
    loopStarted = true;
    setInterval(tick, 50);
    setInterval(saveGame, 5000);
  }
}

initGame();
