/**
 * Card data. Each set is a folder of JSON files under `sets/<id>/`.
 * This package only holds data and its TypeScript shape; validation and
 * the effect vocabulary live in the engine (see engine/src/registry.ts).
 */
import oneSet from '../sets/one/set.json' with { type: 'json' };
import oneGear from '../sets/one/gear.json' with { type: 'json' };
import oneHunters from '../sets/one/hunters.json' with { type: 'json' };
import oneMonsters from '../sets/one/monsters.json' with { type: 'json' };
import oneTraits from '../sets/one/traits.json' with { type: 'json' };
import oneResources from '../sets/one/resources.json' with { type: 'json' };
import oneKeywords from '../sets/one/keywords.json' with { type: 'json' };

export type Suit = 'blade' | 'pulse' | 'net' | 'hack';
export type MonsterClass = 'machine' | 'beast' | 'program' | 'freak';
export type Size = 'small' | 'standard' | 'big' | 'boss';

/** An effect: a trigger (`on`), an action (`do`) and its settings. */
export interface Effect {
  on: string;
  do: string;
  [setting: string]: unknown;
}

export interface GearCard { id: string; set: string; name: string; suit: Suit; number: number; shootout?: 'armor' | 'weapon' | 'scope'; version?: number }
export interface HunterCard { id: string; set: string; name: string; suit: Suit; power: number; hits: number[][]; rulesText: string; ability: Effect[]; flavor?: string; version?: number }
export interface MonsterCard {
  id: string; set: string; name: string; class: MonsterClass; size: Size; threat: number; bounty: number; flavor: string;
  keywords: string[]; abilityText: string; ability: Effect[]; looseText: string; loose: Effect[]; version?: number;
}
export interface TraitCard { id: string; set: string; name: string; rulesText: string; effects: Effect[]; version?: number }
export interface ResourceCard { id: string; set: string; name: string; uses: number; copies: number; when: string; rulesText: string; effects: Effect[]; version?: number }
export interface Keyword { id: string; name: string; rulesText: string; effects: Effect[] }

export interface CardSet {
  id: string; name: string; version: number;
  gear: GearCard[]; hunters: HunterCard[]; monsters: MonsterCard[]; traits: TraitCard[]; resources: ResourceCard[]; keywords: Keyword[];
}

export const SETS: Record<string, CardSet> = {
  one: {
    ...(oneSet as { id: string; name: string; version: number }),
    gear: oneGear as GearCard[],
    hunters: oneHunters as HunterCard[],
    monsters: oneMonsters as MonsterCard[],
    traits: oneTraits as TraitCard[],
    resources: oneResources as ResourceCard[],
    keywords: oneKeywords as Keyword[],
  },
};
