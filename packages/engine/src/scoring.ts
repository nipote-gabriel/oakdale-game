/**
 * Working out the total, in the rule book's order:
 *  1. replace gear values   2. add bonuses   3. ignored gear → 0
 *  4. highest gear → 0 (once)   5. flush and pattern bonuses (printed suits/numbers)
 *  6. hunter Power, after Power effects.   Then adjust the Threat and compare.
 */
import type { Effect } from '@olj/cards';
import { CLASSES } from './config.js';
import { dealerOrder, effectiveConfig, sources } from './effects.js';
import type { GameState, PlayerId } from './types.js';

export interface GearScore { id: string; suit: string; printed: number; value: number; notes: string[] }
export interface Breakdown {
  player: PlayerId; hunter: string; gear: GearScore[];
  isFlush: boolean; flush: number; patterns: number; power: number; total: number;
}
export interface HuntScore { totals: Breakdown[]; sum: number; threat: number; bounty: number; caught: boolean }

/** Effects that apply to scoring, given which traits are face up. */
function scoringEffects(s: GameState, trigger: string) {
  return sources(s, trigger);
}

export function threat(s: GameState, participants: number): number {
  const h = s.hunt!;
  let t = s.cards.monsters[h.monster].threat;
  for (const { e } of scoringEffects(s, 'scoreThreat')) {
    if (e.do !== 'changeThreat') continue;
    if (typeof e.perRaise === 'number') t += e.perRaise * h.raisesThisHunt;
    if (typeof e.perHunterBeyond === 'number') t += (e.by as number) * Math.max(0, participants - e.perHunterBeyond);
    else if (typeof e.by === 'number') t += e.by;
  }
  return Math.max(0, t);
}

export function bounty(s: GameState): number {
  const h = s.hunt!;
  let b = s.cards.monsters[h.monster].bounty;
  for (const { e } of sources(s, 'always')) if (e.do === 'changeBounty') b += e.by as number;
  return Math.max(0, b);
}

export function scoreHunt(s: GameState, participants: PlayerId[], opts: { ignoreHighest?: boolean } = {}): HuntScore {
  const h = s.hunt!;
  const cfg = effectiveConfig(s);
  const monster = s.cards.monsters[h.monster];
  const gearFx = scoringEffects(s, 'scoreGear');
  const powerFx = scoringEffects(s, 'scorePower');
  const fx = (name: string) => gearFx.filter((x) => x.e.do === name);

  let weakTo: string | null = CLASSES[monster.class].weakTo;
  let ignores: string | null = CLASSES[monster.class].ignores;
  for (const { e } of fx('clearClass')) { if (e.weakness) weakTo = null; if (e.ignores) ignores = null; }
  let weakMul = 1, weakBy = 0;
  for (const { e } of fx('changeWeakness')) { if (typeof e.mul === 'number') weakMul *= e.mul; if (typeof e.by === 'number') weakBy += e.by; }
  const weakBonus = cfg.weaknessBonus * weakMul + weakBy;

  const totals: Breakdown[] = participants.map((p) => {
    const hunter = s.cards.hunters[h.picks[p]];
    const gear: GearScore[] = (h.played[p] ?? []).map((id) => {
      const g = s.cards.gear[id];
      return { id, suit: g.suit, printed: g.number, value: g.number, notes: [] };
    });
    // 1. Replace gear values.
    for (const { e, card } of fx('setGearValue')) {
      if (!Array.isArray(e.numbers)) continue;
      for (const g of gear) if ((e.numbers as number[]).includes(g.printed)) { g.value = e.value as number; g.notes.push(`${card}: counts as ${e.value}`); }
    }
    // 2. Bonuses.
    for (const g of gear) {
      if (g.suit === hunter.suit) { g.value += cfg.matchBonus; g.notes.push(`match +${cfg.matchBonus}`); }
      if (weakTo && g.suit === weakTo) { g.value += weakBonus; g.notes.push(`weakness +${weakBonus}`); }
      for (const { e, card } of fx('addGearValue')) if (!e.suit || e.suit === g.suit) { g.value += e.by as number; g.notes.push(`${card}: +${e.by}`); }
    }
    // 3. Ignored gear counts as 0.
    for (const g of gear) if (ignores && g.suit === ignores) { g.value = 0; g.notes.push('ignored'); }
    // 4. Highest gear card counts as 0 (applied once, whatever the number of effects).
    if (!opts.ignoreHighest && fx('setGearValue').some(({ e }) => e.which === 'highest') && gear.length) {
      const top = gear.reduce((a, b) => (b.value > a.value ? b : a));
      top.value = 0; top.notes.push('highest counts as 0');
    }
    // 5. Flush and patterns check printed suits and numbers.
    const isFlush = gear.length === 3 && gear.every((g) => g.suit === hunter.suit);
    let flush = 0;
    if (isFlush) flush = flushValue(cfg.flushBonus, gearFx.filter((x) => x.e.do === 'changeFlush' && (x.e.who !== 'self' || x.owner === p)).map((x) => x.e));
    let patterns = 0;
    const nums = gear.map((g) => g.printed).sort((a, b) => a - b);
    for (const { e } of fx('patternBonus')) {
      if (e.pattern === 'sequence' && nums.length === 3 && nums[1] === nums[0] + 1 && nums[2] === nums[1] + 1) patterns += e.by as number;
      if (e.pattern === 'pair' && nums.some((n, i) => nums.indexOf(n) !== i)) patterns += e.by as number;
    }
    return { player: p, hunter: hunter.id, gear, isFlush, flush, patterns, power: hunter.power, total: 0 };
  });

  // 4b. "The single highest gear card in the hunt counts as 0": after each player's own, one card in all.
  // Ties go to the player closest to the dealer's left.
  if (!opts.ignoreHighest && fx('setGearValue').some(({ e }) => e.which === 'highestInHunt')) {
    let top: GearScore | null = null;
    for (const pid of dealerOrder(s, participants)) for (const g of totals.find((t) => t.player === pid)!.gear) if (!top || g.value > top.value) top = g;
    if (top && top.value > 0) { top.value = 0; top.notes.push('highest in the hunt counts as 0'); }
  }
  // 6. Power, after effects on Power. Threshold effects first, then "highest counts as 0".
  for (const { e } of powerFx) {
    if (e.do !== 'setPower' || e.which === 'highest') continue;
    for (const t of totals) if (typeof e.ifAtLeast !== 'number' || t.power >= e.ifAtLeast) t.power = e.value as number;
  }
  if (powerFx.some(({ e }) => e.do === 'setPower' && e.which === 'highest') && totals.length) {
    const max = Math.max(...totals.map((t) => t.power));
    const first = dealerOrder(s, totals.filter((t) => t.power === max).map((t) => t.player))[0];
    totals.find((t) => t.player === first)!.power = 0;
  }
  for (const t of totals) t.total = t.gear.reduce((a, g) => a + g.value, 0) + t.flush + t.patterns + t.power;

  const sum = totals.reduce((a, t) => a + t.total, 0);
  const th = threat(s, participants.length);
  return { totals, sum, threat: th, bounty: bounty(s), caught: sum >= th };
}

/**
 * Flush value: base + additions (min 0), times multipliers. Any "worth 0" beats everything.
 */
export function flushValue(base: number, effects: Effect[]): number {
  if (effects.some((e) => e.set === 0)) return 0;
  let v = base;
  for (const e of effects) if (typeof e.by === 'number') v += e.by;
  v = Math.max(0, v);
  for (const e of effects) if (typeof e.mul === 'number') v *= e.mul;
  return v;
}
