// Under the Table: the rules. Pure and seeded; nothing here touches the screen.

export type Color = 'green' | 'blue' | 'red' | 'yellow';
export const COLORS: Color[] = ['green', 'blue', 'red', 'yellow'];
/** A card. Blanks have no rank and no color: they only bluff. */
export interface Card { id: string; rank: number | null; color: Color | null }

export const CONFIG = {
  lowRank: 2, highRank: 11,  // cards are rated 2 to 11
  numbered: 10,              // numbered cards in each player's hand
  blanks: 8,                 // blank cards in each player's hand
  perStep: 4,                // most cards a player may lay in one step
  steps: 1,                  // times each round that players lay cards
  flips: 2,                  // middle cards flipped before each step
  startScore: 25,            // points each player starts with
  entry: 5,                  // points it costs to lay cards in a round (into the pot)
};

export type Phase = 'PLAY' | 'PROPOSE' | 'RESPOND' | 'STAND' | 'OVER';

export interface Player {
  id: string; name: string;
  hand: Card[];
  played: Card[];          // face down this round
  playedThisStep: boolean; // has chosen in this step
  shown: number;           // how many face-down cards the others have seen laid so far
  backedDown: boolean;     // folded this round: cards lost, out of the showdown
  stand: 'show' | 'fold' | null; // choice before the showdown
  won: Card[];             // cards taken (middle cards and kills)
  score: number;           // starts at 25; entry fees out, cards won and pots in
}
/** A deal offered to some players: `with` are the partners asked; give maps each middle card id to a member. */
export interface Offer { by: string; with: string[]; give: Record<string, string> }
/** Players who made a deal: they play one hand from all their laid cards and split the middle as agreed if it wins. */
export interface Alliance { members: string[]; give: Record<string, string> }

export interface State {
  rng: number;
  players: Player[];
  deck: Card[];            // the middle deck, face down
  middle: Card[];          // face up this round (plus any carried over)
  pot: number;             // entry fees, which go with the middle
  round: number; step: number;
  phase: Phase;
  lead: number;            // seat that proposes first this round
  proposers: string[];     // who may still propose a deal this round
  offer: Offer | null;
  answers: Record<string, boolean>;
  alliances: Alliance[];
  winners: string[];
}

export type Action =
  | { type: 'play'; player: string; cards: string[] }
  | { type: 'propose'; player: string; give: Record<string, string>; with?: string[] }
  | { type: 'pass'; player: string }
  | { type: 'answer'; player: string; accept: boolean }
  | { type: 'stand'; player: string; show: boolean };

export type Ev =
  | { type: 'flip'; card: Card; round: number; step: number }
  | { type: 'laid'; counts: Record<string, number>; step: number; fees: Record<string, number>; pot: number }
  | { type: 'offer'; offer: Offer }
  | { type: 'answers'; answers: Record<string, boolean>; accepted: boolean }
  | { type: 'passed'; player: string }
  | { type: 'deal'; give: Record<string, string> }
  | { type: 'ally'; members: string[]; give: Record<string, string> }
  | { type: 'reveal'; played: Record<string, Card[]>; sides: Record<string, string[]>; hands: Record<string, HandValue>; winners: string[]; cards: Card[] }
  | { type: 'stands'; choices: Record<string, 'show' | 'fold'> }
  | { type: 'battle'; winner: string; members: string[]; attacks: Attack[] }
  | { type: 'take'; player: string; cards: Card[]; spoils?: Card[]; pot: number; why: 'alone' | 'showdown' | 'deal' | 'folds' | 'unopposed' }
  | { type: 'carry'; cards: Card[]; why: 'nobody' | 'tie' | 'folds' }
  | { type: 'over'; points: Record<string, number>; winners: string[] };

export class Illegal extends Error {}
/** One attack by the showdown winner on a card a loser laid: kill it by rolling its number or more on two dice. */
export interface Attack { owner: string; card: Card; dice: [number, number]; killed: boolean }
/** The chance two dice roll n or more. */
export const killChance = (n: number) => { let k = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= n) k++; return k / 36; };

// ---- randomness ----
export function rand(s: { rng: number }): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: { rng: number }, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function fullDeck(prefix: string): Card[] {
  const out: Card[] = [];
  for (const color of COLORS) for (let r = CONFIG.lowRank; r <= CONFIG.highRank; r++) out.push({ id: `${prefix}${color}-${r}`, rank: r, color });
  return out;
}

