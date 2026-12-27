/**
 * The effect vocabulary. A card effect is `{ on: <trigger>, do: <action>, ...settings }`.
 *
 * Each action lists the triggers it can be used with and a Zod schema for its
 * settings. The engine has exactly one handler per action (see effects.ts and
 * the call sites named in `where`). Adding a new kind of effect means adding
 * an entry here, a handler, and a test.
 */
import { z } from 'zod';
import { CONFIG_KEYS } from './config.js';

export const TRIGGERS = [
  'always', 'huntStart', 'bettingRoundEnd', 'bail', 'raise', 'dealStart', 'reveal',
  'scoreGear', 'scorePower', 'scoreThreat', 'caught', 'fellShort', 'escaped',
  'shootoutChoice', 'rolled', 'hit', 'scoredHit', 'killed', 'leave', 'blamed', 'bust', 'manual',
] as const;
export type Trigger = (typeof TRIGGERS)[number];

const who = (...w: string[]) => z.enum(w as [string, ...string[]]);
const num = z.number();

interface Def { triggers: Trigger[]; settings: z.ZodObject; where: string }

export const ACTIONS = {
  changeConfig: {
    triggers: ['always'], where: 'effectiveConfig',
    settings: z.object({ key: z.enum(CONFIG_KEYS as [string, ...string[]]), by: num.optional(), set: num.optional(), mul: num.optional() }),
  },
  changeThreat: { triggers: ['scoreThreat'], where: 'scoring.threat', settings: z.object({ by: num.optional(), perRaise: num.optional(), perHunterBeyond: num.optional() }) },
  changeBounty: { triggers: ['always'], where: 'scoring.bounty', settings: z.object({ by: num }) },
  setGearValue: {
    triggers: ['scoreGear'], where: 'scoring.totals',
    settings: z.object({ numbers: z.array(z.number().int()).optional(), which: z.enum(['highest', 'highestInHunt']).optional(), value: num }),
  },
  addGearValue: { triggers: ['scoreGear'], where: 'scoring.totals', settings: z.object({ suit: z.enum(['blade', 'pulse', 'net', 'hack']).optional(), by: num }) },
  setPower: { triggers: ['scorePower'], where: 'scoring.totals', settings: z.object({ ifAtLeast: num.optional(), which: z.literal('highest').optional(), value: num }) },
  changeFlush: { triggers: ['scoreGear'], where: 'scoring.totals', settings: z.object({ by: num.optional(), set: num.optional(), mul: num.optional(), who: who('self').optional() }) },
  changeWeakness: { triggers: ['scoreGear'], where: 'scoring.totals', settings: z.object({ by: num.optional(), mul: num.optional() }) },
  clearClass: { triggers: ['scoreGear'], where: 'scoring.totals', settings: z.object({ weakness: z.boolean().optional(), ignores: z.boolean().optional() }) },
  patternBonus: { triggers: ['scoreGear'], where: 'scoring.totals', settings: z.object({ pattern: z.enum(['sequence', 'pair']), by: num }) },
  payToPot: { triggers: ['bettingRoundEnd', 'bail', 'raise', 'huntStart'], where: 'engine.runTrigger', settings: z.object({ who: who('self', 'active', 'all'), amount: num }) },
  payToBank: { triggers: ['huntStart', 'bettingRoundEnd', 'bail'], where: 'engine.runTrigger', settings: z.object({ who: who('self', 'richest', 'poorest', 'all', 'active'), amount: num }) },
  gainCash: { triggers: ['huntStart', 'caught', 'escaped', 'bust'], where: 'engine.runTrigger', settings: z.object({ who: who('self', 'richest', 'poorest', 'all', 'paid'), amount: num, ifPaid: z.boolean().optional() }) },
  gainResource: { triggers: ['caught', 'huntStart'], where: 'engine.runTrigger', settings: z.object({ who: who('self', 'paid', 'all'), count: num.optional() }) },
  killHunter: { triggers: ['fellShort', 'killed', 'scoredHit'], where: 'engine.runTrigger / shootout', settings: z.object({ who: who('leastContributor', 'hitters', 'allOthers') }) },
  preventKill: { triggers: ['hit'], where: 'shootout.defend', settings: z.object({ ifRollAtLeast: num.optional(), oncePerShootout: z.boolean().optional() }) },
  addHitNumber: { triggers: ['always'], where: 'shootout.hitNumbers', settings: z.object({ number: num }) },
  changeRoll: { triggers: ['rolled'], where: 'shootout.dice', settings: z.object({ by: num }) },
  reroll: { triggers: ['rolled'], where: 'shootout.dice', settings: z.object({}) },
  peekTrait: { triggers: ['dealStart', 'manual'], where: 'engine.peek', settings: z.object({ index: z.number().int().min(1) }) },
  drawTrait: { triggers: ['reveal'], where: 'engine.reveal', settings: z.object({ count: num }) },
  hideInfo: { triggers: ['always'], where: 'view', settings: z.object({ what: z.enum(['threat']) }) },
  limitProposals: { triggers: ['always'], where: 'deal', settings: z.object({ count: num }) },
  forbid: {
    triggers: ['always'], where: 'legal',
    settings: z.object({ what: z.enum(['leave', 'bail', 'target', 'armor']), roll: num.optional(), afterRound: num.optional() }),
  },
  redirectBlame: { triggers: ['blamed'], where: 'blame', settings: z.object({ to: z.enum(['nobody', 'chosen']) }) },
  waive: { triggers: ['always'], where: 'payIn', settings: z.object({ what: z.enum(['ante']) }) },
  freeLeave: { triggers: ['leave'], where: 'shootout.leave', settings: z.object({ upToRoll: num.optional() }) },
  changeLeaveCash: { triggers: ['leave'], where: 'shootout.leave', settings: z.object({ mul: num }) },
  drawHunter: { triggers: ['bust'], where: 'settle', settings: z.object({ count: num }) },
  countEscape: { triggers: ['escaped'], where: 'engine.escape', settings: z.object({ by: num }) },
} satisfies Record<string, Def>;

