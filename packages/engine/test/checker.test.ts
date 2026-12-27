import { describe, expect, it } from 'vitest';
import { SETS, type CardSet } from '@olj/cards';
import { checkSets } from '../src/index.js';
import { TEST_SET } from './helpers.js';

const bad = (change: (s: CardSet) => void) => {
  const s = structuredClone(SETS.one);
  change(s);
  return checkSets([s]).errors.join('\n');
};

describe('the card checker', () => {
  it('passes Set One and the JSON test set', () => {
    expect(checkSets([SETS.one]).errors).toEqual([]);
    expect(checkSets([SETS.one, TEST_SET]).errors).toEqual([]);
  });
  it('fails a duplicate id', () => { expect(bad((s) => s.traits.push({ ...s.traits[0] }))).toMatch(/duplicate id/); });
  it('fails an unknown effect', () => {
    expect(bad((s) => { s.traits[0].effects = [{ on: 'scoreGear', do: 'explode' }]; })).toMatch(/unknown/i);
    expect(bad((s) => { s.traits[0].effects = [{ on: 'sometimes', do: 'changeThreat', by: 1 }]; })).toMatch(/trigger|unknown/i);
    expect(bad((s) => { s.traits[0].effects = [{ on: 'scoreThreat', do: 'changeThreat', by: 1, wobble: true }]; })).toMatch(/wobble|unrecognized/i);
  });
  it('fails a number outside its size range', () => {
    expect(bad((s) => { s.monsters[0].threat = 40; })).toMatch(/threat 40 is outside small range/);
    expect(bad((s) => { s.monsters[0].bounty = 500; })).toMatch(/bounty 500 is outside/);
  });
  it('fails a missing On the loose effect', () => { expect(bad((s) => { s.monsters[0].loose = []; })).toMatch(/missing On the loose effect/); });
  it('fails rules text over 140 characters', () => { expect(bad((s) => { s.traits[0].rulesText = 'x'.repeat(141); })).toMatch(/141 characters/); });
  it('fails an unknown keyword', () => { expect(bad((s) => { s.monsters[0].keywords = ['sparkle']; })).toMatch(/unknown keyword/); });
});

describe('the engine code', () => {
  it('never mentions a card by name or id', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(import.meta.dirname, '../src');
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p); } };
    walk(root);
    const set = SETS.one;
    const cards = [...set.gear, ...set.hunters, ...set.monsters, ...set.traits, ...set.resources];
    // Names short enough to be ordinary words (e.g. "Potion") are checked as ids only.
    const names = cards.map((c) => c.name).filter((n) => n.split(' ').length > 1 && !/^(Net|Hack|Blade|Pulse) \d$/.test(n));
    const hits: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const c of cards) if (text.includes(c.id)) hits.push(`${f}: ${c.id}`);
      for (const n of names) if (text.includes(n)) hits.push(`${f}: ${n}`);
    }
    expect(hits).toEqual([]);
  });
});
