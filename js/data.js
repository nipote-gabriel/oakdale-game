/*
 * Oakdale Bestiary — card definitions.
 * Monsters, abilities, tactics and environment decks are pure data plus small
 * rule hooks, kept apart from the engine and the interface. Add a monster by
 * adding an entry to MONSTERS (and optionally art in art.js).
 */
(function (root) {
  const SIZE_RANK = { Small: 1, Medium: 2, Large: 3 };

  const MONSTERS = {
    mire_stalker: {
      name: 'Mire Stalker', overall: 6, strength: 3, type: 'Amphibian', size: 'Medium', upkeep: 1,
      favored: 'Forest', unfavored: 'Desert', abilities: ['Ambush', 'Forage'],
      flavor: 'It waits beneath the duckweed for weeks, and eats whatever it likes.',
    },
    ironback: {
      name: 'Ironback', overall: 7, strength: 4, type: 'Beast', size: 'Large', upkeep: 2,
      favored: 'Plains', unfavored: 'Forest', abilities: ['Force Field'],
      flavor: 'Hunters break their spears on it. Then they break their nerve.',
    },
    ash_drake: {
      name: 'Ash Drake', overall: 8, strength: 5, type: 'Dragon', size: 'Large', upkeep: 2,
      favored: 'Desert', unfavored: 'Forest', abilities: ['Predator'],
      flavor: 'Where it nests, the sand turns to glass.',
    },
    moss_wisp: {
      name: 'Moss Wisp', overall: 4, strength: 1, type: 'Spirit', size: 'Small', upkeep: 1,
      favored: 'Forest', unfavored: 'Plains', abilities: ['Confuse', 'Forage'],
      flavor: 'Follow its light and you will walk in circles until dawn.',
    },
    wolf_runner: {
      name: 'Wolf Runner', overall: 5, strength: 3, type: 'Beast', size: 'Medium', upkeep: 1,
      favored: 'Forest', unfavored: 'Desert', abilities: ['Counter'],
      flavor: 'It smells the supply wagon before it sees the soldiers.',
    },
    sand_serpent: {
      name: 'Sand Serpent', overall: 6, strength: 4, type: 'Reptile', size: 'Medium', upkeep: 1,
      favored: 'Desert', unfavored: 'Forest', abilities: ['Ambush'],
      flavor: 'The dune that moves is not a dune.',
    },
    hive_scout: {
      name: 'Hive Scout', overall: 4, strength: 2, type: 'Insect', size: 'Small', upkeep: 1,
      favored: 'Plains', unfavored: 'Desert', abilities: ['Swarm'],
      flavor: 'Where one is seen, a hundred are listening.',
    },
    hive_soldier: {
      name: 'Hive Soldier', overall: 5, strength: 3, type: 'Insect', size: 'Small', upkeep: 1,
      favored: 'Plains', unfavored: 'Forest', abilities: ['Swarm'],
      flavor: 'Mandibles first, questions never.',
    },
    stone_sentinel: {
      name: 'Stone Sentinel', overall: 7, strength: 4, type: 'Construct', size: 'Large', upkeep: 1,
      favored: 'Desert', unfavored: 'Plains', abilities: ['Last Stand'],
      flavor: 'Raised to guard a tomb no one remembers. It remembers.',
    },
    ember_phoenix: {
      name: 'Ember Phoenix', overall: 8, strength: 4, type: 'Spirit', size: 'Medium', upkeep: 2,
      favored: 'Desert', unfavored: 'Plains', abilities: ['Regenerate', 'Adapt'],
      flavor: 'Kill it if you like. Bring more firewood.',
    },
  };
  for (const id in MONSTERS) MONSTERS[id].id = id;

  /*
   * Ability hooks. `strength(ctx)` returns a combat bonus; ctx provides:
   *   self        the monster instance
   *   allies      active allied instances (including self)
   *   enemies     active opposing instances
   *   has(inst, ability)  true if inst has the ability and it is not suppressed
   *   suppliesOn(inst)    effective committed supply bonus on inst
   *   hiddenBefore(inst)  true if inst was hidden immediately before showdown
   * Flags (`ignoresUnfavoredTerrain`, `blocksHostileTactic`, `suppresses`,
   * `forage`, `regenerate`) are interpreted by the engine.
   */
  const ABILITIES = {
    'Ambush': {
      text: '+1 strength if this monster was still hidden immediately before the showdown.',
      strength: (c) => (c.hiddenBefore(c.self) ? 1 : 0),
    },
    'Counter': {
      text: '+1 strength if at least one opposing monster has committed supplies assigned to it.',
      strength: (c) => (c.enemies.some((e) => c.suppliesOn(e) > 0) ? 1 : 0),
    },
    'Confuse': {
      text: 'Suppress the abilities of one chosen opposing monster this encounter (not Forage).',
      suppresses: true,
    },
    'Force Field': {
      text: 'Blocks the first hostile tactical effect directly targeting this monster.',
      blocksHostileTactic: true,
    },
    'Predator': {
      text: '+1 strength if any opposing deployed monster is smaller.',
      strength: (c) => (c.enemies.some((e) => SIZE_RANK[e.def.size] < SIZE_RANK[c.self.def.size]) ? 1 : 0),
    },
    'Swarm': {
      text: '+1 strength if another allied deployed monster also has (unsuppressed) Swarm.',
      strength: (c) => (c.allies.some((a) => a !== c.self && c.has(a, 'Swarm')) ? 1 : 0),
    },
    'Adapt': {
      text: 'Ignores unfavorable terrain penalties.',
      ignoresUnfavoredTerrain: true,
    },
    'Last Stand': {
      text: '+2 strength if this is the only deployed monster on its side.',
      strength: (c) => (c.allies.length === 1 ? 2 : 0),
    },
    'Forage': {
      text: 'Produces one supply before each upkeep phase. Reveals the monster.',
      forage: true,
    },
    'Regenerate': {
      text: 'If chosen for death in a Deathmatch, spends two uncommitted supplies (if available) to survive.',
      regenerate: true,
    },
  };

  /*
   * Tactical cards. `kind` is interpreted by the engine's tactic resolver.
   * target: 'ally' | 'enemy' | null
   */
  const TACTICS = {
    blood_rush:   { name: 'Blood Rush',   kind: 'buff',     amount: 2,  target: 'ally',  hostile: false, text: 'Add 2 strength to one allied monster.' },
    smoke_powder: { name: 'Smoke Powder', kind: 'buff',     amount: -2, target: 'enemy', hostile: true,  text: 'Subtract 2 strength from one opposing monster.' },
    decoy:        { name: 'Decoy',        kind: 'cancel',               target: null,    hostile: false, text: "Cancel the opponent's tactical card. Two Decoys cancel each other." },
    harden:       { name: 'Harden',       kind: 'harden',               target: 'ally',  hostile: false, text: 'One allied monster ignores negative size and condition modifiers.' },
    rally:        { name: 'Rally',        kind: 'rally',    amount: 1,  target: null,    hostile: false, text: 'All deployed allied monsters gain 1 strength.' },
    sabotage:     { name: 'Sabotage',     kind: 'sabotage', amount: 2,  target: 'enemy', hostile: true,  text: 'Remove up to two assigned supply bonuses from one opposing monster. The supplies stay in the pot.' },
  };
  for (const id in TACTICS) TACTICS[id].id = id;

  const TERRAINS = {
    Forest: { text: 'Dense woodland.' },
    Desert: { text: 'Open dunes and glassed sand.' },
    Plains: { text: 'Rolling grassland.' },
  };

  // Size modifiers by battlefield card.
  const BATTLEFIELDS = {
    Narrow: { mods: { Small: 1, Large: -1 }, text: 'Small monsters +1, large monsters -1.' },
    Open:   { mods: { Large: 1, Small: -1 }, text: 'Large monsters +1, small monsters -1.' },
    Mixed:  { mods: {}, text: 'No modifier.' },
  };

  // Type modifiers by condition card.
  const CONDITIONS = {
    Storm: { mods: { Amphibian: 1, Dragon: -1 }, text: 'Amphibians +1, dragons -1.' },
    Heat:  { mods: { Reptile: 1, Dragon: 1, Amphibian: -1 }, text: 'Reptiles and dragons +1, amphibians -1.' },
    Calm:  { mods: {}, text: 'No modifier.' },
  };

  const ENCOUNTERS = {
    Skirmish:   { text: 'No additional consequence.' },
    Hunt:       { text: 'If both fought: winner receives two additional supplies.' },
    Raid:       { text: 'If both fought: winner steals up to two uncommitted supplies from the loser.' },
    Capture:    { text: 'If both fought: winner takes control of one opposing deployed monster.' },
    Deathmatch: { text: 'If both fought: winner eliminates one opposing deployed monster.' },
  };

  const DECKS = {
    terrain: Object.keys(TERRAINS),
    battlefield: Object.keys(BATTLEFIELDS),
    condition: Object.keys(CONDITIONS),
    reward: [3, 4, 5, 6],
    encounter: Object.keys(ENCOUNTERS),
  };

  const DATA = { SIZE_RANK, MONSTERS, ABILITIES, TACTICS, TERRAINS, BATTLEFIELDS, CONDITIONS, ENCOUNTERS, DECKS };
  root.OAK = root.OAK || {};
  Object.assign(root.OAK, DATA);
  if (typeof module !== 'undefined') module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
