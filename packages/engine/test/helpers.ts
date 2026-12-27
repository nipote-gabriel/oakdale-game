import type { CardSet } from '@olj/cards';
import {
  applyActionInPlace, createGame, legalActions, playersToAct, scoreHunt,
  type Action, type GameEvent, type GameState, type PlayerId, type Scenario, type Config,
} from '../src/index.js';
import testSetJson from './fixtures/test-set.json' with { type: 'json' };

export const TEST_SET = testSetJson as unknown as CardSet;
export const hunter = (slug: string) => (slug.startsWith('test.') ? slug : `one.hunter.${slug}`);
export const monster = (slug: string) => `one.monster.${slug}`;
export const trait = (slug: string) => `one.trait.${slug}`;
export const resource = (slug: string) => `one.resource.${slug}`;
export const gear = (suit: string, n: number) => `one.gear.${suit}-${n}`;
export const SURE = 'test.hunter.sure-shot', SURE2 = 'test.hunter.sure-shot-two';
export const BLANK = 'test.hunter.blank', BLANK2 = 'test.hunter.blank-two', BLANK3 = 'test.hunter.blank-three';
/** Traits that change nothing about a catch. */
export const PLAIN = [trait('exactly-what-it-looks-like'), trait('pricey'), trait('marked-down')];

export interface Setup extends Scenario {
  players?: number;
  seed?: number;
  config?: Partial<Config>;
  /** Gear hands for the first hunt (replacing the dealt ones). */
  hands?: Record<PlayerId, string[]>;
}

/** A game with fixed crews, started at the first hunt (CHOOSE_HUNTER). Dealer is the last seat, so p1 is small blind. */
export function game(o: Setup): GameState {
  const n = o.players ?? (o.crews ? Object.keys(o.crews).length : 3);
  const crews = o.crews ?? Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i + 1}`, [[BLANK, BLANK2, BLANK3, SURE, SURE2][i]]]));
  const s = createGame({
    players: n, seed: o.seed ?? 1, sets: ['one'], extraSets: [TEST_SET], config: o.config,
    scenario: { dealer: n - 1, traits: PLAIN, ...o, crews },
  });
  // By default, hands hold no Armor, Weapons or Scopes, so shootouts only go as a test says.
  const hands = o.hands ?? (n <= 3 ? plainHands(n) : undefined);
  if (hands) for (const [p, h] of Object.entries(hands)) s.hunt!.hands[p] = [...h];
  return s;
}

function plainHands(n: number): Record<PlayerId, string[]> {
  const cards = ['blade', 'pulse', 'net', 'hack'].flatMap((suit) => [4, 5, 6, 7].map((k) => gear(suit, k)));
  return Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i + 1}`, cards.slice(i * 5, i * 5 + 5)]));
}

/** Apply an action and return its events; throws if it is illegal. */
export function act(s: GameState, a: Action): GameEvent[] { return applyActionInPlace(s, a); }

export type Policy = (s: GameState, p: PlayerId, legal: Action[]) => Action | undefined;

/** A plain player: picks their first hunter, checks or calls, plays their first card, keeps deals, stays and shoots the first target, takes the first thing. */
export const plain: Policy = (_s, _p, legal) => {
  const find = (t: string) => legal.find((a) => a.type === t);
  return find('pickHunter') ?? find('check') ?? find('call') ?? find('playGear') ?? find('acceptSplit') ?? find('pass')
    ?? legal.find((a) => a.type === 'shootoutChoice' && a.stay) ?? legal.find((a) => a.type !== 'useResource') ?? legal[0];
};

/** Run the game with `policy` until `stop` is true (or the game ends). */
export function drive(s: GameState, stop: (s: GameState) => boolean, policy: Policy = plain, max = 2000): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < max && !stop(s) && s.phase !== 'GAME_OVER'; i++) {
    if (s.phase === 'DEAL' || s.phase === 'LAST_SECOND_DEAL') {
      const d = s.hunt!.deal!;
      let a: Action | undefined;
      for (const p of d.players) { a = policy(s, p, legalActions(s, p)); if (a && a.type !== 'pass') break; a = undefined; }
      if (!a && !d.proposal && d.proposals < d.limit) a = { type: 'proposeSplit', player: d.players[0], shares: even(s, d.players) };
      events.push(...applyActionInPlace(s, a ?? { type: 'timeout' }));
      continue;
    }
    const who = playersToAct(s);
    if (!who.length) throw new Error(`stuck in ${s.phase}`);
    let done = false;
    for (const p of who) {
      const a = policy(s, p, legalActions(s, p));
      if (a) { events.push(...applyActionInPlace(s, a)); done = true; break; }
    }
    if (!done) throw new Error(`policy gave no action in ${s.phase}`);
  }
  return events;
}

export const phase = (ph: string) => (s: GameState) => s.phase === ph;

export function even(s: GameState, players: PlayerId[]): Record<PlayerId, number> {
  const purse = s.pot + (s.hunt ? scoreHunt(s, players).bounty : 0);
  const base = Math.floor(purse / players.length);
  return Object.fromEntries(players.map((p, i) => [p, base + (i === 0 ? purse - base * players.length : 0)]));
}

/** Drive to the deal step with plain play. */
export function toDeal(s: GameState, policy: Policy = plain) { drive(s, phase('DEAL'), policy); return s; }

/** Agree an even split in the deal step. */
export function agree(s: GameState): GameEvent[] {
  const d = s.hunt!.deal!;
  const ev = act(s, { type: 'proposeSplit', player: d.players[0], shares: even(s, d.players) });
  for (const p of d.players.slice(1)) ev.push(...act(s, { type: 'acceptSplit', player: p }));
  return ev;
}

/** From the deal step, call it off and start a shootout. */
export function shootout(s: GameState, by: PlayerId = s.hunt!.deal!.players[0]) { return act(s, { type: 'callOffDeal', player: by }); }

export const cashTotal = (s: GameState) => s.bank + s.pot + s.players.reduce((t, p) => t + p.cash, 0);
export const P = (s: GameState, id: PlayerId) => s.players.find((p) => p.id === id)!;

/**
 * Re-run `a` from copies of `s` with different random states until `ok` is true.
 * Lets a test pick a dice outcome without changing the engine.
 */
export function until(s: GameState, a: Action, ok: (s: GameState, ev: GameEvent[]) => boolean, tries = 20000): { s: GameState; ev: GameEvent[] } {
  for (let i = 1; i <= tries; i++) {
    const c = structuredClone(s);
    c.rng = Math.imul(i, 2654435761) | 0;
    const ev = applyActionInPlace(c, a);
    if (ok(c, ev)) { Object.assign(s, c); return { s, ev }; }
  }
  throw new Error('no random state produced the wanted outcome');
}

export const types = (ev: GameEvent[]) => ev.map((e) => e.type);
export const ofType = (ev: GameEvent[], t: string) => ev.filter((e) => e.type === t);
