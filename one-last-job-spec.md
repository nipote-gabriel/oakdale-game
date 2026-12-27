# One Last Job: rule book and build spec

Version 3. A quick bluffing card game for 2–5 players. Hold'em-style hands, GOPS-style secret bids. You hunt monsters for their bounty with just two cards in your hand.

**How to use this file.** Part 1 is the rule book. Part 2 is the first card set. Part 3 is what to build. If something is unclear, pick the simplest reading, write it in `DECISIONS.md`, and keep going.

Version 3 replaces version 2 completely. Hunters, gear hands of five, deals, shootouts, blame, resources and monsters on the loose are all gone.

---

# Part 1: Rule book

## The idea

Every hand, a monster is turned over. It's the prize: it shows a bounty and how strong you have to be to catch it.

You're dealt **2 cards**. That's your whole hand. Then **2 trait cards** turn over one at a time. Each trait changes what everyone's cards are worth.

Before each flip, everyone **bids in secret**, like Goofspiel (GOPS): all players hide chips in a closed fist and open together. Whoever bids the most sets the price. Everyone else pays up to match or folds.

At the end, the best hand that's strong enough catches the monster and takes the pot and the bounty.

## What's in the box

| Cards | How many | What they are |
|---|---|---|
| **Gear** | 40 | Your hand. Numbers 1 to 10 in four suits: **Blade, Pulse, Net, Hack**. |
| **Monsters** | 19 | The prizes. Each has a class, a **Threat** and a **Bounty**. |
| **Traits** | 16 | Turned over during a hand. Each changes scores, the Threat or the bounty. |
| **Chips** | | Money. Your bets and your score. |

## Monsters

Every monster has a **class**. The class says which gear suit hurts it and which it shrugs off:

| Class | Weak to: that suit gets **+3** | Ignores: that suit counts **0** |
|---|---|---|
| **Machine** | Pulse | Blade |
| **Beast** | Net | Hack |
| **Program** | Hack | Net |
| **Freak** | Blade | Pulse |

| Size | Threat | Bounty |
|---|---|---|
| Small | 9–10 | $20 |
| Standard | 12–13 | $35 |
| Big | 15–16 | $60 |
| Boss | 18 | $100 |

## Setup

1. Each player starts with **$100**.
2. **Build the monster deck:** shuffle 4 small, 4 standard and 3 big monsters together, then put 1 boss at the bottom. That's 12 hunts. The boss is always the last job.
3. Shuffle the gear deck and the trait deck.

## A hand, step by step

1. **Ante.** Everyone still in the game pays **$5** into the pot. If you have less, pay what you have.
2. **Deal.** Deal each player 2 gear cards, face down. Look at yours. Don't show anyone.
3. **Flip the monster.** Everyone sees its class, Threat and Bounty.
4. **Bid** (see below).
5. **Flip trait 1.** **Bid.**
6. **Flip trait 2.** **Bid.**
7. **Showdown.** Everyone still in shows their 2 cards. Work out each score.
   - The **highest score** catches the monster **if it is equal to or above the Threat**. That player takes the pot, and the bank pays them the bounty.
   - If two or more players tie for the highest score, they split the pot and the bounty equally. Any odd dollars stay in the pot.
   - If the highest score is **below the Threat**, the monster **escapes**. Nobody wins, and the pot stays on the table for the next hand.
8. Gear and traits go back into their decks and are shuffled.

**Last one in.** If everyone else folds, the last player takes the pot and the bounty without showing their cards.

## Bidding

Each bid has two steps.

**1. Secret bid.** Everyone still in chooses an amount, from $0 up to the limit, in steps of $5. Hide it in your fist. When everyone is ready, open your fists together. Put your bid into the pot.

- **The limit** is the cash of the poorest player still in the hand. Nobody can ever bid more than everyone else can match.
- If any player still in has $0, the limit is $0. Nobody can bid until the showdown.

**2. Match or fold.** Whoever bid the most sets the price. Everyone who bid less chooses, at the same time:
- **Match:** pay the difference and stay in, or
- **Fold:** drop your cards. You lose everything you've already put in.

