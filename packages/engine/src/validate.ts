import type { CardSet } from '@olj/cards';

/** The trait effect vocabulary and the settings each one needs. */
export const EFFECTS: Record<string, string[]> = {
  suitBonus: ['suit', 'by'], parityBonus: ['parity', 'by'], setValue: ['numbers', 'to'],
  lowerTimes: ['by'], higherHalf: [], pairBonus: ['by'], suitedBonus: ['by'],
  weaknessBonus: ['to'], threat: ['by'], threatPerPlayer: ['by'], bountyTimes: ['by'],
};
const SUITS = ['blade', 'pulse', 'net', 'hack'], CLASSES = ['machine', 'beast', 'program', 'freak'], SIZES = ['small', 'standard', 'big', 'boss'];

export function checkSets(sets: CardSet[]): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  const seen = (id: string) => { if (ids.has(id)) errs.push(`${id}: duplicate id`); ids.add(id); };
  for (const s of sets) {
    for (const g of s.gear) { seen(g.id); if (!SUITS.includes(g.suit)) errs.push(`${g.id}: bad suit "${g.suit}"`); if (!Number.isInteger(g.number) || g.number < 1 || g.number > 10) errs.push(`${g.id}: number must be 1 to 10`); }
    for (const m of s.monsters) {
      seen(m.id);
      if (!CLASSES.includes(m.class)) errs.push(`${m.id}: bad class "${m.class}"`);
      if (!SIZES.includes(m.size)) errs.push(`${m.id}: bad size "${m.size}"`);
      if (!(m.threat > 0) || !(m.bounty > 0)) errs.push(`${m.id}: threat and bounty must be positive`);
    }
    for (const t of s.traits) {
      seen(t.id);
      if (!t.rulesText) errs.push(`${t.id}: missing rules text`);
      if (!t.effects.length) errs.push(`${t.id}: no effects`);
      for (const e of t.effects) {
        const need = EFFECTS[e.do];
        if (!need) { errs.push(`${t.id}: unknown effect "${e.do}"`); continue; }
        for (const k of need) if (e[k] === undefined) errs.push(`${t.id}: effect "${e.do}" needs "${k}"`);
        for (const k of Object.keys(e)) if (k !== 'do' && !need.includes(k)) errs.push(`${t.id}: effect "${e.do}" has unknown setting "${k}"`);
        if (e.suit !== undefined && !SUITS.includes(e.suit as string)) errs.push(`${t.id}: bad suit "${e.suit}"`);
      }
    }
  }
  return errs;
}