// ---- hands ----
/** Higher is better, compared item by item. Category: 4 three of a kind, 3 three of a color, 2 three in a row, 1 pair, 0 high card, -1 nothing. */
export type HandValue = { cat: number; size: number; top: number; kick: number[]; name: string };
export const CATEGORY = ['High card', 'Pair', '3 in a row', '3 of a color', '3 of a kind'];
const NUM: Record<number, string> = { 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight' };

export function handValue(cards: Card[]): HandValue {
  const n = cards.filter((c) => c.rank !== null) as { id: string; rank: number; color: Color }[];
  const kick = n.map((c) => c.rank).sort((a, b) => b - a);
  if (!n.length) return { cat: -1, size: 0, top: 0, kick: [], name: 'Nothing' };
  const byRank = new Map<number, number>();
  for (const c of n) byRank.set(c.rank, (byRank.get(c.rank) ?? 0) + 1);
  let set = { size: 1, top: 0 };
  for (const [r, k] of byRank) if (k > set.size || (k === set.size && r > set.top)) set = { size: k, top: r };
  // 3 of a kind (or more)
  if (set.size >= 3) return { cat: 4, size: set.size, top: set.top, kick, name: `${NUM[set.size]} of ${set.top}s` };
  // 3 of a color (or more): the biggest group, then its highest card
  let col = { size: 0, top: 0, color: '' };
  for (const color of COLORS) {
    const g = n.filter((c) => c.color === color);
    const top = Math.max(0, ...g.map((c) => c.rank));
    if (g.length > col.size || (g.length === col.size && top > col.top)) col = { size: g.length, top, color };
  }
  if (col.size >= 3) return { cat: 3, size: col.size, top: col.top, kick, name: `${col.size} ${col.color}` };
  // 3 in a row (or more): the longest run, then its top
  const ranks = [...byRank.keys()].sort((a, b) => a - b);
  let run = { size: 1, top: ranks[0] }, cur = 1;
  for (let i = 1; i < ranks.length; i++) {
    cur = ranks[i] === ranks[i - 1] + 1 ? cur + 1 : 1;
    if (cur >= run.size) run = { size: cur, top: ranks[i] };
  }
  if (run.size >= 3) return { cat: 2, size: run.size, top: run.top, kick, name: `${run.size} in a row to ${run.top}` };
  if (set.size === 2) return { cat: 1, size: 2, top: set.top, kick, name: `Pair of ${set.top}s` };
  return { cat: 0, size: 1, top: kick[0], kick, name: `High ${kick[0]}` };
}
export function compare(a: HandValue, b: HandValue): number {
  const x = [a.cat, a.size, a.top, ...a.kick], y = [b.cat, b.size, b.top, ...b.kick];
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? -1) - (y[i] ?? -1); if (d) return d; }
  return 0;
}
export const points = (cards: Card[]) => cards.reduce((t, c) => t + (c.rank ?? 0), 0);

// ---- the game ----
export function createGame(seed: number, names: { id: string; name: string }[]): { state: State; events: Ev[] } {
  if (names.length < 2 || names.length > 5) throw new Error('2 to 5 players');
  const s: State = { rng: seed | 0, players: [], deck: [], middle: [], pot: 0, round: 0, step: 0, phase: 'PLAY', lead: 0, proposers: [], offer: null, answers: {}, alliances: [], winners: [] };
  s.deck = shuffle(s, fullDeck('m.'));
  s.players = names.map((p, i) => {
    const own = shuffle(s, fullDeck(`p${i}.`)).slice(0, CONFIG.numbered);
    const blanks = Array.from({ length: CONFIG.blanks }, (_, k) => ({ id: `p${i}.blank-${k + 1}`, rank: null, color: null }));
    return { id: p.id, name: p.name, hand: [...own.sort((a, b) => a.rank! - b.rank!), ...blanks], played: [], playedThisStep: false, shown: 0, backedDown: false, stand: null, won: [], score: CONFIG.startScore };
  });
  const events: Ev[] = [];
  startRound(s, events);
  return { state: s, events };
}

const canPlay = (p: Player) => p.hand.length > 0 && p.score >= CONFIG.entry;

