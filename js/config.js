/*
 * Oakdale Bestiary: Hold'em. Every rules number lives here.
 */
(function (root) {
  const CONFIG = {
    startingSupplies: 30,
    armySize: 6,
    armyPowerCap: 24,          // total Power of your chosen army
    dealtPerHand: 2,           // monsters dealt from your army each hand
    // Blinds [small, big]; they rise every `handsPerLevel` hands.
    blindLevels: [[1, 2], [2, 4], [3, 6], [5, 10], [8, 16], [12, 24]],
    handsPerLevel: 4,
    maxRaisesPerRound: 3,      // bets + raises per betting round
    typeAdvantage: 2,          // bonus when your type beats theirs
    arenaBonus: 1,             // bonus when the Arena matches your type
    bounty: true,              // a slain monster's keeper pays its Power to the killer
    aiDelayMs: 450,
  };
  root.OAK = root.OAK || {};
  root.OAK.CONFIG = CONFIG;
  if (typeof module !== 'undefined') module.exports = CONFIG;
})(typeof window !== 'undefined' ? window : globalThis);
