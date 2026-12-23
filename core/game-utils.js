async function loadJsonSafe(path, fallback) {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (Array.isArray(data)) return data.length ? data : fallback;
    if (data && typeof data === 'object' && Object.keys(data).length > 0) return data;
    return fallback;
  } catch (err) {
    console.warn(`Fallback für ${path}:`, err);
    return fallback;
  }
}

function ensureAudio() {
  if (!soundEnabled) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.connect(audioCtx.destination);
    audioMaster = comp;
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration = 0.045, type = 'triangle', gainVal = 0.04, delaySec = 0) {
  try {
    const ctx = ensureAudio();
    if (!ctx || !audioMaster) return;
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(audioMaster);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  } catch {}
}

function playSfx(kind) {
  if (!soundEnabled) return;
  if (kind === 'click') playTone(320 + (commitIdx % 5) * 28, 0.024, 'sine', 0.022);
  else if (kind === 'buy') playTone(540, 0.055, 'triangle', 0.032);
  else if (kind === 'milestone') {
    playTone(587, 0.14, 'triangle', 0.04, 0);
    playTone(880, 0.18, 'triangle', 0.04, 0.06);
  } else if (kind === 'hack-win') {
    playTone(660, 0.12, 'triangle', 0.045, 0);
    playTone(990, 0.18, 'sine', 0.045, 0.07);
  } else if (kind === 'hack-fail') {
    try {
      const ctx = ensureAudio();
      if (!ctx || !audioMaster) return;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(68, ctx.currentTime + 0.28);
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audioMaster);
      osc.start();
      osc.stop(ctx.currentTime + 0.32);
    } catch {}
  } else if (kind === 'achievement') {
    playTone(784, 0.12, 'triangle', 0.04, 0);
    playTone(1046, 0.22, 'triangle', 0.045, 0.08);
  }
}

