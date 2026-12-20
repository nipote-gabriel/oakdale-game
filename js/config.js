/*
 * Cypher of Kingdoms — every rules number lives here.
 */
(function (root) {
  const CONFIG = {
    players: 4,                 // you + 3 rival kingdoms (2–4)
    startingMana: 20,
    ante: 1,                    // paid by everyone at the start of a round
    optIn: 1,                   // paid to play the round after the gem is revealed
    betUnit: [1, 2],            // wager size in auction 1 and auction 2
    maxRaisesPerAuction: 3,
    boardCards: [2, 1],         // cards flipped before auction 1 and auction 2

    gemGoal: 5,                 // points needed in EACH gem suit
    gemValues: [1, 2, 3, 4, 5], // numbers on gem cards
    gemCopies: 2,               // copies of each suit × value

    terrainCopies: 4,           // per land suit in the battlefield deck
    numberCopies: 2,            // per number 0–12 in the battlefield deck

    landBonus: 2,               // range per matching land card
    oppositePenalty: -2,        // if any opposite land is present
    dice: 2, sides: 6,

    bankFeedsNextPot: true,     // spoils sent to the bank pour into the next pot
    maxRounds: 80,              // safety limit: most gem progress wins

    aiDelayMs: 550,
  };
  root.OAK = root.OAK || {};
  root.OAK.CONFIG = CONFIG;
  if (typeof module !== 'undefined') module.exports = CONFIG;
})(typeof window !== 'undefined' ? window : globalThis);
