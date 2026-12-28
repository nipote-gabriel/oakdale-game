/** Every tuning number in the rule book. */
export const config = {
  startingCash: 100,
  ante: 5,
  bidStep: 5,
  weaknessBonus: 3,
  matchBonus: 1,
  huntersDealt: 2,
  traitsPerHand: 2,
  handSize: 2,
  monsterMix: { small: 4, standard: 4, big: 3 },
  bosses: 1,
};
export type Config = typeof config;

export const CLASSES = {
  machine: { weakTo: 'pulse', ignores: 'blade' },
  beast: { weakTo: 'net', ignores: 'hack' },
  program: { weakTo: 'hack', ignores: 'net' },
  freak: { weakTo: 'blade', ignores: 'pulse' },
} as const;

export const huntsIn = (c: Config) => c.monsterMix.small + c.monsterMix.standard + c.monsterMix.big + c.bosses;
