import type { Effect, GearCard, HunterCard, MonsterCard, ResourceCard, TraitCard } from '@olj/cards';
import type { Config } from './config.js';

export type PlayerId = string;

export type Phase =
  | 'SETUP' | 'PAY_IN' | 'CHOOSE_HUNTER' | 'TRAIT' | 'BET' | 'PLAY_GEAR'
  | 'SOLO_PLAY' | 'SOLO_REVEAL' | 'DEAL' | 'REVEAL'
  | 'LAST_SECOND_DEAL' | 'SHOOTOUT_CHOICE' | 'SHOOTOUT_DICE' | 'SHOOTOUT_DEFEND' | 'TAKE_THINGS'
  | 'BLAME' | 'BLAME_REACT' | 'HOARD_SWAP' | 'SETTLE' | 'BETWEEN_HUNTS' | 'GAME_OVER';

/** A monster with its keywords expanded into its ability effects. */
export interface Monster extends MonsterCard { effects: Effect[] }

export interface Catalog {
  gear: Record<string, GearCard>;
  hunters: Record<string, HunterCard>;
  monsters: Record<string, Monster>;
  traits: Record<string, TraitCard>;
  resources: Record<string, ResourceCard>;
}

export interface ResourceInstance { uid: string; card: string; uses: number; acquiredHunt: number }

export interface PlayerState {
  id: PlayerId; name: string; seat: number;
  cash: number; crew: string[]; resources: ResourceInstance[]; blame: number; busts: number;
}

export interface TraitSlot { id: string; faceUp: boolean }

export interface DealState {
  kind: 'deal' | 'lastSecond';
  players: PlayerId[];
  proposal: Record<PlayerId, number> | null;
  proposer: PlayerId | null;
  accepted: PlayerId[];
  declined: PlayerId[];
  proposals: number;
  limit: number;
}

export interface LeaveRecord { roll: number; cashLoss: number; owesThing: boolean }

export interface ShootoutState {
  roll: number;
  dealPlayers: PlayerId[];
  standing: PlayerId[];
  calledOffBy: PlayerId | null;
  startCash: Record<PlayerId, number>;
  left: Record<PlayerId, LeaveRecord>;
  dead: PlayerId[];
  choices: Record<PlayerId, { stay: boolean; target: PlayerId | null }>;
  revealed: Record<PlayerId, string[]>;
  weapon: PlayerId[];
  dice: Record<PlayerId, number[]>;
  totals: Record<PlayerId, number>;
  passed: PlayerId[];
  hits: Record<PlayerId, PlayerId[]>;
  blocks: Record<PlayerId, number>;
  onceUsed: string[];
  winner: PlayerId | null;
  takeFrom: PlayerId[];
}

export interface HuntState {
  no: number;
  monster: string;
  traits: TraitSlot[];
  players: PlayerId[];
  inIds: PlayerId[];
  bailed: PlayerId[];
  allIn: PlayerId[];
  picks: Record<PlayerId, string>;
  hands: Record<PlayerId, string[]>;
  played: Record<PlayerId, string[]>;
  pending: Record<PlayerId, unknown>;
  round: number;
  roundBets: Record<PlayerId, number>;
  currentBet: number;
  raisesThisRound: number;
  raisesThisHunt: number;
  toAct: PlayerId | null;
  needToAct: PlayerId[];
  peeks: Record<PlayerId, number[]>;
  deal: DealState | null;
  agreed: { shares: Record<PlayerId, number>; bounty: number; players: PlayerId[] } | null;
  shootout: ShootoutState | null;
  blame: { candidate: PlayerId | null; votes: Record<PlayerId, PlayerId>; voters: PlayerId[] } | null;
  hoard: { player: PlayerId; drawn: ResourceInstance }[];
  outcome: HuntOutcome | null;
  lastSecond: boolean;
}

export type HuntOutcome = 'catch' | 'fellShort' | 'shootoutWinner' | 'shootoutNoWinner' | 'soloCatch' | 'soloEscape';