function startRound(s: State, ev: Ev[]): void {
  // the game ends when the middle deck runs out, or fewer than 2 players can afford to lay cards
  if (s.deck.length < CONFIG.steps * CONFIG.flips || s.players.filter(canPlay).length < 2) return endGame(s, ev);
  s.round++; s.step = 0; s.offer = null; s.answers = {}; s.alliances = [];
  for (const p of s.players) { p.played = []; p.shown = 0; p.backedDown = false; p.stand = null; }
  nextStep(s, ev);
}
function nextStep(s: State, ev: Ev[]): void {
  if (s.step >= CONFIG.steps) return settle(s, ev);
  s.step++;
  for (let i = 0; i < CONFIG.flips && s.deck.length; i++) {
    const card = s.deck.shift()!;
    s.middle.push(card);
    ev.push({ type: 'flip', card, round: s.round, step: s.step });
  }
  s.phase = 'PLAY';
  for (const p of s.players) p.playedThisStep = !canPlay(p); // nothing to lay: skips
  if (s.players.every((p) => p.playedThisStep)) return endStep(s, ev);
}
function endStep(s: State, ev: Ev[]): void {
  const fees: Record<string, number> = {};
  for (const p of s.players) {
    if (p.played.length && !p.shown) { p.score -= CONFIG.entry; s.pot += CONFIG.entry; fees[p.id] = CONFIG.entry; }
    p.shown = p.played.length;
  }
  ev.push({ type: 'laid', counts: Object.fromEntries(s.players.map((p) => [p.id, p.played.length])), step: s.step, fees, pot: s.pot });
  nextStep(s, ev);
}
const contenders = (s: State) => s.players.filter((p) => p.played.length > 0 && !p.backedDown);
const allianceOf = (s: State, id: string) => s.alliances.find((a) => a.members.includes(id));
/** Players still in and not in any alliance. */
const loners = (s: State) => contenders(s).filter((p) => !allianceOf(s, p.id));

