# Decisions

The calls I made where the brief left room. Each can be changed.

- **"Up to 3 cards at a time"** means up to 3 cards in each of the 2 steps, so up to 6 cards per round. That's what makes quads possible. Set `perStep` in `src/engine.ts` to change it.
- **Your 10 numbered cards** are dealt at random from your own full deck, so everyone's hand is different and you can hold pairs. With 10 different numbers in every hand, there could be no pairs at all.
- **Only your laid cards make your hand.** The middle cards are the prize, not part of anyone's hand.
- **Laid cards are used up,** win or lose, deal or no deal (as in GOPS).
- **Deals:** every player with cards down gets one offer, in seat order. Every card in the middle must go to someone with cards down, and at least two players must get something. Everyone else who has cards down must accept.
- **Ties and empty rounds:** the middle cards stay and add to the next round's prize, as in GOPS.
- **Points:** a middle card is worth its number. Blanks never appear in the middle.
- **You only see how many cards the others laid,** and only once everyone has chosen for that step.
- **20 rounds,** since the middle deck has 40 cards and each round flips 2. Players have 18 cards, so you can't play every round. When nobody has cards left, the game ends early.
