/**
 * Score previews for an interface: what a player's own gear is worth given what
 * they can see (the monster, known traits, loose monsters, their hunter).
 * Uses the real scoring rules on a small made-up state.
 */
import type { Config } from './config.js';
import { bounty, scoreHunt, threat, type Breakdown } from './scoring.js';
import type { Catalog, GameState } from './types.js';

export interface PreviewInput {
  monster: string;
  /** Trait ids the player can see (face up or peeked). */
  traits: string[];
  loose: string[];
  hunter: string;
  gear: string[];
  raisesThisHunt?: number;
  huntsCompleted?: number;
  /** Leave out "highest card counts as 0" effects (for valuing one card on its own). */
  ignoreHighest?: boolean;
}

function miniState(cards: Catalog, baseConfig: Config, i: PreviewInput): GameState {
  return {
    cards, baseConfig, dealer: 0, huntNo: 1, huntsCompleted: i.huntsCompleted ?? 0,
    players: [{ id: 'me', name: 'me', seat: 0, cash: 0, crew: i.hunter ? [i.hunter] : [], resources: [], blame: 0, busts: 0 }],
    loose: i.loose.map((id) => ({ id, hunt: 0 })),
    hunt: {
      no: 1, monster: i.monster, traits: i.traits.map((id) => ({ id, faceUp: true })), picks: i.hunter ? { me: i.hunter } : {}, played: { me: i.gear },
      inIds: ['me'], raisesThisHunt: i.raisesThisHunt ?? 0,
    },
  } as unknown as GameState;
}

export function previewScore(cards: Catalog, baseConfig: Config, i: PreviewInput): Breakdown {
  return scoreHunt(miniState(cards, baseConfig, i), ['me'], { ignoreHighest: i.ignoreHighest }).totals[0];
}

/** Threat after the known traits, raises and loose monsters, for `hunters` hunters in. */
export function previewThreat(cards: Catalog, baseConfig: Config, i: Omit<PreviewInput, 'hunter' | 'gear'>, hunters: number): number {
  return threat(miniState(cards, baseConfig, { ...i, hunter: '', gear: [] }), hunters);
}

/** Bounty after the known traits and loose monsters. */
export function previewBounty(cards: Catalog, baseConfig: Config, i: Omit<PreviewInput, 'hunter' | 'gear'>): number {
  return bounty(miniState(cards, baseConfig, { ...i, hunter: '', gear: [] }));
}

/** Each card's value on its own, with every bonus that applies. */
export function gearValues(cards: Catalog, baseConfig: Config, i: Omit<PreviewInput, 'gear'>, gear: string[]): Record<string, number> {
  return Object.fromEntries(gear.map((g) => [g, previewScore(cards, baseConfig, { ...i, gear: [g], ignoreHighest: true }).gear[0].value]));
}
