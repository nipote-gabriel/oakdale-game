/**
 * Which effects are active right now, and the config they produce.
 *
 * Sources: the current monster's ability (with keywords), every monster on the
 * loose (in the order they escaped), face-up traits, and the hunters players
 * picked this hunt (or their whole crew, for `scope: "crew"`).
 */
import type { Effect } from '@olj/cards';
import { CONFIG_FLOORS, type Config, type NumericConfigKey } from './config.js';
import type { GameState, PlayerId } from './types.js';

export interface Source {
  e: Effect;
  kind: 'monster' | 'loose' | 'trait' | 'hunter';
  card: string;
  owner?: PlayerId;
}

/** Monsters on the loose whose effects apply now: they start once the hunt they escaped in is over. */
export function activeLoose(s: GameState) {
  return s.loose.filter((l) => !(s.hunt && s.hunt.no === l.hunt));
}

export function sources(s: GameState, trigger: string, opts: { traits?: 'faceUp' | 'none' } = {}): Source[] {
  const out: Source[] = [];
  const h = s.hunt;
  for (const l of activeLoose(s)) for (const e of s.cards.monsters[l.id].loose) if (e.on === trigger) out.push({ e, kind: 'loose', card: l.id });
  if (h) {
    if (h.monster) for (const e of s.cards.monsters[h.monster].effects) if (e.on === trigger) out.push({ e, kind: 'monster', card: h.monster });
    if (opts.traits !== 'none') {
      for (const t of h.traits) if (t.faceUp) for (const e of s.cards.traits[t.id].effects) if (e.on === trigger) out.push({ e, kind: 'trait', card: t.id });
    }
  }
  for (const p of s.players) {
    const picked = h?.picks[p.id];
    for (const hid of p.crew) {
      for (const e of s.cards.hunters[hid].ability) {
        if (e.on !== trigger) continue;
        if (e.scope === 'crew' || hid === picked) out.push({ e, kind: 'hunter', card: hid, owner: p.id });
      }
    }
    // A picked hunter who died this hunt still triggers (e.g. on being killed, or on going bust).
    if (picked && !p.crew.includes(picked)) {
      for (const e of s.cards.hunters[picked].ability) if (e.on === trigger && e.scope !== 'crew') out.push({ e, kind: 'hunter', card: picked, owner: p.id });
    }
  }
  return out;
}

/** Effects of the hunter a player picked this hunt. */
export function hunterEffects(s: GameState, p: PlayerId, trigger: string): Effect[] {
  const hid = s.hunt?.picks[p];
  if (!hid) return [];
  return s.cards.hunters[hid].ability.filter((e) => e.on === trigger);
}

/** Base config + doubling + every loose `changeConfig`, then the current monster's. Never edits the base. */
export function effectiveConfig(s: GameState): Config {
  const c: Config = { ...s.baseConfig, acts: s.baseConfig.acts };
  const n = s.players.length;
  const doublings = Math.min(c.maxBlindDoublings, Math.floor(s.huntsCompleted / n));
  if (doublings > 0) {
    const m = 2 ** doublings;
    c.ante *= m; c.smallBlind *= m; c.bigBlind *= m;
  }
  const apply = (e: Effect) => {
    const key = e.key as NumericConfigKey;
    let v = c[key] as number;
    if (typeof e.set === 'number') v = e.set;
    if (typeof e.by === 'number') v += e.by;
    if (typeof e.mul === 'number') v = Math.floor(v * e.mul);
    const floor = CONFIG_FLOORS[key];
    (c[key] as number) = floor !== undefined ? Math.max(floor, v) : v;
  };
  for (const src of sources(s, 'always', { traits: 'none' })) if (src.e.do === 'changeConfig' && src.kind !== 'hunter') apply(src.e);
  return c;
}

/** Is something forbidden right now? */
export function forbidden(s: GameState, what: string, ctx: { roll?: number; round?: number } = {}): boolean {
  return sources(s, 'always', { traits: 'none' }).some(({ e, kind }) => {
    if (kind === 'hunter' || e.do !== 'forbid' || e.what !== what) return false;
    if (typeof e.roll === 'number' && ctx.roll !== undefined && e.roll !== ctx.roll) return false;
    if (typeof e.afterRound === 'number' && ctx.round !== undefined && ctx.round <= e.afterRound) return false;
    return true;
  });
}

/** Forbids that only protect the player who owns the hunter (e.g. can't be targeted). */
export function protectedFrom(s: GameState, p: PlayerId, what: string, roll: number): boolean {
  return hunterEffects(s, p, 'always').some((e) => e.do === 'forbid' && e.what === what && (e.roll === undefined || e.roll === roll));
}

/** Players in seat order, starting with the one to the left of `from`. */
export function seatsFrom(s: GameState, from: number): PlayerId[] {
  const n = s.players.length;
  return Array.from({ length: n }, (_, i) => s.players[(from + 1 + i) % n].id);
}

/** Order players by closeness to the dealer's left (for tie-breaks). */
export function dealerOrder(s: GameState, ids: PlayerId[]): PlayerId[] {
  const order = seatsFrom(s, s.dealer);
  return [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** Hit numbers for a player's hunter on a given roll, with Weapons and loose effects. */
export function hitNumbers(s: GameState, p: PlayerId, roll: number): number[] {
  const hid = s.hunt?.picks[p];
  if (!hid) return [];
  const set = new Set(s.cards.hunters[hid].hits[roll - 1] ?? []);
  for (const { e, kind, owner } of sources(s, 'always', { traits: 'none' })) {
    if (e.do === 'addHitNumber' && (kind !== 'hunter' || owner === p)) set.add(e.number as number);
  }
  if (s.hunt?.shootout?.weapon.includes(p)) set.add(set.has(7) ? 6 : 7);
  return [...set].sort((a, b) => a - b);
}
