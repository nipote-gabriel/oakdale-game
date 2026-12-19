/*
 * Oakdale Bestiary — balance & rules configuration.
 * Every number the rules depend on lives here so playtesters can tweak
 * them without touching engine or interface code.
 */
(function (root) {
  const CONFIG = {
    startingSupplies: 10,
    rosterSize: 5,
    overallRatingCap: 30,      // constructed mode only
    rounds: 8,
    upkeepAfterRounds: [2, 4, 6, 8],

    // Deployment limits
    maxInitialDeploy: 2,
    maxDeployed: 3,
    maxReinforcements: 1,
    stakesMaxCommit: 3,
    reinforceMaxCommit: 2,

    // Cards
    tacticalDrawPerEncounter: 2,
    maxTacticsPlayed: 1,
    environmentDeckCopies: 2,  // terrain, battlefield, condition, reward, encounter
    tacticalDeckCopies: 4,
    monsterCopiesInDraftPool: 5,

    // Modifiers
    favoredTerrainBonus: 2,
    unfavoredTerrainPenalty: -2,
    supplyStrength: 1,         // strength per committed supply
    minMonsterStrength: 0,

    // Combat dice
    combat: {
      baseTarget: 7,
      targetMin: 3,
      targetMax: 11,
      // Multiplier applied to (B - A) before rounding into the target.
      // 1 reproduces the reference table; >1 makes strength matter more.
      probabilityScaling: 1,
      dice: 2,
      sides: 6,
    },

    // Encounter consequences
    huntBonusSupplies: 2,
    raidStealSupplies: 2,
    regenerateCost: 2,
    forageYield: 1,

    // Interface pacing (ms)
    diceAnimationMs: 1400,
    aiThinkMs: 350,
  };

  root.OAK = root.OAK || {};
  root.OAK.CONFIG = CONFIG;
  if (typeof module !== 'undefined') module.exports = CONFIG;
})(typeof window !== 'undefined' ? window : globalThis);