If everyone bid the same amount, nobody has to choose.

## Working out a score

Your score is your 2 cards added together. Each card starts as its number, then goes through these steps, in order:

1. **Swap values.** Traits that change a card's number, such as Lucky Low.
2. **Ignored suit.** A card in the suit the monster ignores counts 0, and stays 0 whatever happens next.
3. **Bonuses.** Add +3 if the monster is weak to the card's suit, plus any trait bonuses (Sharp, Odd Luck and so on).
4. **High and low.** Apply Underdog and Glare to the card values you now have. A card at 0 still counts as your lower card. If both cards are equal, apply the effect to just one of them.
5. **Hand bonuses.** Add Twins and Matching. These look at the printed numbers and suits, even on a card that counts 0.

Then apply traits that change the Threat or the bounty.

## Busting and the end

- If you have **$0** at the start of a hand, you're out of the game.
- The game ends after the **12th hunt** (the boss), or when only one player has money left.
- **Most cash wins.** Ties share the win.
- If the boss escapes, the pot left on the table goes back to the bank.

---

# Part 2: Set One

## Gear (40)

Blade, Pulse, Net and Hack: one each of 1, 2, 3, 4, 5, 6, 7, 8, 9 and 10.

## Monsters (19)

| Name | Size | Class | Threat | Bounty | Flavor |
|---|---|---|---|---|---|
| Toast Drone | Small | Machine | 9 | $20 | Burns everything, including bridges. |
| Pop-Up Ad | Small | Program | 9 | $20 | You can't close it. You can only hunt it. |
| Sewer Gator | Small | Beast | 10 | $20 | Bigger than the rumor. |
| Mall Santa | Small | Freak | 10 | $20 | Knows if you've been bad. Hates it. |
| Smart Fridge Prime | Small | Machine | 10 | $20 | Has opinions about your yogurt. |
| Haunted Tote Bag | Small | Freak | 9 | $20 | It holds more than groceries. |
| Customer Support | Standard | Program | 12 | $35 | Your hunt is important to us. |
| Subway Swan | Standard | Beast | 12 | $35 | Nobody remembers it boarding. |
| Deepfake Dave | Standard | Program | 13 | $35 | Looks like Dave. Isn't. |
| The Open Mic | Standard | Freak | 13 | $35 | It has a tight five. Run. |
| Repo Mech | Standard | Machine | 12 | $35 | Here for your car, your house and you. |
| Rooftop Wolf | Standard | Beast | 13 | $35 | Howls at the billboards. |
| The Landlord | Big | Freak | 15 | $60 | The rent is due. Forever. |
| Grid Wyrm | Big | Beast | 16 | $60 | Lives in the power lines. Eats the lights. |
| Firewall Golem | Big | Program | 15 | $60 | Nothing gets in. Nothing gets out. |
| Self-Driving Hearse | Big | Machine | 16 | $60 | It always arrives on time. |
| The Last Mall | Boss | Machine | 18 | $100 | Every store is open. None of them sell anything. |
| The Algorithm | Boss | Program | 18 | $100 | It already knows how this ends. |
| Mother of Moths | Boss | Freak | 18 | $100 | Drawn to every light in the city. |

## Traits (16)

| Name | Effect |
|---|---|
| Sharp | Blade cards +2. |
| Charged | Pulse cards +2. |
| Tangled | Net cards +2. |
| Glitched | Hack cards +2. |
| Odd Luck | Odd-numbered cards +2. |
| Even Keel | Even-numbered cards +2. |
| Lucky Low | 1s, 2s and 3s count as 9. |
| Underdog | Your lower card counts double. |
| Glare | Your higher card counts half, rounded down. |
| Twins | If your 2 cards have the same number, +8. |
| Matching | If your 2 cards have the same suit, +4. |
| Thin Skinned | The weakness bonus is +6 instead of +3. |
| Thick Hide | Threat +4. |
| Limping | Threat −4. |
| Crowd Shy | Threat +1 for each player still in at the showdown. |
| Jackpot | The bounty is doubled. |

---

# Part 3: What to build

