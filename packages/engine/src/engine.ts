import { SETS } from '@olj/cards';
import { config as defaults, huntsIn } from './config.js';
import { next } from './rng.js';
import { bountyOf, scoreHand, threatOf } from './scoring.js';
import { IllegalAction, type Action, type Catalog, type CreateOptions, type GameEvent, type GameState, type PlayerState } from './types.js';

export function buildCatalog(sets: string[]): Catalog {
  const c: Catalog = { gear: {}, monsters: {}, traits: {}, hunters: {} };
  for (const id of sets) {
    const s = SETS[id];
    if (!s) throw new Error(`unknown set "${id}"`);
    for (const g of s.gear) c.gear[g.id] = g;
    for (const m of s.monsters) c.monsters[m.id] = m;
    for (const t of s.traits) c.traits[t.id] = t;
    for (const h of s.hunters) c.hunters[h.id] = h;
  }
  return c;
}

function rand(s: GameState) { const [r, n] = next(s.rng); s.rng = n; return r; }
function shuffle<T>(s: GameState, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function createGame(opts: CreateOptions): { state: GameState; events: GameEvent[] } {
  if (opts.players.length < 2 || opts.players.length > 5) throw new Error('2 to 5 players');
  const config = { ...defaults, ...opts.config, monsterMix: { ...defaults.monsterMix, ...opts.config?.monsterMix } };
  const cards = buildCatalog(opts.sets ?? ['one']);
  const s: GameState = {
    v: 3, seed: opts.seed, rng: opts.seed | 0, config, cards,
    players: opts.players.map((p) => ({ id: p.id, name: p.name, cash: config.startingCash, hunter: null, offered: [] as string[], out: false, folded: false, hand: [], put: 0, bid: null, choice: null, pending: false })),
    decks: { gear: [], traits: [], monsters: [] },
    phase: 'BID', huntNo: 0, hunts: huntsIn(config), monster: null, traits: [], round: 0, pot: 0, topBid: 0, bankPaid: 0, bankReturned: 0, winners: [],
  };
  // the monster deck: the mix shuffled together, a boss at the bottom
  const bySize = (z: string) => shuffle(s, Object.values(cards.monsters).filter((m) => m.size === z).map((m) => m.id));
  const mix = config.monsterMix;
  const pick = (z: 'small' | 'standard' | 'big') => { const a = bySize(z); if (a.length < mix[z]) throw new Error(`not enough ${z} monsters`); return a.slice(0, mix[z]); };
  const bosses = bySize('boss').slice(0, config.bosses);
  s.decks.monsters = [...shuffle(s, [...pick('small'), ...pick('standard'), ...pick('big')]), ...bosses];
  s.hunts = s.decks.monsters.length;
  const events: GameEvent[] = [{ type: 'gameStart', players: s.players.map((p) => p.id), hunts: s.hunts }];
  const hunters = shuffle(s, Object.keys(cards.hunters));
  if (hunters.length < config.huntersDealt * s.players.length) throw new Error('not enough hunters');
  s.phase = 'PICK';
  for (const p of s.players) { p.offered = hunters.splice(0, config.huntersDealt); p.pending = true; }
  events.push({ type: 'huntersDealt' });
  return { state: s, events };
}

const active = (s: GameState) => s.players.filter((p) => !p.out && !p.folded);
const inGame = (s: GameState) => s.players.filter((p) => !p.out);
export const hunterOf = (s: GameState, p: PlayerState) => (p.hunter ? s.cards.hunters[p.hunter] : undefined);
const has = (s: GameState, p: PlayerState, effect: string) => hunterOf(s, p)?.ability.find((e) => e.do === effect);

export const bidLimit = (s: GameState) => {
  const min = Math.min(...active(s).map((p) => p.cash));
  return Math.floor(min / s.config.bidStep) * s.config.bidStep;
};

function startHand(s: GameState, ev: GameEvent[]): void {
  for (const p of s.players) if (!p.out && p.cash <= 0) { p.out = true; ev.push({ type: 'busted', player: p.id }); }
  if (inGame(s).length <= 1 || s.decks.monsters.length === 0) return endGame(s, ev);
  s.huntNo++;
  s.traits = []; s.round = 1; s.topBid = 0;
  s.decks.gear = shuffle(s, Object.keys(s.cards.gear));
  s.decks.traits = shuffle(s, Object.keys(s.cards.traits));
  const paid: Record<string, number> = {};
  for (const p of s.players) {
    p.folded = p.out; p.hand = []; p.put = 0; p.bid = null; p.choice = null; p.pending = false;
    if (p.out) continue;
    const a = has(s, p, 'noAnte') ? 0 : Math.min(s.config.ante, p.cash);
    p.cash -= a; p.put += a; s.pot += a; paid[p.id] = a;
  }
  ev.push({ type: 'handStart', hunt: s.huntNo, hunts: s.hunts, ante: paid, pot: s.pot });
  for (let i = 0; i < s.config.handSize; i++) for (const p of s.players) if (!p.out) p.hand.push(s.decks.gear.shift()!);
  s.monster = s.decks.monsters.shift()!;
  ev.push({ type: 'monsterFlipped', monster: s.monster });
  startBid(s, ev);
}

function startBid(s: GameState, ev: GameEvent[]): void {
  const limit = bidLimit(s);
  if (limit <= 0) { ev.push({ type: 'noBidding', round: s.round }); return advance(s, ev); }
  s.phase = 'BID'; s.topBid = 0;
  for (const p of s.players) { p.bid = null; p.choice = null; p.pending = !p.out && !p.folded; }
  ev.push({ type: 'bidStart', round: s.round, limit });
}

function advance(s: GameState, ev: GameEvent[]): void {
  if (s.round <= s.config.traitsPerHand) {
    const t = s.decks.traits.shift()!;
    s.traits.push(t); s.round++;
    ev.push({ type: 'traitFlipped', trait: t, index: s.traits.length });
    return startBid(s, ev);
  }
  showdown(s, ev);
}

function pay(s: GameState, winners: PlayerState[], bounty: number) {
  const n = winners.length;
  const potShare = Math.floor(s.pot / n), bountyShare = Math.floor(bounty / n);
  const extra: Record<string, number> = {};
  for (const w of winners) {
    const x = (has(s, w, 'catchBonus')?.by as number | undefined) ?? 0;
    w.cash += potShare + bountyShare + x; s.bankPaid += x;
    if (x) extra[w.id] = x;
  }
  s.pot -= potShare * n; s.bankPaid += bountyShare * n;
  return { potShare, bountyShare, extra };
}

function showdown(s: GameState, ev: GameEvent[]) {
  const m = s.cards.monsters[s.monster!];
  const traits = s.traits.map((t) => s.cards.traits[t]);
  const ps = active(s);
  const threat = threatOf(m, traits, ps.length), bounty = bountyOf(m, traits);
  const scores = Object.fromEntries(ps.map((p) => [p.id, scoreHand(p.hand.map((g) => s.cards.gear[g]), m, traits, s.config, hunterOf(s, p))]));
  const best = Math.max(...ps.map((p) => scores[p.id].total));
  const caught = best >= threat;
  let winners = caught ? ps.filter((p) => scores[p.id].total === best) : [];
  const tieBreakers = winners.filter((p) => has(s, p, 'winsTies'));
  if (winners.length > 1 && tieBreakers.length) winners = tieBreakers;
  const pot = s.pot;
  const shares = caught ? pay(s, winners, bounty) : { potShare: 0, bountyShare: 0, extra: {} };
  ev.push({ type: 'showdown', monster: m.id, traits: [...s.traits], hunters: Object.fromEntries(ps.map((p) => [p.id, p.hunter])), hands: Object.fromEntries(ps.map((p) => [p.id, p.hand])), scores, threat, bounty, best, caught, winners: winners.map((w) => w.id), pot, ...shares, carried: s.pot });
  endHand(s, ev);
}

function endHand(s: GameState, ev: GameEvent[]): void {
  ev.push({ type: 'handEnd', hunt: s.huntNo, cash: Object.fromEntries(s.players.map((p) => [p.id, p.cash])), pot: s.pot });
  startHand(s, ev);
}

function endGame(s: GameState, ev: GameEvent[]) {
  if (s.pot > 0) { s.bankReturned += s.pot; ev.push({ type: 'potToBank', amount: s.pot }); s.pot = 0; }
  s.phase = 'GAME_OVER';
  for (const p of s.players) p.pending = false;
  const top = Math.max(...s.players.map((p) => p.cash));
  s.winners = s.players.filter((p) => p.cash === top).map((p) => p.id);
  ev.push({ type: 'gameOver', winners: s.winners, cash: Object.fromEntries(s.players.map((p) => [p.id, p.cash])) });
}

export function legalActions(s: GameState, player: string): Action[] {
  const p = s.players.find((x) => x.id === player);
  if (!p || !p.pending) return [];
  if (s.phase === 'PICK') return p.offered.map((h) => ({ type: 'pickHunter', player, hunter: h }));
  if (s.phase === 'BID') {
    const out: Action[] = [];
    for (let a = 0; a <= bidLimit(s); a += s.config.bidStep) out.push({ type: 'bid', player, amount: a });
    return out;
  }
  if (s.phase === 'MATCH') return [{ type: 'match', player }, { type: 'fold', player }];
  return [];
}

export const playersToAct = (s: GameState) => s.players.filter((p) => p.pending).map((p) => p.id);

export function applyAction(state: GameState, a: Action): { state: GameState; events: GameEvent[] } {
  const s = structuredClone(state);
  return { state: s, events: applyActionInPlace(s, a) };
}

export function applyActionInPlace(s: GameState, a: Action): GameEvent[] {
  const p = s.players.find((x) => x.id === a.player);
  if (!p) throw new IllegalAction('no such player');
  if (!p.pending) throw new IllegalAction("it isn't your turn");
  const ev: GameEvent[] = [];
  if (s.phase === 'PICK') {
    if (a.type !== 'pickHunter' || !p.offered.includes(a.hunter)) throw new IllegalAction('pick one of your two hunters');
    p.hunter = a.hunter; p.pending = false;
    ev.push({ type: 'hunterLocked', player: p.id });
    if (playersToAct(s).length === 0) {
      ev.push({ type: 'huntersRevealed', picks: Object.fromEntries(s.players.map((x) => [x.id, x.hunter])) });
      startHand(s, ev);
    }
    return ev;
  }
  if (s.phase === 'BID') {
    if (a.type !== 'bid') throw new IllegalAction('choose a bid');
    if (!Number.isInteger(a.amount) || a.amount < 0 || a.amount > bidLimit(s) || a.amount % s.config.bidStep) throw new IllegalAction(`bid $0 to $${bidLimit(s)} in steps of $${s.config.bidStep}`);
    p.bid = a.amount; p.pending = false;
    ev.push({ type: 'bidLocked', player: p.id });
    if (playersToAct(s).length === 0) revealBids(s, ev);
    return ev;
  }
  if (s.phase === 'MATCH') {
    if (a.type !== 'match' && a.type !== 'fold') throw new IllegalAction('match or fold');
    p.choice = a.type; p.pending = false;
    ev.push({ type: 'choiceLocked', player: p.id });
    if (playersToAct(s).length === 0) revealChoices(s, ev);
    return ev;
  }
  throw new IllegalAction('the game is over');
}

function revealBids(s: GameState, ev: GameEvent[]) {
  const ps = active(s);
  const bids = Object.fromEntries(ps.map((p) => [p.id, p.bid!]));
  for (const p of ps) { p.cash -= p.bid!; p.put += p.bid!; s.pot += p.bid!; }
  s.topBid = Math.max(...ps.map((p) => p.bid!));
  ev.push({ type: 'bidsRevealed', round: s.round, bids, top: s.topBid, pot: s.pot });
  const short = ps.filter((p) => p.bid! < s.topBid);
  if (short.length === 0) return advance(s, ev);
  s.phase = 'MATCH';
  for (const p of short) { p.pending = true; p.choice = null; }
  ev.push({ type: 'matchStart', round: s.round, top: s.topBid, owe: Object.fromEntries(short.map((p) => [p.id, s.topBid - p.bid!])) });
}

function revealChoices(s: GameState, ev: GameEvent[]) {
  const ps = active(s).filter((p) => p.choice);
  const choices: Record<string, string> = {};
  for (const p of ps) {
    choices[p.id] = p.choice!;
    if (p.choice === 'match') { const d = s.topBid - p.bid!; p.cash -= d; p.put += d; s.pot += d; p.bid = s.topBid; }
    else {
      p.folded = true;
      if (has(s, p, 'foldRefund') && p.bid) { p.cash += p.bid; p.put -= p.bid; s.pot -= p.bid; choices[p.id] = 'foldRefund'; }
    }
    p.choice = null;
  }
  ev.push({ type: 'choicesRevealed', round: s.round, choices, pot: s.pot });
  const left = active(s);
  if (left.length === 1) {
    const w = left[0];
    const m = s.cards.monsters[s.monster!];
    const bounty = bountyOf(m, s.traits.map((t) => s.cards.traits[t]));
    const pot = s.pot;
    const { extra } = pay(s, [w], bounty);
    ev.push({ type: 'lastOneIn', player: w.id, monster: m.id, traits: [...s.traits], pot, bounty, extra: extra[w.id] ?? 0 });
    return endHand(s, ev);
  }
  advance(s, ev);
}
