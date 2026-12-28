import type { GearCard, HunterCard, MonsterCard, TraitCard } from '@olj/cards';
import type { Config } from './config.js';

export interface Catalog { gear: Record<string, GearCard>; monsters: Record<string, MonsterCard>; traits: Record<string, TraitCard>; hunters: Record<string, HunterCard> }

export type Phase = 'PICK' | 'BID' | 'MATCH' | 'GAME_OVER';

export interface PlayerState {
  id: string; name: string; cash: number;
  hunter: string | null; offered: string[]; // the hunters dealt to choose from
  out: boolean;        // busted out of the game
  folded: boolean;     // out of this hand
  hand: string[];      // gear ids
  put: number;         // paid into the pot this hand
  bid: number | null;  // secret bid this round
  choice: 'match' | 'fold' | null;
  pending: boolean;    // still has to act in this phase
}

export interface GameState {
  v: 3; seed: number; rng: number; config: Config; cards: Catalog;
  players: PlayerState[];
  decks: { gear: string[]; traits: string[]; monsters: string[] };
  phase: Phase;
  huntNo: number; hunts: number;
  monster: string | null; traits: string[];
  round: number;       // 1 = after the monster, 2 and 3 = after each trait
  pot: number; topBid: number;
  bankPaid: number; bankReturned: number;
  winners: string[];
}

export type Action =
  | { type: 'pickHunter'; player: string; hunter: string }
  | { type: 'bid'; player: string; amount: number }
  | { type: 'match'; player: string }
  | { type: 'fold'; player: string };

export interface GameEvent { type: string; [k: string]: unknown }

export interface CreateOptions { seed: number; players: { id: string; name: string }[]; sets?: string[]; config?: Partial<Config> }

export class IllegalAction extends Error {}