export type ActionName = keyof typeof ACTIONS;
export const ACTION_NAMES = Object.keys(ACTIONS) as ActionName[];

/** Settings every effect may carry, whatever its action. */
const COMMON = z.object({ on: z.enum(TRIGGERS), do: z.enum(ACTION_NAMES as [string, ...string[]]), scope: z.enum(['crew']).optional() });

/** Validate one effect. Returns a list of problems (empty when valid). */
export function checkEffect(e: unknown): string[] {
  const raw = (e ?? {}) as { on?: unknown; do?: unknown };
  const early: string[] = [];
  if (typeof raw.do === 'string' && !(raw.do in ACTIONS)) early.push(`unknown effect "${raw.do}"`);
  if (typeof raw.on === 'string' && !(TRIGGERS as readonly string[]).includes(raw.on)) early.push(`unknown trigger "${raw.on}"`);
  if (early.length) return early;
  const base = COMMON.loose().safeParse(e);
  if (!base.success) return base.error.issues.map((i) => `${i.path.join('.') || 'effect'}: ${i.message}`);
  const { on, do: act, scope, ...settings } = base.data as { on: Trigger; do: ActionName; scope?: string; [k: string]: unknown };
  const def = ACTIONS[act] as Def;
  const out: string[] = [];
  if (!def.triggers.includes(on)) out.push(`action "${act}" can't use trigger "${on}" (allowed: ${def.triggers.join(', ')})`);
  const s = def.settings.strict().safeParse(settings);
  if (!s.success) out.push(...s.error.issues.map((i) => `${act}.${i.path.join('.') || '(settings)'}: ${i.message}`));
  return out;
}