function showToast(text, variant = '') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast mono ${variant}`.trim();
  el.textContent = text;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

function pulseBanner(id, cls) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('fx-success', 'fx-fail');
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 600);
}

function encodeSave(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function decodeSave(b64) {
  const bin = atob(b64.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function validateImportPayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Ungültige Datenstruktur');
  }

  const numericLimits = {
    commits: 1e100,
    lifetimeCommits: 1e100,
    totalCommits: 1e100,
    runCommits: 1e100,
    stars: 5000,
    totalStars: 5000,
    releaseCount: 10000,
    eventsTriggered: 1e9,
    hacksDefended: 1e9,
    offlineReturns: 1e9,
    clickPower: 1e12,
    globalMult: 1e12,
    researchPoints: 100000,
  };

  if (parsed.totalStars !== undefined && parsed.stars !== undefined && parsed.totalStars < parsed.stars) {
    throw new Error('Gesamt-Stars dürfen nicht kleiner als verfügbare Stars sein');
  }

  if (typeof parsed.commits !== 'number' || !Number.isFinite(parsed.commits) || parsed.commits < 0) {
    throw new Error('Ungültige Commit-Anzahl');
  }
  for (const [key, max] of Object.entries(numericLimits)) {
    const value = parsed[key];
    if (value !== undefined &&
        (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max)) {
      throw new Error(`Ungültiger Zahlenwert: ${key}`);
    }
  }
  if (parsed.lastTick !== undefined &&
      (typeof parsed.lastTick !== 'number' || !Number.isFinite(parsed.lastTick) ||
       parsed.lastTick < 0 || parsed.lastTick > Date.now() + 86400000)) {
    throw new Error('Ungültiger Speicherzeitpunkt');
  }

  if (!Array.isArray(parsed.generators) || parsed.generators.length === 0 || parsed.generators.length > 100) {
    throw new Error('Ungültige Generator-Daten');
  }

  const generatorIds = new Set();
  for (const gen of parsed.generators) {
    if (!gen || typeof gen !== 'object' || Array.isArray(gen)) {
      throw new Error('Ungültiger Generator-Eintrag');
    }
    if (gen.id !== undefined) {
      if (typeof gen.id !== 'string' || !gen.id || generatorIds.has(gen.id)) {
        throw new Error('Ungültige oder doppelte Generator-ID');
      }
      generatorIds.add(gen.id);
    }
    const limits = { count: 1e9, progress: 0.999999, upMult: 1e9 };
    for (const [key, max] of Object.entries(limits)) {
      const value = gen[key];
      if (value !== undefined &&
          (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max)) {
        throw new Error(`Ungültiger Generator-Wert: ${key}`);
      }
    }
  }

  if (parsed.researchPoints !== undefined &&
      (typeof parsed.researchPoints !== 'number' || !Number.isFinite(parsed.researchPoints) || parsed.researchPoints < 0 || parsed.researchPoints > 100000)) {
    throw new Error('Ungültige Forschungspunkte');
  }
  if (parsed.researchLevels !== undefined &&
      (!parsed.researchLevels || typeof parsed.researchLevels !== 'object' || Array.isArray(parsed.researchLevels))) {
    throw new Error('Ungültige Forschungsdaten');
  }
  if (parsed.researchLevels) {
    for (const [id, value] of Object.entries(parsed.researchLevels)) {
      const def = defs.research.find(item => item.id === id);
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > (def ? def.maxLevel : 1000)) {
        throw new Error('Ungültiger Forschungslevel');
      }
    }
  }

  if (parsed.skills !== undefined &&
      (!parsed.skills || typeof parsed.skills !== 'object' || Array.isArray(parsed.skills))) {
    throw new Error('Ungültige Skill-Daten');
  }
  if (parsed.skills) {
    for (const [id, value] of Object.entries(parsed.skills)) {
      const def = defs.skills.find(skill => skill.id === id);
      const max = def ? def.maxLevel : 1000;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
        throw new Error('Ungültiger Skill-Level');
      }
    }
  }

  if (parsed.upgrades !== undefined &&
      (!Array.isArray(parsed.upgrades) || parsed.upgrades.length > 100)) {
    throw new Error('Ungültige Upgrade-Daten');
  }
  if (parsed.upgrades) {
    const upgradeIds = new Set();
    for (const up of parsed.upgrades) {
      if (!up || typeof up !== 'object' || Array.isArray(up) ||
          (up.id !== undefined && (typeof up.id !== 'string' || !up.id || upgradeIds.has(up.id))) ||
          (up.bought !== undefined && typeof up.bought !== 'boolean')) {
        throw new Error('Ungültiger oder doppelter Upgrade-Eintrag');
      }
      if (up.id) upgradeIds.add(up.id);
    }
  }

  if (parsed.achievements !== undefined &&
      (!Array.isArray(parsed.achievements) || parsed.achievements.length > 1000 ||
       parsed.achievements.some(id => typeof id !== 'string'))) {
    throw new Error('Ungültige Achievement-Daten');
  }
  if (parsed.penalties !== undefined &&
      (!Array.isArray(parsed.penalties) || parsed.penalties.length > 6 ||
       parsed.penalties.some(t => typeof t !== 'number' || !Number.isFinite(t) || t < 0))) {
    throw new Error('Ungültige Malus-Daten');
  }

  if (parsed.runtime !== undefined && parsed.runtime !== null) {
    const runtime = parsed.runtime;
    if (typeof runtime !== 'object' || Array.isArray(runtime)) {
      throw new Error('Ungültige Event-Daten');
    }
    if (runtime.activeEvent !== undefined && runtime.activeEvent !== null) {
      const event = runtime.activeEvent;
      if (event.kind !== 'boost' || !Number.isFinite(event.mult) ||
          !Number.isFinite(event.endsAt) || event.mult < 1 || event.mult > 10) {
        throw new Error('Ungültiges aktives Event');
      }
    }
    if (runtime.pendingEvent !== undefined && runtime.pendingEvent !== null) {
      const event = runtime.pendingEvent;
      if (event.kind === 'boost') {
        if (event.mult !== 3 || event.durationSec !== 30) {
          throw new Error('Ungültiger Boost');
        }
      } else if (event.kind === 'bounty') {
        if (!Number.isFinite(event.bonus) || event.bonus < 0 || event.bonus > Number.MAX_SAFE_INTEGER) {
          throw new Error('Ungültige Bounty');
        }
      } else throw new Error('Unbekannter Event-Typ');
    }
    for (const key of ['nextEventAt', 'nextHackAt']) {
      if (runtime[key] !== undefined && !Number.isFinite(runtime[key])) {
        throw new Error(`Ungültiger Runtime-Zeitpunkt: ${key}`);
      }
    }
    if (runtime.hackResolved !== undefined && typeof runtime.hackResolved !== 'boolean') {
      throw new Error('Ungültiger Hacker-Status');
    }
    if (runtime.activeHack !== undefined && runtime.activeHack !== null) {
      const hack = runtime.activeHack;
      if (typeof hack !== 'object' || Array.isArray(hack) ||
          !Number.isFinite(hack.endsAt) || !Number.isFinite(hack.totalMs)) {
        throw new Error('Ungültiger Hacker-Angriff');
      }
      if (hack.type === 'click') {
        if (!Number.isInteger(hack.clicksDone) || hack.clicksDone < 0 || hack.clicksDone > 1000 ||
            !Number.isInteger(hack.clicksNeeded) || hack.clicksNeeded < 1 || hack.clicksNeeded > 1000 ||
            hack.clicksDone >= hack.clicksNeeded ||
            hack.totalMs < 1000 || hack.totalMs > 300000) {
          throw new Error('Ungültiger Klick-Angriff');
        }
      } else if (hack.type === 'choice') {
        if (!Array.isArray(hack.options) || hack.options.length < 1 || hack.options.length > 20 ||
            hack.totalMs < 1000 || hack.totalMs > 300000 ||
            hack.options.some(opt => !opt || typeof opt !== 'object' ||
              typeof opt.label !== 'string' || opt.label.length > 200 ||
              typeof opt.ok !== 'boolean')) {
          throw new Error('Ungültige Hacker-Auswahl');
        }
      } else throw new Error('Unbekannter Hacker-Angriff');
    }
  }

  return true;
}

function sanitizeNumber(val, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  const btn = document.getElementById('sound-btn');
  btn.textContent = soundEnabled ? 'Sound: AN' : 'Sound: AUS';
  btn.classList.toggle('active', soundEnabled);
  if (soundEnabled) playSfx('buy');
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getSkillLevel(id, sourceState = state) {
  return (sourceState && sourceState.skills && sourceState.skills[id]) ? sourceState.skills[id] : 0;
}

function getSkillCost(def) {
  return def.baseCost + getSkillLevel(def.id) * def.costStep;
}

function getResearchLevel(id, sourceState = state) {
  return sourceState?.researchLevels?.[id] || 0;
}

function getResearchEffectSum(effectType, sourceState = state) {
  return defs.research.reduce((sum, def) => def.effect?.type === effectType
    ? sum + getResearchLevel(def.id, sourceState) * Number(def.effect.perLevel || 0) : sum, 0);
}

function getResearchCost(def) {
  return def.baseCost + getResearchLevel(def.id) * def.costStep;
}

function getSkillEffectSum(effectType, target = null, sourceState = state) {
  let sum = 0;
  for (const def of defs.skills) {
    const eff = def.effect;
    if (!eff || eff.type !== effectType) continue;
    if (target && eff.target !== target) continue;
    sum += getSkillLevel(def.id, sourceState) * Number(eff.perLevel || 0);
  }
  return sum;
}