/** After laying: nobody in, one in, or a chance to deal, then fight or back down. */
function settle(s: State, ev: Ev[]): void {
  const c = contenders(s);
  if (c.length === 0) { ev.push({ type: 'carry', cards: [...s.middle], why: 'nobody' }); return endRound(s, ev, false); }
  if (c.length === 1) { take(s, ev, c[0], [...s.middle], 'alone'); return endRound(s, ev, true); }
  const seats = s.players.map((_, i) => s.players[(s.lead + i) % s.players.length]);
  s.proposers = seats.filter((p) => p.played.length > 0).map((p) => p.id);
  advance(s, ev);
}
/** Next proposer: someone not yet in an alliance, with someone else not in one to deal with. */
function advance(s: State, ev: Ev[]): void {
  s.offer = null; s.answers = {};
  const free = loners(s).map((p) => p.id);
  s.proposers = s.proposers.filter((id) => free.includes(id) && free.length > 1);
  if (s.proposers.length) { s.phase = 'PROPOSE'; return; }
  // the deals are done: everyone still in, allied or not, fights or backs down at once
  s.phase = 'STAND';
  for (const p of contenders(s)) p.stand = null;
}
function take(s: State, ev: Ev[], p: Player, cards: Card[], why: 'alone' | 'showdown' | 'deal' | 'folds' | 'unopposed', spoils: Card[] = [], pot = s.pot) {
  p.won.push(...cards, ...spoils);
  p.score += points(cards) + points(spoils) + pot;
  s.pot -= pot;
  s.middle = s.middle.filter((m) => !cards.includes(m));
  ev.push({ type: 'take', player: p.id, cards, pot, why, ...(spoils.length ? { spoils } : {}) });
}
/** An alliance takes the middle as agreed; the pot splits evenly (odd points stay); killed cards go to whoever has least so far. */
function payAlliance(s: State, ev: Ev[], a: Alliance, why: 'deal' | 'showdown' | 'unopposed', spoils: Card[] = []) {
  const share = Math.floor(s.pot / a.members.length);
  const got: Record<string, Card[]> = Object.fromEntries(a.members.map((m) => [m, s.middle.filter((c) => a.give[c.id] === m)]));
  const extra: Record<string, Card[]> = Object.fromEntries(a.members.map((m) => [m, []]));
  for (const k of [...spoils].sort((x, y) => y.rank! - x.rank!)) {
    const m = [...a.members].sort((x, y) => points([...got[x], ...extra[x]]) - points([...got[y], ...extra[y]]))[0];
    extra[m].push(k);
  }
  for (const m of a.members) take(s, ev, s.players.find((p) => p.id === m)!, got[m], why, extra[m], share);
}
function resolveStand(s: State, ev: Ev[]): void {
  const all = contenders(s);
  ev.push({ type: 'stands', choices: Object.fromEntries(all.map((p) => [p.id, p.stand!])) });
  for (const p of all) if (p.stand === 'fold') p.backedDown = true;
  // anyone who backs out of an alliance leaves it; their promised cards go to the partners who stay
  for (const a of s.alliances) {
    const stay = a.members.filter((m) => !s.players.find((p) => p.id === m)!.backedDown);
    if (stay.length && stay.length < a.members.length) {
      for (const c of s.middle) if (!stay.includes(a.give[c.id])) {
        a.give[c.id] = [...stay].sort((x, y) => points(s.middle.filter((m) => a.give[m.id] === x)) - points(s.middle.filter((m) => a.give[m.id] === y)))[0];
      }
    }
    a.members = stay;
  }
  // an alliance down to one player is just that player
  s.alliances = s.alliances.filter((a) => a.members.length > 1);
  const sides = [
    ...s.alliances.map((a, i) => ({ id: `A${i + 1}`, members: a.members, alliance: a as Alliance | undefined })),
    ...loners(s).map((p) => ({ id: p.id, members: [p.id], alliance: undefined as Alliance | undefined })),
  ];
  if (sides.length === 0) { ev.push({ type: 'carry', cards: [...s.middle], why: 'folds' }); return endRound(s, ev, false); }
  if (sides.length === 1) {
    const w = sides[0];
    if (w.alliance) payAlliance(s, ev, w.alliance, 'unopposed');
    else take(s, ev, s.players.find((p) => p.id === w.id)!, [...s.middle], 'folds');
    return endRound(s, ev, true);
  }
  showdown(s, ev, sides);
}
type Side = { id: string; members: string[]; alliance?: Alliance };
function showdown(s: State, ev: Ev[], sides: Side[]): void {
  const pl = (id: string) => s.players.find((p) => p.id === id)!;
  // a side's hand: all its members' laid cards plus the middle cards, which count for everyone
  const hands = Object.fromEntries(sides.map((x) => [x.id, handValue([...x.members.flatMap((m) => pl(m).played), ...s.middle])]));
  let best = sides[0];
  for (const x of sides) if (compare(hands[x.id], hands[best.id]) > 0) best = x;
  const winners = sides.filter((x) => compare(hands[x.id], hands[best.id]) === 0);
  const cards = [...s.middle];
  const inIds = sides.flatMap((x) => x.members);
  ev.push({ type: 'reveal', played: Object.fromEntries(inIds.map((id) => [id, pl(id).played])), sides: Object.fromEntries(sides.map((x) => [x.id, x.members])), hands, winners: winners.map((w) => w.id), cards });
  if (winners.length !== 1) { ev.push({ type: 'carry', cards, why: 'tie' }); return endRound(s, ev, false); }
  const w = winners[0];
  // the winner attacks every numbered card the losers laid, and scores the ones it kills
  const attacks: Attack[] = inIds.filter((id) => !w.members.includes(id)).flatMap((id) => pl(id).played.filter((x) => x.rank !== null).map((card) => {
    const dice: [number, number] = [1 + Math.floor(rand(s) * 6), 1 + Math.floor(rand(s) * 6)];
    return { owner: id, card, dice, killed: dice[0] + dice[1] >= card.rank! };
  }));
  if (attacks.length) ev.push({ type: 'battle', winner: w.id, members: w.members, attacks });
  const spoils = attacks.filter((a) => a.killed).map((a) => a.card);
  if (w.alliance) payAlliance(s, ev, w.alliance, 'showdown', spoils);
  else take(s, ev, pl(w.id), cards, 'showdown', spoils);
  endRound(s, ev, true);
}
function endRound(s: State, ev: Ev[], cleared: boolean): void {
  for (const p of s.players) p.played = [];
  if (!cleared) { /* the middle stays for the next round */ }
  s.lead = (s.lead + 1) % s.players.length;
  startRound(s, ev);
}
function endGame(s: State, ev: Ev[]): void {
  s.phase = 'OVER';
  const pts = Object.fromEntries(s.players.map((p) => [p.id, p.score]));
  const top = Math.max(...Object.values(pts));
  s.winners = s.players.filter((p) => pts[p.id] === top).map((p) => p.id);
  ev.push({ type: 'over', points: pts, winners: s.winners });
}

// ---- turns ----
/** Who has to act now. Laying cards and answering a deal are done by everyone at once. */
export function toAct(s: State): string[] {
  if (s.phase === 'PLAY') return s.players.filter((p) => !p.playedThisStep).map((p) => p.id);
  if (s.phase === 'PROPOSE') return s.proposers.slice(0, 1);
  if (s.phase === 'RESPOND') return s.offer!.with.filter((id) => !(id in s.answers));
  if (s.phase === 'STAND') return contenders(s).filter((p) => !p.stand).map((p) => p.id);
  return [];
}

