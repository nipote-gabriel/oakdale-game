/**
 * Card data. Each set is a folder of JSON files under `sets/<id>/`.
 * The effect vocabulary and its checks live in the engine.
 */
import oneSet from '../sets/one/set.json' with { type: 'json' };
import oneGear from '../sets/one/gear.json' with { type: 'json' };
import oneMonsters from '../sets/one/monsters.json' with { type: 'json' };
import oneTraits from '../sets/one/traits.json' with { type: 'json' };
import oneHunters from '../sets/one/hunters.json' with { type: 'json' };

export type Suit = 'blade' | 'pulse' | 'net' | 'hack';
export type MonsterClass = 'machine' | 'beast' | 'program' | 'freak';
export type Size = 'small' | 'standard' | 'big' | 'boss';

export interface TraitEffect { do: string; [setting: string]: unknown }
export interface GearCard { id: string; suit: Suit; number: number }
export interface MonsterCard { id: string; name: string; size: Size; class: MonsterClass; threat: number; bounty: number; flavor: string }
export interface TraitCard { id: string; name: string; rulesText: string; effects: TraitEffect[] }
export interface HunterCard { id: string; name: string; suit: Suit; power: number; rulesText: string; ability: TraitEffect[]; flavor: string }
export interface CardSet { id: string; name: string; version: number; gear: GearCard[]; monsters: MonsterCard[]; traits: TraitCard[]; hunters: HunterCard[] }

export const SETS: Record<string, CardSet> = {
  one: { ...oneSet, gear: oneGear as GearCard[], monsters: oneMonsters as MonsterCard[], traits: oneTraits as TraitCard[], hunters: oneHunters as HunterCard[] },
};