A browser game first: one human against bots. Multiplayer comes later and reuses the same engine.

## Stack

- TypeScript everywhere. npm workspaces: `packages/cards` (JSON card data), `packages/engine` (rules), `packages/web` (React and Vite).
- Tests with vitest.

## The engine

- **Pure and seeded:** `createGame(options)`, `applyAction(state, action) → { state, events }`, `legalActions(state, player)`, `viewFor(state, player)`.
  - The same seed and actions always give the same game.
  - Randomness lives in the state.
- **`viewFor` hides:** other players' cards until the showdown, other players' secret bids until everyone has bid, and the order of every deck.
- **Phases:** `BID → MATCH → (next trait, BID …) → SHOWDOWN → next hand or GAME_OVER`. Ante, dealing and flipping happen automatically between phases.
- **Actions:** `bid {amount}`, `match`, `fold`.
  - In `BID` and `MATCH`, every player who has to act does so at the same time, in any order. Nobody's choice is revealed until all are in.
- **Card data:** traits are JSON with a small set of effects:
  - `suitBonus {suit, by}`, `parityBonus {parity, by}`, `setValue {numbers, to}`
  - `lowerTimes {by}`, `higherHalf`, `pairBonus {by}`, `suitedBonus {by}`
  - `weaknessBonus {to}`, `threat {by}`, `threatPerPlayer {by}`, `bountyTimes {by}`
  - The engine never mentions a card by name.
- **Config:** every number in Part 1 (starting cash, ante, bid step, weakness bonus, number of hunts and monster mix) lives in one config object.
- **Bots:** they bid on how strong their hand is likely to be against the Threat and the table. They sometimes bluff, and they match or fold based on the price compared with the pot.
- **Simulator:** `npm run sim -- --games 5000 --players 4` reports:
  - how often monsters are caught, by size
  - the average pot
  - how often the last-one-in rule decides a hand
  - how often each trait decides the winner
  - wins by seat

## Tests

- The scoring steps, in order, one test per trait.
- The ignored suit beats bonuses; Twins and Matching still count on a card that counts 0.
- Secret bids stay hidden until everyone has bid; then the top bid sets the price.
- The limit: nobody can bid more than the poorest player still in can match, and $0 means no bidding.
- Fold keeps nothing; match pays exactly the difference.
- Last one in takes the pot and the bounty.
- Ties split, and odd dollars stay in the pot.
- An escape keeps the pot on the table.
- The boss is always hunt 12.
- Busting out, and the game ending with one player left.
- Cash is conserved: players plus pot equals the start plus bounties paid, minus any pot returned to the bank.
- 10,000 random legal games finish without errors.

## The interface

A poker table, phone held upright first.

- **Seats** around the felt: name, cash, and a status: *bidding…*, *locked in*, *folded* or the bid they revealed. A closed fist shows while a bid is hidden.
- **Middle of the table:**
  - the monster card: class, Threat, Bounty, and what it's weak to and ignores
  - two trait slots that flip over
  - the pot
- **Your hand:** your 2 cards, big, with your **live score** and a one-line breakdown (for example: "7 + 5, Pulse +3, Charged +2 = 17"). The score updates as each trait flips.
- **Action bar:**
  - Bid: a slider in $5 steps, presets ($0, $5, ½ pot, the limit) and a **Lock in** button.
  - Match or fold: "Top bid $20. Pay $15 to stay" with **Match** and **Fold**.
- **The reveal:** all fists open at the same time with a short animation. That's the GOPS moment.
- **Showdown:** every hand flips and the scores climb toward the Threat, then the winner takes the chips.
- Always there: a game log, and a one-screen rules page.
- **Look:** sci-fi wanted posters on green felt.
  - Off-white cards, near-black and one hot orange.
  - Each suit has its own color and icon shape.
  - Bold condensed type.

## Milestones

1. **Engine, cards, tests, bots and simulator.** Stop, show the simulator results, and wait for feedback.
2. **Solo play in the browser.** Stop, show it working, and wait for feedback.
3. **Multiplayer:** a small server that runs the engine, with rooms and a link to join.
