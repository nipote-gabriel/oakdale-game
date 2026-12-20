/*
 * Cypher of Kingdoms — card definitions.
 */
(function (root) {
  // Creature lands. Each land has an opposite that weakens it.
  const LANDS = {
    Forest:   { color: '#3f7a3a', opposite: 'Desert' },
    Swamp:    { color: '#5d4f86', opposite: 'Mountain' },
    Desert:   { color: '#c08a24', opposite: 'Forest' },
    Mountain: { color: '#5f7488', opposite: 'Swamp' },
  };

  const GEMS = {
    Emerald:  { color: '#2f9e6b' },
    Sapphire: { color: '#3a6fd8' },
    Topaz:    { color: '#e0a526' },
    Ruby:     { color: '#cf3a4a' },
  };

  // Power 0–12. Each kingdom holds one of each, with random lands.
  const RANKS = [
    { power: 0,  name: 'Wisp',     art: 'moss_wisp' },
    { power: 1,  name: 'Scout',    art: 'hive_scout' },
    { power: 2,  name: 'Drone',    art: 'hive_soldier' },
    { power: 3,  name: 'Serpent',  art: 'sand_serpent' },
    { power: 4,  name: 'Stalker',  art: 'mire_stalker' },
    { power: 5,  name: 'Runner',   art: 'wolf_runner' },
    { power: 6,  name: 'Ironback', art: 'ironback' },
    { power: 7,  name: 'Sentinel', art: 'stone_sentinel' },
    { power: 8,  name: 'Phoenix',  art: 'ember_phoenix' },
    { power: 9,  name: 'Drake',    art: 'ash_drake' },
    { power: 10, name: 'Wyrm',     art: 'wyrm' },
    { power: 11, name: 'Colossus', art: 'colossus' },
    { power: 12, name: 'Ancient',  art: 'ancient' },
  ];

  const KINGDOMS = [
    { name: 'You', title: 'your kingdom' },
    { name: 'Thornwold', title: 'the Thornwold' },
    { name: 'Duskmire', title: 'Duskmire' },
    { name: 'Highcrag', title: 'Highcrag' },
  ];

  const DATA = { LANDS, GEMS, RANKS, KINGDOMS };
  root.OAK = root.OAK || {};
  Object.assign(root.OAK, DATA);
  if (typeof module !== 'undefined') module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
