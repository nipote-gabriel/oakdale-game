# Decisions

The calls I made where the brief left room. Each can be changed.

- **One flip:** both middle cards flip together, then everyone lays once.
- **Up to 4 cards,** so quads are still possible. Set `perStep` in `src/engine.ts` to change it.
- **The cascade** (win > deal > back down > lose) comes from two rules: you can back down before the showdown, losing your cards without anyone scoring them, and the showdown winner battles the losers' numbered cards and scores the ones it kills. Losing can never beat backing down, since a surviving card is discarded, not returned.
- **Battle:** two dice at or above a card's number kill it. On average, 5s to 7s are the riskiest cards to lose a showdown with: low cards die easily but are worth little, and high cards rarely die. Blanks are never attacked, and a tie means no battle.
- **Your 10 numbered cards** are dealt at random from your own full deck, so everyone's hand is different and you can hold pairs. With 10 different numbers in every hand, there could be no pairs at all.
- **Only your laid cards make your hand.** The middle cards are the prize, not part of anyone's hand.
- **Laid cards are used up,** win or lose, deal or no deal (as in GOPS).
- **Deals:** every player with cards down gets one offer, in seat order. Every card in the middle must go to someone with cards down, and at least two players must get something. Everyone else who has cards down must accept.
- **Ties and empty rounds:** the middle cards stay and add to the next round's prize, as in GOPS.
- **Points:** a middle card is worth its number. Blanks never appear in the middle.
- **You only see how many cards the others laid,** and only once everyone has chosen for that step.
- **20 rounds,** since the middle deck has 40 cards and each round flips 2.
- **Not built yet:** a little chance in the showdown. Players have 18 cards, so you can't play every round. When nobody has cards left, the game ends early.
