# Oakdale Bestiary

A browser prototype of a monster battle card game: poker-style bluffing, collectible monsters and survival-style resource management. One human against an AI rival over 8 encounters.

Open `index.html` in a browser (no build step, no dependencies).

## Layout

| File | Purpose |
|---|---|
| `js/config.js` | All balance numbers: starting supplies, roster size, rating cap, rounds, upkeep rounds, commit limits, modifiers, dice/probability scaling. |
| `js/data.js` | Monster, ability, tactic and environment definitions. Ability rules are small hooks so new cards need no engine changes. |
| `js/engine.js` | Seeded, deterministic state machine (`Game`). Players `submit()` a payload per phase; AI payloads are computed from `viewFor(player)`, which strips hidden information. |
| `js/ai.js` | AI opponent with Aggressive / Conservative / Deceptive personalities. |
| `js/ui.js`, `css/style.css`, `js/art.js`, `js/rules-text.js` | Interface, styling, original SVG ink art, in-game rules reference. |
| `tests/rules.test.js` | Rule checks (probabilities, modifiers, tactics order, Force Field/Confuse, Sabotage, Regenerate, upkeep, hidden-info view). |
| `tests/simulate.js` | Headless AI-vs-AI matches for invariants and rough balance stats. |

```bash
node tests/rules.test.js
node tests/simulate.js 300
```

Debug mode (title screen or top bar) reveals every card, the AI's reasoning in the chronicle, upcoming hidden environment cards and true odds. A seed replays the same shuffles and dice. `window.oakdale.game` exposes the live engine in the console.

## Rule interpretations made for the prototype

- Confuse suppresses all abilities of its target except Forage (including Force Field, Swarm and Regenerate); a confused Swarm monster is not a Swarm partner.
- Regenerate triggers automatically when the owner has 2 uncommitted supplies.
- Counter checks supplies after Sabotage.
- Supply assignments are public once committed (Counter needs this).
- Dead monsters that were never revealed stay hidden in constructed mode.
