/** Card validation: shapes (Zod), the effect vocabulary, size ranges and text length. */
import { z } from 'zod';
import type { CardSet } from '@olj/cards';
import { SIZE_RANGES } from './config.js';
import { checkEffect } from './registry.js';

const suit = z.enum(['blade', 'pulse', 'net', 'hack']);
const effects = z.array(z.record(z.string(), z.unknown()));
const id = z.string().regex(/^[a-z0-9]+\.(gear|hunter|monster|trait|resource)\.[a-z0-9-]+$/, 'ids look like set.type.name');

export const GearSchema = z.object({ id, set: z.string(), name: z.string(), suit, number: z.number().int().min(1).max(7), shootout: z.enum(['armor', 'weapon', 'scope']).optional(), version: z.number().optional() }).strict();
export const HunterSchema = z.object({
  id, set: z.string(), name: z.string(), suit, power: z.number().int().min(2).max(12),
  hits: z.array(z.array(z.number().int().min(2).max(12))).length(3), rulesText: z.string(), ability: effects,
  flavor: z.string().optional(), version: z.number().optional(),
}).strict();
export const MonsterSchema = z.object({
  id, set: z.string(), name: z.string(), class: z.enum(['machine', 'beast', 'program', 'freak']), size: z.enum(['small', 'standard', 'big', 'boss']),
  threat: z.number().int(), bounty: z.number().int(), flavor: z.string(), keywords: z.array(z.string()),
  abilityText: z.string(), ability: effects, looseText: z.string(), loose: effects, version: z.number().optional(),
}).strict();
export const TraitSchema = z.object({ id, set: z.string(), name: z.string(), rulesText: z.string(), effects, version: z.number().optional() }).strict();
export const ResourceSchema = z.object({ id, set: z.string(), name: z.string(), uses: z.number().int().min(1), copies: z.number().int().min(1), when: z.string(), rulesText: z.string(), effects, version: z.number().optional() }).strict();
export const KeywordSchema = z.object({ id: z.string(), name: z.string(), rulesText: z.string(), effects }).strict();

export const MAX_TEXT = 140;

export interface CardReport { id: string; type: string; name: string; texts: string[]; effects: unknown[] }
export interface CheckResult { errors: string[]; cards: CardReport[] }

export function checkSets(sets: CardSet[]): CheckResult {
  const errors: string[] = [];
  const cards: CardReport[] = [];
  const seen = new Set<string>();
  const keywords = new Set<string>();
  const err = (cid: string, msg: string) => errors.push(`${cid}: ${msg}`);

  const shape = (cid: string, schema: z.ZodType, card: unknown) => {
    const r = schema.safeParse(card);
    if (!r.success) for (const i of r.error.issues) err(cid, `${i.path.join('.') || 'card'}: ${i.message}`);
    return r.success;
  };
  const dup = (cid: string) => { if (seen.has(cid)) err(cid, 'duplicate id'); seen.add(cid); };
  const text = (cid: string, label: string, t: string) => { if (t.length > MAX_TEXT) err(cid, `${label} is ${t.length} characters (max ${MAX_TEXT})`); };
  const fx = (cid: string, label: string, list: unknown[]) => list.forEach((e, i) => checkEffect(e).forEach((p) => err(cid, `${label}[${i}] ${p}`)));

  for (const set of sets) {
    for (const k of set.keywords) {
      if (!shape(`keyword ${k.id}`, KeywordSchema, k)) continue;
      if (keywords.has(k.id)) err(`keyword ${k.id}`, 'duplicate keyword');
      keywords.add(k.id);
      text(`keyword ${k.id}`, 'rulesText', k.rulesText);
      fx(`keyword ${k.id}`, 'effects', k.effects);
    }
  }
  for (const set of sets) {
    for (const g of set.gear) { dup(g.id); shape(g.id, GearSchema, g); cards.push({ id: g.id, type: 'gear', name: g.name, texts: [], effects: [] }); }
    for (const h of set.hunters) {
      dup(h.id);
      if (!shape(h.id, HunterSchema, h)) continue;
      text(h.id, 'rulesText', h.rulesText);
      fx(h.id, 'ability', h.ability);
      if (h.rulesText !== 'None' && h.ability.length === 0) err(h.id, 'rules text but no effects');
      cards.push({ id: h.id, type: 'hunter', name: h.name, texts: [h.rulesText], effects: h.ability });
    }
    for (const m of set.monsters) {
      dup(m.id);
      if (!shape(m.id, MonsterSchema, m)) continue;
      const r = SIZE_RANGES[m.size];
      if (m.threat < r.threat[0] || m.threat > r.threat[1]) err(m.id, `threat ${m.threat} is outside ${m.size} range ${r.threat[0]}–${r.threat[1]}`);
      if (m.bounty < r.bounty[0] || m.bounty > r.bounty[1]) err(m.id, `bounty ${m.bounty} is outside ${m.size} range ${r.bounty[0]}–${r.bounty[1]}`);
      if (m.loose.length === 0) err(m.id, 'missing On the loose effect');
      if (!m.looseText) err(m.id, 'missing On the loose text');
      for (const k of m.keywords) if (!keywords.has(k)) err(m.id, `unknown keyword "${k}"`);
      text(m.id, 'abilityText', m.abilityText);
      text(m.id, 'looseText', m.looseText);
      fx(m.id, 'ability', m.ability);
      fx(m.id, 'loose', m.loose);
      cards.push({ id: m.id, type: 'monster', name: m.name, texts: [m.abilityText, m.looseText], effects: [...m.ability, ...m.keywords.map((k) => `keyword:${k}`), ...m.loose] });
    }
    for (const t of set.traits) {
      dup(t.id);
      if (!shape(t.id, TraitSchema, t)) continue;
      text(t.id, 'rulesText', t.rulesText);
      fx(t.id, 'effects', t.effects);
      cards.push({ id: t.id, type: 'trait', name: t.name, texts: [t.rulesText], effects: t.effects });
    }
    for (const c of set.resources) {
      dup(c.id);
      if (!shape(c.id, ResourceSchema, c)) continue;
      text(c.id, 'rulesText', c.rulesText);
      fx(c.id, 'effects', c.effects);
      if (c.effects.length === 0) err(c.id, 'a resource needs an effect');
      cards.push({ id: c.id, type: 'resource', name: c.name, texts: [c.rulesText], effects: c.effects });
    }
  }
  return { errors, cards };
}
