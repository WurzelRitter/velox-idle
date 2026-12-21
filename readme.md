# VeloxOS Idle

Kleines, lokales Browser-Idle-Game ohne Telemetrie oder Tracking.

## Projektstruktur

- `index.html` – Layout, Modals und Ladereihenfolge der Skripte (`defer`)
- `style.css` – Stylesheet
- `game.js` – Bootstrap (`initGame()`), lädt die `data/*.json`-Definitionen und startet Loops
- `core/` – Klassische JS-Module in fester Abhängigkeitsreihenfolge:
  `game-config.js` -> `game-utils.js` -> `game-state.js` -> `game-economy.js` -> `game-actions.js` -> `game-render.js` -> `game-runtime.js`
- `data/` – Spielinhalte (`generators.json`, `upgrades.json`, `skills.json`, `achievements.json`, `hacks.json`)
- `Dockerfile` – Kopiert `index.html`, `style.css`, `game.js`, `core/` und `data/` nach `/usr/share/nginx/html/`

## Entwicklung & Deploy

Syntax aller Skripte prüfen:

```bash
node --check game.js core/*.js
```

## Container bauen und starten:
```bash
docker compose up -d --build
```

## Spielstand & Prestige
* Spielstände liegen lokal im localStorage unter veloxos_idle_save_v2 (inkl. Export/Import über das Modal).
* Prestige-Releases vergeben Sterne (★) für dauerhaften Bonus und Skilltree-Punkte.
