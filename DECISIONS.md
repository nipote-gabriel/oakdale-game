# Decisions

Rule interpretations for version 3 of the spec, where the rule book left room. Version 2 (hunters, gear hands of five, deals, shootouts) was replaced completely; its decisions are in git history.

## Rules

- **Simultaneous choices.** In a bid and in match-or-fold, players lock in their choice in any order. The engine reveals nothing until all of them have chosen.
- **The bid limit** is the cash, rounded down to the $5 step, of the poorest player still in the hand. It is worked out fresh at the start of each bid, after everyone has paid what the earlier bids cost. If it is $0 (someone is all in), the bid is skipped.
- **Ante when short:** a player with less than $5 pays what they have and stays in, which sets the limit to $0 for that hand.
- **Folding happens only in match-or-fold.** There is no fold during a secret bid: a $0 bid stays in for free if nobody bids more.
- **Last one in** takes the bounty as it stands after the traits flipped so far (so Jackpot counts if it is face up).
- **Ties** split the pot and the bounty with integer shares. The odd dollars of the pot stay on the table; the odd dollars of the bounty are never paid.
- **Pot left at the end:** after the 12th hunt, or when the game ends with one player left, any pot still on the table goes back to the bank.
- **Busting:** a player with $0 at the start of a hand is out. The game ends when one player or fewer has money.
- **Equal cards and Underdog or Glare:** the first card in the hand is treated as the higher one, so each effect touches one card.
- **A card in the ignored suit** stays 0 through every later step, including Underdog and Glare, but still counts for Twins and Matching (printed numbers and suits).
- **Thin Skinned** replaces the weakness bonus (+6 instead of +3); it does not add to it.
- **Crowd Shy** counts the players still in at the showdown. Before the showdown, the Threat on screen counts the players still in right now.
- **The monster deck** is 4 small, 4 standard and 3 big shuffled together, with 1 boss at the bottom, drawn at random from the set.

## Solo play in the browser

- The interface reads only `viewFor('p1')` and the human's legal actions. Bots decide from their own `viewFor`, so they can't see your cards or your secret bid.
- Events carry no hidden information. Hands appear in events only at the showdown.
- Bots estimate their chance of catching the monster by sampling the unseen hands and the traits still to flip, then bid, bluff, and match or fold against the pot.
- Bots lock in after short random delays. After a reveal, the table pauses briefly so you can read it.
- No turn timer for the human in solo.
- The game saves to the browser after every action and resumes on reload.
- **Look:** green felt goes beyond the spec's palette of off-white, near-black and orange, because green felt reads as poker. The cards and accents keep the spec's colours.

## First tuning

From `docs/sim-v3.txt` (3,000 four-player bot games):
- Caught: small 92%, standard 83%, big 69%, boss 50%.
- 41% of hands end with everyone else folding; about 20% of hands end with an escape.
- Seats win evenly.

To tune after playtesting: Threat values, the $5 ante and the $100 starting cash.
