import type { GearCard, HunterCard, MonsterCard, TraitCard } from '@olj/cards';
import { CLASSES, type Config } from './config.js';

export interface CardScore { id: string; value: number; notes: string[] }
export interface Score { total: number; cards: CardScore[]; bonuses: { label: string; by: number }[] }

type Fx = { do: string; from: string; [k: string]: unknown };
const effects = (traits: TraitCard[]): Fx[] => traits.flatMap((t) => t.effects.map((e) => ({ ...e, from: t.name })));

/** Scores a hunter and a hand of gear against a monster and the traits turned over so far, in rule-book order. */
export function scoreHand(hand: GearCard[], monster: MonsterCard, traits: TraitCard[], cfg: Config, hunter?: HunterCard): Score {
  const fx: Fx[] = [...effects(traits), ...(hunter ? hunter.ability.map((e) => ({ ...e, from: hunter.name })) : [])];
  const halfIgnored = fx.some((e) => e.do === 'ignoredHalf');
  const cls = CLASSES[monster.class];
  const wfx = fx.filter((e) => e.do === 'weaknessBonus');
  const weak = wfx.reduce((v, e) => Math.max(v, e.to as number), cfg.weaknessBonus);
  const weakNote = wfx.length ? `${wfx[0].from}: weakness +${weak}` : `weakness +${weak}`;
  const cards: (CardScore & { ignored: boolean })[] = hand.map((g) => {
    const c = { id: g.id, value: g.number, notes: [] as string[], ignored: false };
    // 1. swap values
    for (const e of fx) if (e.do === 'setValue' && (e.numbers as number[]).includes(g.number)) { c.value = e.to as number; c.notes.push(`${e.from}: counts ${c.value}`); }
    // 2. ignored suit
    if (g.suit === cls.ignores) {
      if (halfIgnored) { c.value = Math.floor(c.value / 2); c.notes.push(`ignored suit: half`); }
      else { c.value = 0; c.notes.push('ignored suit: 0'); }
      c.ignored = true; return c;
    }
    // 3. bonuses
    if (g.suit === cls.weakTo) { c.value += weak; c.notes.push(weakNote); }
    if (hunter && g.suit === hunter.suit) { c.value += cfg.matchBonus; c.notes.push(`match +${cfg.matchBonus}`); }
    for (const e of fx) {
      if (e.do === 'suitBonus' && e.suit === g.suit) { c.value += e.by as number; c.notes.push(`${e.from} +${e.by}`); }
      if (e.do === 'parityBonus' && (g.number % 2 === 1) === (e.parity === 'odd')) { c.value += e.by as number; c.notes.push(`${e.from} +${e.by}`); }
    }
    return c;
  });
  // 4. high and low (a card at 0 still counts; ties: the first card is the higher)
  if (cards.length === 2) {
    const hi = cards[0].value >= cards[1].value ? 0 : 1;
    const lo = 1 - hi;
    for (const e of fx) {
      if (e.do === 'lowerTimes' && !cards[lo].ignored) { cards[lo].value *= e.by as number; cards[lo].notes.push(`${e.from} ×${e.by}`); }
    }
    for (const e of fx) {
      if (e.do === 'higherHalf' && !cards[hi].ignored) { cards[hi].value = Math.floor(cards[hi].value / 2); cards[hi].notes.push(`${e.from}: half`); }
    }
  }
  // 5. hand bonuses on printed numbers and suits
  const bonuses: { label: string; by: number }[] = [];
  if (hand.length === 2) {
    for (const e of fx) {
      if (e.do === 'pairBonus' && hand[0].number === hand[1].number) bonuses.push({ label: e.from, by: e.by as number });
      if (e.do === 'suitedBonus' && hand[0].suit === hand[1].suit) bonuses.push({ label: e.from, by: e.by as number });
    }
  }
  if (hunter && hunter.power) bonuses.push({ label: 'Power', by: hunter.power });
  const total = cards.reduce((t, c) => t + c.value, 0) + bonuses.reduce((t, b) => t + b.by, 0);
  return { total, cards: cards.map(({ ignored: _i, ...c }) => c), bonuses };
}

export function threatOf(monster: MonsterCard, traits: TraitCard[], playersIn: number) {
  let t = monster.threat;
  for (const e of effects(traits)) {
    if (e.do === 'threat') t += e.by as number;
    if (e.do === 'threatPerPlayer') t += (e.by as number) * playersIn;
  }
  return Math.max(0, t);
}

export function bountyOf(monster: MonsterCard, traits: TraitCard[]) {
  let b = monster.bounty;
  for (const e of effects(traits)) if (e.do === 'bountyTimes') b *= e.by as number;
  return b;
}
