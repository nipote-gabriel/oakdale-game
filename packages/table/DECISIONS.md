# Decisions

The calls I made where the brief left room. Each can be changed.

- **One flip:** both middle cards flip together, then everyone lays once.
- **Up to 4 cards,** so quads are still possible. Set `perStep` in `src/engine.ts` to change it.
- **The cascade** (win > deal > back down > lose) comes from two rules: you can back down before the showdown, losing your cards without anyone scoring them, and the showdown winner battles the losers' numbered cards and scores the ones it kills. Losing can never beat backing down, since a surviving card is discarded, not returned.
- **Battle:** two dice at or above a card's number kill it. On average, 5s to 7s are the riskiest cards to lose a showdown with: low cards die easily but are worth little, and high cards rarely die. Blanks are never attacked, and a tie means no battle.
- **Your 10 numbered cards** are dealt at random from your own full deck, so everyone's hand is different and you can hold pairs. With 10 different numbers in every hand, there could be no pairs at all.
- **The middle cards count in everyone's hand,** including any carried over from earlier rounds. They are also the prize.
- **Hand order:** 3 of a kind, 3 of a color, 3 in a row, pair, high card, rarest first (with 3 laid cards plus the board: 3 of a color about 23%, 3 in a row about 31%). Two in a row or two of a color don't count.
- **Alliances:** a deal needs only the partners' yes. A deal that includes everyone still in is the old split (nobody shows); anything smaller is an alliance that must survive the players left out, who fight or back down. Alliance members choose to fight or back out at the same time as everyone else, so nobody knows who will desert. Each lone fighter is their own side; alliances can also face each other. A partner may be given no middle cards (they still share the pot).
- **Entry fee:** 5 points once per round, however many cards you lay (blanks included), paid when the cards are revealed as laid. The pot goes with the middle: the winner, the last player in, or split evenly in a deal. Players under 5 points can't lay cards, and the game ends when fewer than two players can.
- **Laid cards are used up,** win or lose, deal or no deal (as in GOPS).
- **Deals:** every player with cards down gets one offer, in seat order. Every card in the middle must go to someone with cards down, and at least two players must get something. Everyone else who has cards down must accept.
- **Ties and empty rounds:** the middle cards stay and add to the next round's prize, as in GOPS.
- **Points:** a middle card is worth its number. Blanks never appear in the middle.
- **You only see how many cards the others laid,** and only once everyone has chosen for that step.
- **20 rounds,** since the middle deck has 40 cards and each round flips 2.
- **Not built yet:** a little chance in the showdown. Players have 18 cards, so you can't play every round. When nobody has cards left, the game ends early.
