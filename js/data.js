/*
 * Oakdale Bestiary: Hold'em. Card definitions.
 * A monster is just a Power (1-6) and a Type. Types form a triangle.
 */
(function (root) {
  const TYPES = {
    Fire:  { beats: 'Grove', icon: '🔥', color: '#b4532a' },
    Grove: { beats: 'Stone', icon: '🌿', color: '#56663a' },
    Stone: { beats: 'Fire',  icon: '🪨', color: '#6f6a60' },
  };

  const MONSTERS = {
    ash_drake:      { name: 'Ash Drake',      power: 6, type: 'Fire',  flavor: 'Where it nests, the sand turns to glass.' },
    ember_phoenix:  { name: 'Ember Phoenix',  power: 5, type: 'Fire',  flavor: 'Kill it if you like. Bring more firewood.' },
    sand_serpent:   { name: 'Sand Serpent',   power: 3, type: 'Fire',  flavor: 'The dune that moves is not a dune.' },
    stone_sentinel: { name: 'Stone Sentinel', power: 6, type: 'Stone', flavor: 'Raised to guard a tomb no one remembers.' },
    ironback:       { name: 'Ironback',       power: 5, type: 'Stone', flavor: 'Hunters break their spears on it.' },
    hive_soldier:   { name: 'Hive Soldier',   power: 3, type: 'Stone', flavor: 'Mandibles first, questions never.' },
    wolf_runner:    { name: 'Wolf Runner',    power: 5, type: 'Grove', flavor: 'It smells the supply wagon before the soldiers.' },
    mire_stalker:   { name: 'Mire Stalker',   power: 4, type: 'Grove', flavor: 'It waits beneath the duckweed for weeks.' },
    hive_scout:     { name: 'Hive Scout',     power: 2, type: 'Grove', flavor: 'Where one is seen, a hundred are listening.' },
    moss_wisp:      { name: 'Moss Wisp',      power: 1, type: 'Grove', flavor: 'Follow its light and walk in circles till dawn.' },
  };
  for (const id in MONSTERS) MONSTERS[id].id = id;

  // Arena deck: one card is revealed mid-hand. Calm favors nobody.
  const ARENA_DECK = ['Fire', 'Fire', 'Grove', 'Grove', 'Stone', 'Stone', 'Calm', 'Calm'];

  const DATA = { TYPES, MONSTERS, ARENA_DECK };
  root.OAK = root.OAK || {};
  Object.assign(root.OAK, DATA);
  if (typeof module !== 'undefined') module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
