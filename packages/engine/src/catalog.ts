import { SETS, type CardSet } from '@olj/cards';
import type { Catalog } from './types.js';

/** Collect the named sets (plus any extra sets given as data) into one catalog. */
export function buildCatalog(setIds: string[], extra: CardSet[] = [], exclude: string[] = []): Catalog {
  const sets = [...setIds.map((id) => {
    const s = SETS[id] ?? extra.find((x) => x.id === id);
    if (!s) throw new Error(`Unknown card set "${id}"`);
    return s;
  }), ...extra.filter((x) => !setIds.includes(x.id))];
  const keywords = new Map(sets.flatMap((s) => s.keywords).map((k) => [k.id, k]));
  const skip = new Set(exclude);
  const cat: Catalog = { gear: {}, hunters: {}, monsters: {}, traits: {}, resources: {} };
  for (const s of sets) {
    for (const g of s.gear) if (!skip.has(g.id)) cat.gear[g.id] = g;
    for (const h of s.hunters) if (!skip.has(h.id)) cat.hunters[h.id] = h;
    for (const t of s.traits) if (!skip.has(t.id)) cat.traits[t.id] = t;
    for (const r of s.resources) if (!skip.has(r.id)) cat.resources[r.id] = r;
    for (const m of s.monsters) {
      if (skip.has(m.id)) continue;
      const kw = m.keywords.flatMap((k) => {
        const def = keywords.get(k);
        if (!def) throw new Error(`${m.id}: unknown keyword "${k}"`);
        return def.effects;
      });
      cat.monsters[m.id] = { ...m, effects: [...m.ability, ...kw] };
    }
  }
  return structuredClone(cat);
}
