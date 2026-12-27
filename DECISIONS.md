# Decisions

Where the rule book was unclear or silent, the engine takes the simplest reading
and records it here. Each entry says what the engine does.

## Engine and data

- **Effect vocabulary.** Set One needed more than the spec's list:
  - Triggers added: `scoredHit` (a hunter's own hit counts), `manual` (a resource used when the player chooses).
  - Actions added: `changeWeakness`, `clearClass`, `patternBonus`, `waive`, `freeLeave`, `changeLeaveCash`, `drawHunter`, `countEscape`.
  - The full list, with the settings each action takes, is in `packages/engine/src/registry.ts`.
  - The checker rejects any trigger, action or setting not in that file.
- **Keywords are data.** Bite and Hoard are defined in `keywords.json` and expanded into each monster's effects when a game starts. A new keyword needs no engine change.
- **Two tuning values added** for Set One cards:
  - `leaveCost` (0): extra cash lost when leaving a shootout (Toast Drone).
  - `faceUpTraits` (2): how many traits are dealt face up (Deepfake Dave).
- **Order of config changes.** Ante and blinds double first. Then loose and monster effects apply: every `set`, then every `by`, then every `mul` (rounded down). Then floors (for example, hand size never goes below 3).
- **`legalActions` lists sample amounts** for free-amount actions: a few raises, and one even split. `applyAction` accepts any amount the rules allow.
- **`timeout`.**
  - With a player, it takes a safe default for them: check, else bail, else call; a random gear card; stay with a random target; otherwise pass.
  - Without a player, it ends the deal clock (DEAL) or the last-second clock (LAST_SECOND_DEAL).
  - The server owns all clocks; the engine has none.
- **Scenarios.** `createGame` takes an optional `scenario`: fixed crews, cash, dealer, deck tops, loose monsters and resources. Tests use it, and tutorials can later. With crews given, setup is skipped.

## Betting

- The minimum raise is the big blind.
- You can raise only if you can pay what you owe plus the raise. Otherwise you can call all in.
- Any payment you can't cover (ante, blind, call, card effect) takes all your cash and makes you all in. You stay in the hunt and the deal.
- Bad Credit Benny waives the ante while he is anywhere in your crew, not only when picked.
- "Richest" and "poorest" ties go to the player closest to the dealer's left.
- Traits 1 and 2 are face up and trait 3 is face down. Deepfake Dave's loose effect makes trait 2 face down as well.

## The last player in (solo)

- When everyone else bails, the last player plays out their remaining gear. The face-down traits are then dealt and revealed, and they score alone. There is no deal step.
- If they catch the monster, they get the pot and the bounty. If not, the pot rolls over and the monster escapes.
- A solo catcher counts as "paid" for Hoard. Bite never applies to a solo hunt (there is no deal to fall short).

## The deal

- Shares are whole dollars, $0 or more, and must add up to the purse: pot plus bounty, using only face-up traits.
- A new proposal clears earlier acceptances. The proposer accepts their own split automatically.
- `pass` in the deal step means "not this one". When a proposal limit (Terms and Conditions) is used up and someone passes on the last split, time is up.
- If the bounty changes at the reveal (a face-down trait such as Pricey), the largest share takes the difference, never going below $0. Ties go to the player closest to the dealer's left.
- The Accountant's peek and the Scanner work only before a deal is agreed and before any shootout starts.

## Scoring

The six steps in the rule book are applied exactly in order:

1. **Replace values by number** (Picky, Underdog).
2. **Bonuses:** suit match, weakness (× multipliers, then + additions), and `addGearValue`.
3. **Ignored suits count as 0.**
4. **"Each player's highest gear card counts as 0"** (Jammed) applies once per player. Then **"the single highest gear card in the hunt counts as 0"** (the HOA) zeroes one card among everyone's. A tie goes to the player closest to the dealer's left.
5. **Flush:**
   - Base + additions, floored at 0, then × multipliers. Any "worth 0" beats everything (No Signal beats Suited Up).
   - A flush and patterns check printed suits and numbers, so an ignored card still counts toward a flush.
   - Auntie Static's +4 is added before Suited Up doubles it.
6. **Power:** threshold effects (Wellness Coach) apply first, then "highest Power counts as 0" (Camera Shy). Ties go to the player closest to the dealer's left.

- **Threat** = printed + trait changes + Sourdough's +2 per raise this hunt + loose changes.
  - Crowd Shy adds 5 for each hunter beyond 2.
  - Threat and bounty never go below 0.
- **Catch** means total ≥ Threat.

## Shootout

- **Leaving:**
  - Roll 1 is free.
  - Roll 2 costs half your cash, rounded down to $5.
  - Roll 3 leaves you $10.
  - Then add `leaveCost`. Getaway Car halves the loss, rounded down to $5.
- **Free leaves.** The Coward (rolls 1–2) and the Smoke Bomb leave with no cash lost and nothing owed to the winner.
- **The winner's one thing** is owed only when there is a single winner. The winner takes from each loser in seat order.
  - The options are a resource, a hunter who wasn't in this hunt (if the winner's crew has room), or $25 of cash.
  - A loser with nothing takeable is skipped.