export interface GameState {
  v: 1;
  seed: number;
  rng: number;
  sets: string[];
  baseConfig: Config;
  cards: Catalog;
  players: PlayerState[];
  bank: number;
  pot: number;
  dealer: number;
  huntNo: number;
  huntsCompleted: number;
  phase: Phase;
  setupDealt: Record<PlayerId, string[]>;
  pendingSetup: Record<PlayerId, string[]>;
  hunt: HuntState | null;
  decks: {
    monsters: string[]; caught: string[]; hunters: string[]; traits: string[]; gear: string[];
    resources: ResourceInstance[]; resourceDiscard: ResourceInstance[]; market: ResourceInstance[];
  };
  loose: { id: string; hunt: number }[];
  escapes: number;
  between: { order: PlayerId[]; index: number; recruited: boolean; bought: boolean } | null;
  winners: PlayerId[];
  endReason: 'retire' | 'collapse' | 'exhausted' | null;
  nextUid: number;
}

export type Action =
  | { type: 'keepHunters'; player: PlayerId; hunters: string[] }
  | { type: 'pickHunter'; player: PlayerId; hunter: string }
  | { type: 'check'; player: PlayerId }
  | { type: 'call'; player: PlayerId }
  | { type: 'raise'; player: PlayerId; amount: number }
  | { type: 'bail'; player: PlayerId }
  | { type: 'playGear'; player: PlayerId; gear: string }
  | { type: 'proposeSplit'; player: PlayerId; shares: Record<PlayerId, number> }
  | { type: 'acceptSplit'; player: PlayerId }
  | { type: 'callOffDeal'; player: PlayerId }
  | { type: 'shootoutChoice'; player: PlayerId; stay: boolean; target?: PlayerId | null; use?: string }
  | { type: 'revealGear'; player: PlayerId; gear: string; delta?: 1 | -1 }
  | { type: 'useResource'; player: PlayerId; resource: string; target?: PlayerId }
  | { type: 'voteBlame'; player: PlayerId; target: PlayerId }
  | { type: 'takeThing'; player: PlayerId; from: PlayerId; kind: 'resource' | 'hunter' | 'cash'; id?: string }
  | { type: 'recruit'; player: PlayerId }
  | { type: 'buyResource'; player: PlayerId; index: number }
  | { type: 'swapResource'; player: PlayerId; discard: string }
  | { type: 'pass'; player: PlayerId }
  | { type: 'timeout'; player?: PlayerId };

export type ActionType = Action['type'];

/** Something that happened, for the interface and the game log. */
export interface GameEvent { type: string; [k: string]: unknown }

export interface CreateOptions {
  players: number | { id: PlayerId; name?: string }[];
  seed: number;
  sets: string[];
  config?: Partial<Config>;
  /** Extra card sets given as data (used by tests and the card workshop). */
  extraSets?: import('@olj/cards').CardSet[];
  /** Card ids to leave out of the game (used by cards:test). */
  exclude?: string[];
  /** A fixed starting position, for tests and tutorials. */
  scenario?: Scenario;
}

/**
 * A fixed starting position. With `crews` (one entry per player) the game skips
 * choosing hunters and starts the first hunt at once.
 */
export interface Scenario {
  crews?: Record<PlayerId, string[]>;
  /** Cash after setup, before the first pay-in. The bank makes up the difference. */
  cash?: Record<PlayerId, number>;
  /** Seat number of the dealer. */
  dealer?: number;
  /** Monsters on top of the deck, first one flipped first. */
  monsters?: string[];
  /** Traits on top of the deck, first one dealt first. */
  traits?: string[];
  /** Monsters already on the loose (each counts as one escape). */
  loose?: string[];
  escapes?: number;
  /** Resource cards each player holds, usable from the first hunt. */
  resources?: Record<PlayerId, string[]>;
}

export class IllegalAction extends Error {}
