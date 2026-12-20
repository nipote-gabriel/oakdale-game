# Cypher of Kingdoms

*Darkness falls across the land. An evil power will end all life unless a creature of the worldly realm gathers the gems that unlock the cypher. Every kingdom is racing for it, because none trusts the others to wield it.*

A browser card game that mixes monster battles and poker. You play against up to three AI kingdoms. Open `index.html` in a browser; there is no build step.

## Goal
Be the first kingdom to hold **5 points in each of the four gems**: Emerald, Sapphire, Topaz and Ruby. A kingdom falls if it can't pay the ante or has no creatures left. The last kingdom standing also wins.

## Setup
- Every kingdom gets a full set of creatures of **power 0–12**. Each creature has a random land: **Forest, Swamp, Desert or Mountain**.
- Opposite lands: **Forest ↔ Desert**, **Swamp ↔ Mountain**.
- The battlefield deck has **16 land cards** (4 of each land) and **26 number cards** (two each of 0–12).
- The gem pile has **40 gems**: four suits × values 1–5 × 2 copies.
- Each kingdom starts with **40 mana**.

## A round
1. **Ante 1 mana.** The next gem's suit is visible.
2. **The gem is revealed** (1–5 points). Pay **1 more mana to opt in**, or sit out.
   - If only one kingdom joins, it takes the gem and the pot.
   - If nobody joins, the pot goes to the bank.
3. **Activate** one living creature, face down.
4. **Two battlefield cards** flip. Then the **first auction**:
   - You can bid, meet the wager, or retreat (fold). Bids go up 1 at a time.
5. **One more card** flips. Then the **second auction**, where bids go up 2 at a time.
   - If everyone else retreats, the last kingdom in wins without revealing its creature.
6. **Showdown.** Each creature rolls 2d6:
   - **Under its power:** a hit.
   - **Exactly its power:** a kill. Every other creature in the showdown dies.
   - **Above its power:** a miss.

### Special creatures
- **0 · Jester**:
  - Fights as a **7** and **flips the rolling**.
  - While a Jester is in the showdown, every creature must roll **over** its number to hit. Rolling exactly the number still kills.
- **1 · Sacrificial Lamb**: if it is killed in a showdown, the creature that killed it dies too. Every creature in the showdown is then dead, and the spoils go to the bank.

### Resting and reactivating
- A creature you activate **rests** after the round.
- To use it again, pay mana equal to its number. The mana goes to the bank.
- The Jester costs 7, the number it fights as.
- You can reactivate creatures at the start of a round or once a round is over.
- Slain creatures are eliminated for good.

### The battlefield
- **+2** to the hit range for each land card that matches the creature's land.
- **−2** to the hit range if the creature's opposite land is on the field (applied once).
- Lands never move the **kill number**, which is always the creature's own number. For example, a Forest 7 with two Forests on the field hits on anything under 11, but only an exact 7 kills.
- **One extra roll** for each number card equal to the creature's power. A kill on any roll counts; otherwise the best hit counts.

### Spoils
| Result | Pot | Gem |
|---|---|---|
| One kill | killer takes all | killer |
| Two or more kills | all those creatures die; pot to the bank | back to the pile |
| A Sacrificial Lamb is killed | its killer dies too; pot to the bank | back to the pile |
| Hits only | the closest strike takes it all; tied closest strikes split it | the closest strike; a tie sends it back to the pile |
| All miss | to the bank | back to the pile |

- The bank pours into the next round's pot.
- Creatures that survive a showdown go back to your hand. Slain creatures are gone for good.

## Interpretations and defaults
These are the gaps in the original brief, filled with defaults. All of them are adjustable in `js/config.js`.
- Starting mana is 40. The ante is 1 and opting in costs 1.
- Auction raises are 1 and then 2 per step, with at most 3 raises per auction.
- Table cap: a raise is only allowed if every other kingdom still in can afford to match it. This means there are no side pots.
- The opposite-land penalty doesn't move the kill number either. A 7 next to its opposite land hits under 5 but still kills on an exact 7.
- The closest strike is measured from the kill number.
- When several creatures hit, the **closest strike** wins: the hit nearest its own creature's number (for example, a 4 rolling 3 beats a 12 rolling 10) takes the pot and the gem. Set `splitPot: true` to make hitters share the pot instead.
- The Jester's flip applies to every creature in the showdown. Number cards showing 0 give the Jester an extra roll.
- The Jester costs 7 to reactivate (`jesterWakeCost`). At its printed cost of 0 it would be a free 7 that gets played every round.
- Reactivation mana goes to the bank, so it feeds the next pot.
- Gem suits are separate from the lands.

## Interface
- **Peek** (in the header) is for playtesting: it shows the rival creatures.
- The chronicle on the right logs every move and every die roll.

## AI
There are three rival personalities: Bold, Wary and Cunning.
- They only see what a player at the table could see. They never see another player's face-down creature.
- They use Monte Carlo simulation over the cards still to come and the creatures rivals might be holding.
- They weigh how much each gem is worth to them, including keeping it from a rival who is close to the cypher.

## Tests
```bash
node tests/rules.test.js
```

```bash
node tests/simulate.js 200
```

The first command runs the rule tests. The second runs AI-only games and checks that mana is conserved and that no game gets stuck.

## Files
| File | Contents |
|---|---|
| `js/config.js` | tunable numbers |
| `js/data.js` | lands, gems, creatures |
| `js/art.js` | SVG creature art |
| `js/engine.js` | rules and state machine |
| `js/ai.js` | rival kingdoms |
| `js/ui.js` | interface |