- **When losses are paid.** The cash lost by leaving, and all the cash of dead hunters, go to the bank after the winner has taken their things. The winner can take $25 from someone who is about to lose everything.
- **Stopping a hit:**
  - Each Armor or Potion stops one hit.
  - Doc Halfway's save roll, if it succeeds, stops every hit on him that roll. It is used once per shootout.
- **Dead Man's Switch** kills everyone who hit him. Armor and Potions can't stop that.
- **Snake Eyes'** scored hit kills every other hunter standing. Each victim may still block it.
- **Ghost Signal** can't be targeted on roll 1. A player with no legal target stays without shooting.
- After roll 3, everyone still standing dies. Armor and Potions don't help.
- **Last-second deals:**
  - Offered before rolls 2 and 3 when two or more are standing, among survivors only.
  - If one is agreed and falls short, nobody is blamed and the pot rolls over.
- If a shootout ends without a last-second deal, the pot goes to the bank and the monster escapes.

## Blame

- **Voting.** Voters are everyone who was in the deal step. You can't vote for yourself.
- **Ties.** A tie goes to the most cash at the start of the shootout, then closest to the dealer's left.
- **Judge Ninety** protects the player who picked him this hunt.
- **Scapegoat.** The blamed player may use a Scapegoat to pass the blame to another deal player. If that player is protected by Judge Ninety, nobody is blamed.

## Loose effects

- An escaped monster's effect starts once its own hunt is over, so it also applies in the between-hunts step that follows.
- **Limits that change "now":**
  - Smart Fridge (1 resource) and the HOA (2 hunters) are enforced at the end of each hunt.
  - Extras are discarded or returned, most recent first.
- **The Last Mall's** extra escape is counted when it escapes, so 4 escapes + the Mall = 6 = Collapse.

## Between hunts and the end

- Retire is checked before Collapse.
- **Ties:**
  - Retire goes to the richest.
  - Collapse goes to the highest standing (cash − `blameCost` per blame token; $50 after tuning).
  - Then fewest blame tokens, then most hunters; then the win is shared.
- **Between hunts:**
  - From the dealer's left, each player may recruit once and buy once, or pass.
  - A player who can do neither is skipped.
  - Gear and traits are shuffled back into their decks before each hunt.
- **Bust:**
  - At the end of the hunt, the crew goes to the bottom of the hunter deck and resources are discarded.
  - The player draws 1 hunter (+1 if The Temp was in that hunt) and gets `restartCash` from the bank.
- **Running out of cards:**
  - If the monster deck runs out, the caught monsters are reshuffled. If there are none, the game ends ("exhausted") and is scored like Collapse. This hasn't happened in simulation.
  - Gear is dealt one card at a time around the table and stops if the deck runs out (possible with 5 players and The Last Mall loose).
- **Resources are public.** `viewFor` hides other players' gear, picks and choices until they are revealed, face-down traits, the deck order, the seed and a hidden Threat. Cash, crews, resources and blame are visible to all.

## Tuning changes after the first simulation

Chosen by the designer after the first 5,000-game run (`docs/sim-milestone-1.txt`). The run after these changes is in `docs/sim-milestone-1-tuned.txt`.

- `restartCash` $10 → **$25**: a $10 restart went straight into the ante and blinds.
- `blameCost` $25 → **$50**: the leader at the 4th escape won 81% of games.
- **The Homeowners Association:** "Each player's highest gear card counts as 0" became "The single highest gear card in the hunt counts as 0". It had been caught only 12% of the time.
- **Haunted Tote Bag:** its loose effect "restart with $20" would now be a penalty, so it became "restart with $15 more".

## Milestone 2: solo play in the browser

- **The engine runs in the browser** until the server exists (milestone 3). The interface reads only `viewFor('p1')` and `legalActions`, so it never sees the bots' hands, picks or the deck. Bots also decide from their own `viewFor`.
- **The log is built from engine events.** Events carry public information only (choices and gear are announced when the engine reveals them), so they are safe to show.
- **No turn timer for the human in solo.** `turnSeconds` will apply when the server runs the clock. The deal clocks (60 and 15 seconds) do run, and "Let the clock run out" ends one early.
- **Bots take turns one at a time**, with a short pause so the table can be followed. They wait while a reveal, a roll or a hunt summary is on screen.
- **Bots answer chat with canned lines** chosen from their traits. They don't read what you type; it's there for the table to lie with in multiplayer.
- **Values shown on gear cards** are each card's value on its own with your hunter against what you can see (monster, face-up traits, everything on the loose). Effects that depend on the whole hand (flush, patterns, "highest card counts as 0") are left out of the card badges, and the flush is shown by highlighting. "Your total so far" scores the cards you have played, including those.
- **The adjusted Threat** on the poster counts the face-up traits, loose effects, raises so far and the number of hunters still in. The printed Threat is shown under it when they differ.
- **Saving:** the game saves to the browser after every action and resumes on reload.
- **Poker-table layout (after feedback that the first screen was confusing):** the main screen is now laid out like a poker client. Opponents sit around the top of a felt table, with their cash, last move, bet chips and face-down gear. The monster and the three traits sit in the middle like community cards, with the pot under them. Your seat, hand and a Bail / Check / Call / Raise bar are at the bottom. Details (full poster, trait text, a player's hunter and resources) open when you tap them. The felt is green, which goes beyond the spec's off-white, near-black and orange palette, because green felt is what says "poker". The cards, the rail line and the accents keep the spec's colours.
