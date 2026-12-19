# Oakdale Bestiary: Hold'em

Monster collecting meets heads-up poker. Open `index.html` in a browser; there's no build step.

## Rules in one minute

- **Monsters** have one Power number (1–6) and a type. 🔥 Fire beats 🌿 Grove, Grove beats 🪨 Stone, Stone beats Fire.
- **Your army:** 6 monsters, total Power ≤ 24. Both armies are public.
- **Each hand:**
  1. Blinds are posted. They rise every 4 hands: 1/2 → 2/4 → 3/6 → 5/10 → 8/16 → 12/24.
  2. You're dealt 2 random monsters from your army and send one, face down.
  3. Betting: check, bet, call, raise or fold. Every bet is the size of the big blind.
  4. An Arena card is revealed: a matching type gets +1. Then a second round of betting.
  5. Showdown: Power, +2 if your type beats theirs, +1 Arena. Higher total wins the pot. **The loser's monster dies** and its keeper pays the winner a bounty equal to its Power. A tie splits the pot and both fighters die.
- **Folding** saves your monster (and keeps it secret) but loses your bets.
- **You're out** when you have no supplies (blinded out) or no monsters.

Each of your cards shows its chance of winning a showdown against the rival's team, using public information only.

## Code

| File | Purpose |
|---|---|
| `js/config.js` | All numbers: supplies, army size, power cap, blind schedule, bonuses, bounty. |
| `js/data.js` | Monsters, types, Arena deck. |
| `js/engine.js` | Seeded state machine for hands and betting. `viewFor(p)` hides the opponent's dealt cards and fighter. |
| `js/ai.js` | Rival AI: Aggressive, Cautious, Tricky. |
| `js/ui.js`, `css/style.css`, `js/art.js` | Interface, styles, original ink art. |

```bash
node tests/rules.test.js
node tests/simulate.js 900
```

The first, more complex version of the game is in the git history (commit "Playable Oakdale Bestiary prototype").
