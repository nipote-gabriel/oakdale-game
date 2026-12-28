# Decisions

Rule interpretations for version 3 of the spec, where the rule book left room. Version 2 (gear hands of five, deals, shootouts) was replaced; its decisions are in git history. Hunters came back: each player keeps one for the whole game.

## Rules

- **Hunters are picked once,** at the start of the game, from 2 dealt to each player. The picks stay hidden until everyone has picked. The 18 hunters are enough for up to 5 players (10 dealt).
- **Hunter abilities** use the trait effects where they fit (Slow Burn is Underdog for you alone, for example), plus six of their own: half value in the ignored suit (Doc Halfway), a refund of this round's bid on a fold (The Coward), winning ties (Dead Man's Switch), seeing trait 2 early (The Accountant), no ante (Bad Credit Benny) and $10 extra on a catch (The Union Rep).
- **The hunter's suit +1** does not apply to a card in the ignored suit, even when Doc Halfway makes it count half.
- **The Coward** gets back only the secret bid of the round in which they fold, not earlier rounds or the ante.
- **Dead Man's Switch** wins a tie for the best hand outright. If two such hunters tie, they split as usual (only possible with duplicate cards).
- **The Accountant** sees trait 2 from the first bid until it flips, and may say anything about it.
- **The Union Rep's $10** comes from the bank, also when last one in, and is split like nothing else: each tied Union Rep gets the full $10.
- **Threats went up by 3** (boss by 4) when hunters came back, to make up for Power and the suit bonus.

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
- Caught: small 94%, standard 88%, big 76%, boss 52%.
- 40% of hands end with everyone else folding; about 15% of hands end with an escape.
- Seats win evenly.
- Hunters each win 22–30% of the games they're picked in (fair is 25%).

To tune after playtesting: Threat values, hunter Powers, the $5 ante and the $100 starting cash.