export function apply(s: State, a: Action): Ev[] {
  if (!toAct(s).includes(a.player)) throw new Illegal("it isn't your turn");
  const p = s.players.find((x) => x.id === a.player)!;
  const ev: Ev[] = [];
  if (s.phase === 'PLAY') {
    if (a.type !== 'play') throw new Illegal('lay cards face down, or none');
    if (a.cards.length > CONFIG.perStep) throw new Illegal(`lay at most ${CONFIG.perStep} cards`);
    if (new Set(a.cards).size !== a.cards.length) throw new Illegal('the same card twice');
    const cards = a.cards.map((id) => p.hand.find((c) => c.id === id));
    if (cards.some((c) => !c)) throw new Illegal("that card isn't in your hand");
    if (a.cards.length && p.score < CONFIG.entry) throw new Illegal(`it costs ${CONFIG.entry} points to lay cards`);
    p.hand = p.hand.filter((c) => !a.cards.includes(c.id));
    p.played.push(...(cards as Card[]));
    p.playedThisStep = true;
    if (s.players.every((x) => x.playedThisStep)) endStep(s, ev);
    return ev;
  }
  if (s.phase === 'PROPOSE') {
    if (a.type === 'pass') {
      s.proposers.shift(); ev.push({ type: 'passed', player: p.id });
      advance(s, ev);
      return ev;
    }
    if (a.type !== 'propose') throw new Illegal('offer a deal or pass');
    const free = loners(s).map((x) => x.id);
    const partners = [...new Set(a.with ?? Object.values(a.give).filter((id) => id !== p.id))];
    const members = [p.id, ...partners];
    if (!partners.length) throw new Illegal('a deal needs at least one partner');
    if (!partners.every((id) => free.includes(id) && id !== p.id)) throw new Illegal('you can only deal with players who are in and not already in a deal');
    const cards = s.middle.map((m) => m.id);
    if (Object.keys(a.give).length !== cards.length || !cards.every((c) => members.includes(a.give[c])))
      throw new Illegal('give every middle card to someone in the deal');
    s.offer = { by: p.id, with: partners, give: { ...a.give } }; s.answers = {};
    s.phase = 'RESPOND';
    ev.push({ type: 'offer', offer: s.offer });
    return ev;
  }
  if (s.phase === 'RESPOND') {
    if (a.type !== 'answer') throw new Illegal('accept or turn down the deal');
    s.answers[p.id] = a.accept;
    if (toAct(s).length) return ev;
    const accepted = Object.values(s.answers).every(Boolean);
    ev.push({ type: 'answers', answers: { ...s.answers }, accepted });
    const o = s.offer!;
    s.proposers.shift();
    if (accepted) {
      const al: Alliance = { members: [o.by, ...o.with], give: o.give };
      // everyone still in is in the deal: split it, nobody shows
      if (!s.alliances.length && al.members.length === contenders(s).length) {
        ev.push({ type: 'deal', give: o.give });
        payAlliance(s, ev, al, 'deal');
        endRound(s, ev, true);
        return ev;
      }
      s.alliances.push(al);
      ev.push({ type: 'ally', members: al.members, give: al.give });
    }
    advance(s, ev);
    return ev;
  }
  if (s.phase === 'STAND') {
    if (a.type !== 'stand') throw new Illegal('show your cards or back down');
    p.stand = a.show ? 'show' : 'fold';
    if (!toAct(s).length) resolveStand(s, ev);
    return ev;
  }
  throw new Illegal('the game is over');
}

/** What one player may know. */
export interface View {
  me: string; phase: Phase; pot: number; round: number; step: number; rounds: number; deckLeft: number;
  middle: Card[];
  hand: Card[]; played: Card[];
  players: { id: string; name: string; handSize: number; laid: number; points: number; won: number; waiting: boolean; backedDown: boolean }[];
  offer: Offer | null; alliances: Alliance[]; myTurn: boolean; winners: string[];
}
export function view(s: State, me: string): View {
  const p = s.players.find((x) => x.id === me)!;
  const waiting = toAct(s);
  return {
    me, phase: s.phase, pot: s.pot, round: s.round, step: s.step, rounds: s.round + Math.floor(s.deck.length / (CONFIG.steps * CONFIG.flips)), deckLeft: s.deck.length,
    middle: [...s.middle], hand: [...p.hand], played: [...p.played],
    players: s.players.map((x) => ({ id: x.id, name: x.name, handSize: x.hand.length, laid: x.shown, points: x.score, won: x.won.length, waiting: waiting.includes(x.id), backedDown: x.backedDown })),
    offer: s.offer, alliances: s.alliances.map((a) => ({ members: [...a.members], give: { ...a.give } })), myTurn: waiting.includes(me), winners: s.winners,
  };
}
