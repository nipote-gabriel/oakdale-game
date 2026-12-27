/** Every tuning value. A room may override any of them. */
export const config = {
  startingCash: 50, retireAt: 200, collapseAt: 6, blameCost: 50,
  ante: 5, smallBlind: 5, bigBlind: 10, maxBlindDoublings: 1, maxRaisesPerRound: 3,
  handSize: 5, matchBonus: 1, weaknessBonus: 2, flushBonus: 6,
  huntersDealt: 3, huntersKept: 2, maxCrew: 3, recruitCost: 15, restartCash: 25,
  marketSize: 3, resourceCost: 10, maxResources: 2,
  shootoutRolls: 3, thingCashValue: 25,
  dealSeconds: 60, lastSecondDealSeconds: 15, turnSeconds: 30,
  acts: [
    { small: 4, standard: 4, big: 0, boss: 0 },
    { small: 2, standard: 4, big: 3, boss: 0 },
    { small: 0, standard: 2, big: 3, boss: 2 },
  ],
  bossesMinPlayers: 4,
  // Added for Set One's effects (see DECISIONS.md).
  leaveCost: 0,        // extra cash lost whenever a player leaves a shootout
  faceUpTraits: 2,     // how many of the three traits are dealt face up
};

export type Config = typeof config;
export type NumericConfigKey = { [K in keyof Config]: Config[K] extends number ? K : never }[keyof Config];

/** Keys a card may change with `changeConfig`. */
export const CONFIG_KEYS = (Object.keys(config) as (keyof Config)[]).filter((k) => typeof config[k] === 'number') as NumericConfigKey[];

/** Lower bounds applied after effects change a value. */
export const CONFIG_FLOORS: Partial<Record<NumericConfigKey, number>> = {
  handSize: 3, maxResources: 0, maxCrew: 1, flushBonus: 0, faceUpTraits: 0, maxRaisesPerRound: 0,
  ante: 0, smallBlind: 0, bigBlind: 1, recruitCost: 0, resourceCost: 0, restartCash: 0,
  dealSeconds: 1, lastSecondDealSeconds: 1, blameCost: 0, weaknessBonus: 0, leaveCost: 0,
};

/** The class table from the rule book. */
export const CLASSES = {
  machine: { weakTo: 'pulse', ignores: 'blade' },
  beast: { weakTo: 'net', ignores: 'hack' },
  program: { weakTo: 'hack', ignores: 'net' },
  freak: { weakTo: 'blade', ignores: 'pulse' },
} as const;

export const SIZE_RANGES = {
  small: { threat: [18, 26], bounty: [15, 25] },
  standard: { threat: [38, 52], bounty: [30, 60] },
  big: { threat: [62, 76], bounty: [75, 110] },
  boss: { threat: [88, Infinity], bounty: [150, Infinity] },
} as const;
