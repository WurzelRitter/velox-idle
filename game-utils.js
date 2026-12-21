async function loadJsonSafe(path, fallback) {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) && data.length ? data : fallback;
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

  const numericFields = [
    'commits', 'lifetimeCommits', 'totalCommits', 'runCommits', 'stars',
    'releaseCount', 'eventsTriggered', 'hacksDefended', 'offlineReturns',
    'clickPower', 'globalMult', 'lastTick',
  ];

  if (typeof parsed.commits !== 'number' || !Number.isFinite(parsed.commits) || parsed.commits < 0) {
    throw new Error('Ungültige Commit-Anzahl');
  }
  if (!Array.isArray(parsed.generators) || parsed.generators.length === 0 || parsed.generators.length > 100) {
    throw new Error('Ungültige Generator-Daten');
  }

  for (const key of numericFields) {
    if (parsed[key] !== undefined && (typeof parsed[key] !== 'number' || !Number.isFinite(parsed[key]))) {
      throw new Error(`Ungültiger Zahlenwert: ${key}`);
    }
  }

  const hasKnownGenerator = parsed.generators.some(gen =>
    gen && typeof gen === 'object' && !Array.isArray(gen) &&
    typeof gen.id === 'string' && defs.generators.some(def => def.id === gen.id)
  );
  const supportsLegacyOrder = parsed.generators.length === defs.generators.length;
  if (!hasKnownGenerator && !supportsLegacyOrder) {
    throw new Error('Keine bekannten Generatoren gefunden');
  }

  for (const gen of parsed.generators) {
    if (!gen || typeof gen !== 'object' || Array.isArray(gen)) {
      throw new Error('Ungültiger Generator-Eintrag');
    }
    if (gen.id !== undefined && typeof gen.id !== 'string') {
      throw new Error('Ungültige Generator-ID');
    }
    for (const key of ['count', 'progress', 'upMult']) {
      if (gen[key] !== undefined && (typeof gen[key] !== 'number' || !Number.isFinite(gen[key]) || gen[key] < 0)) {
        throw new Error(`Ungültiger Generator-Wert: ${key}`);
      }
    }
  }

  if (parsed.skills !== undefined &&
      (!parsed.skills || typeof parsed.skills !== 'object' || Array.isArray(parsed.skills))) {
    throw new Error('Ungültige Skill-Daten');
  }
  if (parsed.skills) {
    for (const value of Object.values(parsed.skills)) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new Error('Ungültiger Skill-Level');
      }
    }
  }

  if (parsed.upgrades !== undefined && !Array.isArray(parsed.upgrades)) {
    throw new Error('Ungültige Upgrade-Daten');
  }
  if (parsed.upgrades && parsed.upgrades.some(up =>
    !up || typeof up !== 'object' || Array.isArray(up) ||
    (up.id !== undefined && typeof up.id !== 'string') ||
    (up.bought !== undefined && typeof up.bought !== 'boolean')
  )) {
    throw new Error('Ungültiger Upgrade-Eintrag');
  }

  if (parsed.achievements !== undefined &&
      (!Array.isArray(parsed.achievements) || parsed.achievements.some(id => typeof id !== 'string'))) {
    throw new Error('Ungültige Achievement-Daten');
  }
  if (parsed.penalties !== undefined &&
      (!Array.isArray(parsed.penalties) || parsed.penalties.length > 100)) {
    throw new Error('Ungültige Malus-Daten');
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

