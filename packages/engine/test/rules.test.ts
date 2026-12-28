import { describe, expect, it } from 'vitest';
import { SETS } from '@olj/cards';
import { readdirSync, readFileSync } from 'node:fs';
import { applyActionInPlace, buildCatalog, checkSets, config, createGame, legalActions, playBotGame, playersToAct, scoreHand, viewFor, type GameState } from '../src/index.js';

const cards = buildCatalog(['one']);
const g = (suit: string, n: number) => cards.gear[`one.gear.${suit}-${n}`];
const mon = (id: string) => cards.monsters[`one.monster.${id}`];
const tr = (id: string) => cards.traits[`one.trait.${id}`];
const score = (hand: [string, number][], monster: string, traits: string[] = []) => scoreHand(hand.map(([s, n]) => g(s, n)), mon(monster), traits.map(tr), config).total;

// toast-drone: machine, weak to pulse (+3), ignores blade
describe('scoring', () => {
  it('adds the two cards', () => expect(score([['net', 4], ['hack', 7]], 'toast-drone')).toBe(11));
  it('weakness +3, ignored suit 0', () => {
    expect(score([['pulse', 4], ['net', 2]], 'toast-drone')).toBe(9);
    expect(score([['blade', 9], ['net', 2]], 'toast-drone')).toBe(2);
  });
  it('suit traits', () => {
    expect(score([['blade', 5], ['net', 2]], 'sewer-gator', ['sharp'])).toBe(5 + 2 + 2 + 3); // beast: weak to net
    expect(score([['pulse', 5], ['net', 1]], 'toast-drone', ['charged'])).toBe(5 + 3 + 2 + 1);
    expect(score([['net', 5], ['hack', 1]], 'toast-drone', ['tangled', 'glitched'])).toBe(7 + 3);
  });
  it('ignored suit beats bonuses', () => expect(score([['blade', 8], ['net', 1]], 'toast-drone', ['sharp', 'even-keel'])).toBe(1));
  it('odd and even', () => {
    expect(score([['net', 3], ['hack', 4]], 'toast-drone', ['odd-luck'])).toBe(5 + 4);
    expect(score([['net', 3], ['hack', 4]], 'toast-drone', ['even-keel'])).toBe(3 + 6);
  });
  it('Lucky Low swaps first, then bonuses apply', () => expect(score([['pulse', 2], ['net', 5]], 'toast-drone', ['lucky-low'])).toBe(9 + 3 + 5));
  it('Underdog doubles the lower card after bonuses', () => expect(score([['pulse', 2], ['net', 6]], 'toast-drone', ['underdog'])).toBe(6 + 5 * 2));
  it('Glare halves the higher card, rounded down', () => expect(score([['net', 9], ['hack', 2]], 'toast-drone', ['glare'])).toBe(4 + 2));
  it('equal cards: Underdog and Glare touch only one card each', () => {
    expect(score([['net', 6], ['hack', 6]], 'toast-drone', ['underdog'])).toBe(6 + 12);
    expect(score([['net', 6], ['hack', 6]], 'toast-drone', ['glare'])).toBe(3 + 6);
  });
  it('a card at 0 still counts as the lower card', () => expect(score([['blade', 9], ['net', 4]], 'toast-drone', ['underdog'])).toBe(4));
  it('Twins and Matching use printed numbers and suits, even on a card at 0', () => {
    expect(score([['blade', 7], ['net', 7]], 'toast-drone', ['twins'])).toBe(7 + 8);
    expect(score([['blade', 7], ['blade', 3]], 'toast-drone', ['matching'])).toBe(4);
  });
  it('Thin Skinned makes the weakness +6', () => expect(score([['pulse', 4], ['net', 1]], 'toast-drone', ['thin-skinned'])).toBe(10 + 1));
});

/** A 3-player game with known hands, monster and traits to come. */
const PLAIN = 'test.hunter.plain';
/** Every player keeps the first hunter offered. Returns the events. */
const pickAll = (s: GameState) => s.players.flatMap((p) => applyActionInPlace(s, { type: 'pickHunter', player: p.id, hunter: p.offered[0] }));
function setup(opts: { hands?: Record<string, [string, number][]>; monster?: string; traits?: string[]; cash?: Record<string, number>; hunters?: Record<string, string> } = {}) {
  const { state: s } = createGame({ seed: 7, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] });
  // a hunter with no Power, no ability and no suit, so the older tests score gear alone
  s.cards.hunters[PLAIN] = { id: PLAIN, name: 'Plain', suit: 'none' as never, power: 0, rulesText: 'None', ability: [], flavor: '' };
  for (const p of s.players) {
    const h = opts.hunters?.[p.id] ? `one.hunter.${opts.hunters[p.id]}` : PLAIN;
    p.offered = [h, PLAIN];
    applyActionInPlace(s, { type: 'pickHunter', player: p.id, hunter: h });
  }
  if (opts.hands) for (const [id, h] of Object.entries(opts.hands)) s.players.find((p) => p.id === id)!.hand = h.map(([su, n]) => `one.gear.${su}-${n}`);
  if (opts.monster) s.monster = `one.monster.${opts.monster}`;
  if (opts.traits) s.decks.traits = opts.traits.map((t) => `one.trait.${t}`);
  if (opts.cash) for (const [id, c] of Object.entries(opts.cash)) s.players.find((p) => p.id === id)!.cash = c;
  return s;
}
const act = (s: GameState, a: Parameters<typeof applyActionInPlace>[1]) => applyActionInPlace(s, a);
const bids = (s: GameState, b: Record<string, number>) => Object.entries(b).flatMap(([p, amount]) => act(s, { type: 'bid', player: p, amount }));
const cash = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.cash;
const total = (s: GameState) => s.players.reduce((t, p) => t + p.cash, 0) + s.pot;

const hs = (slug: string) => buildCatalog(['one']).hunters[`one.hunter.${slug}`];
const hscore = (hand: [string, number][], monster: string, hunter: string, traits: string[] = []) =>
  scoreHand(hand.map(([s, n]) => g(s, n)), mon(monster), traits.map(tr), config, hs(hunter)).total;

describe('hunters', () => {
  it('each player is dealt 2 hunters, keeps 1, and the picks show only when all have picked', () => {
    const { state: s } = createGame({ seed: 3, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
    expect(s.phase).toBe('PICK');
    expect(s.players.every((p) => p.offered.length === 2)).toBe(true);
    expect(legalActions(s, 'a')).toHaveLength(2);
    applyActionInPlace(s, { type: 'pickHunter', player: 'a', hunter: s.players[0].offered[1] });
    expect(viewFor(s, 'b').players.find((p) => p.id === 'a')!.hunter).toBeNull();
    expect(() => applyActionInPlace(s, { type: 'pickHunter', player: 'b', hunter: s.players[0].offered[0] })).toThrow();
    applyActionInPlace(s, { type: 'pickHunter', player: 'b', hunter: s.players[1].offered[0] });
    expect(s.phase).toBe('BID');
    expect(viewFor(s, 'b').players.find((p) => p.id === 'a')!.hunter).toBe(s.players[0].offered[1]);
  });
  it('adds Power, and +1 to each card of the hunter\'s suit', () => {
    // Big Rhonda: blade, Power 5. Mall Santa is a freak: weak to blade, ignores pulse.
    expect(hscore([['blade', 4], ['net', 6]], 'mall-santa', 'big-rhonda')).toBe(4 + 3 + 1 + 6 + 5);
  });
  it('scoring abilities', () => {
    expect(hscore([['net', 7], ['hack', 2]], 'mall-santa', 'lucky-seven')).toBe(14 + 2 + 2);
    expect(hscore([['net', 1], ['hack', 2]], 'mall-santa', 'snake-eyes')).toBe(12 + 2 + 2);
    expect(hscore([['pulse', 8], ['hack', 2]], 'mall-santa', 'doc-halfway')).toBe(4 + 2 + 4); // half, and no suit +1
    expect(hscore([['blade', 5], ['hack', 2]], 'mall-santa', 'old-reliable')).toBe(5 + 5 + 1 + 2 + 3);
  });
  it('Bad Credit Benny pays no ante', () => {
    const s = setup({ hunters: { a: 'bad-credit-benny' } });
    expect(cash(s, 'a')).toBe(100);
    expect(cash(s, 'b')).toBe(95);
  });
  it('The Coward gets this round\'s bid back on a fold', () => {
    const s = setup({ hunters: { a: 'the-coward' } });
    bids(s, { a: 5, b: 20, c: 20 });
    act(s, { type: 'fold', player: 'a' });
    expect(cash(s, 'a')).toBe(95);
  });
  it('Dead Man\'s Switch wins a tie outright', () => {
    const s = setup({ monster: 'mall-santa', traits: ['odd-luck', 'even-keel'],
      hands: { a: [['net', 9], ['hack', 4]], b: [['net', 9], ['hack', 4]], c: [['net', 1], ['hack', 2]] } });
    // the real ability on a hunter with no Power or suit, so a and b score the same
    s.cards.hunters['test.switch'] = { ...hs('dead-man-s-switch'), id: 'test.switch', power: 0, suit: 'none' as never };
    s.players[0].hunter = 'test.switch';
    const ev = [0, 1, 2].flatMap(() => bids(s, { a: 0, b: 0, c: 0 }));
    const sd = ev.find((e) => e.type === 'showdown')!;
    expect(sd.winners).toEqual(['a']);
    expect(cash(s, 'a')).toBe(95 + 15 + 20 - 5); // whole pot and bounty, then the next ante
  });
  it('The Union Rep takes $10 more on a catch', () => {
    const s = setup({ monster: 'mall-santa', traits: ['thick-hide', 'limping'],
      hands: { a: [['blade', 10], ['blade', 9]], b: [['net', 1], ['hack', 2]], c: [['net', 3], ['hack', 4]] } });
    s.cards.hunters['test.rep'] = { ...hs('the-union-rep'), id: 'test.rep', power: 0, suit: 'none' as never };
    s.players[0].hunter = 'test.rep';
    const bank = s.bankPaid;
    [0, 1, 2].forEach(() => bids(s, { a: 0, b: 0, c: 0 }));
    expect(cash(s, 'a')).toBe(95 + 15 + 20 + 10 - 5);
    expect(s.bankPaid - bank).toBe(30);
  });
  it('The Accountant sees trait 2 before it flips, and only the Accountant', () => {
    const s = setup({ hunters: { a: 'the-accountant' }, traits: ['sharp', 'jackpot'] });
    expect(viewFor(s, 'a').peek).toBe('one.trait.jackpot');
    expect(viewFor(s, 'b').peek).toBeNull();
    bids(s, { a: 0, b: 0, c: 0 });
    expect(viewFor(s, 'a').peek).toBe('one.trait.jackpot');
    bids(s, { a: 0, b: 0, c: 0 });
    expect(viewFor(s, 'a').peek).toBeNull();
  });
});

describe('a hand', () => {
  it('antes, deals 2 cards each and flips the monster', () => {
    const s = setup();
    expect(s.pot).toBe(15);
    expect(s.players.every((p) => p.hand.length === 2 && p.cash === 95)).toBe(true);
    expect(s.monster).toBeTruthy();
    expect(s.phase).toBe('BID');
    expect(playersToAct(s)).toEqual(['a', 'b', 'c']);
  });
  it('the boss is always the last hunt', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { state } = createGame({ seed, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
      expect(state.decks.monsters.length).toBe(12); // still picking hunters, no monster drawn yet
      expect(state.cards.monsters[state.decks.monsters.at(-1)!].size).toBe('boss');
    }
  });
  it('secret bids stay hidden until everyone has bid', () => {
    const s = setup();
    act(s, { type: 'bid', player: 'a', amount: 20 });
    expect(viewFor(s, 'b').players.find((p) => p.id === 'a')!.bid).toBeNull();
    expect(viewFor(s, 'a').myBid).toBe(20);
    expect(s.pot).toBe(15);
    const ev = bids(s, { b: 5, c: 0 });
    expect(ev.find((e) => e.type === 'bidsRevealed')).toMatchObject({ bids: { a: 20, b: 5, c: 0 }, top: 20 });
    expect(s.phase).toBe('MATCH');
    expect(playersToAct(s).sort()).toEqual(['b', 'c']);
    expect(viewFor(s, 'b').owe).toBe(15);
  });
  it('match pays exactly the difference; fold keeps nothing', () => {
    const s = setup();
    bids(s, { a: 20, b: 5, c: 0 });
    act(s, { type: 'match', player: 'b' });
    act(s, { type: 'fold', player: 'c' });
    expect(cash(s, 'b')).toBe(75);
    expect(cash(s, 'c')).toBe(95);
    expect(s.pot).toBe(15 + 40);
    expect(s.players.find((p) => p.id === 'c')!.folded).toBe(true);
    expect(s.traits.length).toBe(1);
    expect(playersToAct(s)).toEqual(['a', 'b']);
  });
  it('equal bids need no match step', () => {
    const s = setup();
    bids(s, { a: 10, b: 10, c: 10 });
    expect(s.phase).toBe('BID');
    expect(s.traits.length).toBe(1);
  });
  it('the limit is the poorest player still in, and $0 means no bidding', () => {
    const s = setup({ cash: { c: 32 } });
    const amounts = legalActions(s, 'a').map((a) => (a as { amount: number }).amount);
    expect(Math.max(...amounts)).toBe(30);
    expect(() => act(s, { type: 'bid', player: 'a', amount: 35 })).toThrow();
    expect(() => act(s, { type: 'bid', player: 'a', amount: 7 })).toThrow();
  });
  it('a player at $0 after the ante stops all bidding until the showdown', () => {
    const { state: s } = createGame({ seed: 3, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], config: { startingCash: 5 } });
    const events = pickAll(s);
    expect(events.filter((e) => e.type === 'noBidding').length).toBe(3);
    expect(events.some((e) => e.type === 'showdown')).toBe(true);
    expect(s.players.length).toBe(2);
  });
  it('last one in takes the pot and the bounty', () => {
    const s = setup({ monster: 'toast-drone' });
    bids(s, { a: 10, b: 0, c: 0 });
    act(s, { type: 'fold', player: 'b' });
    const ev = act(s, { type: 'fold', player: 'c' });
    expect(ev.find((e) => e.type === 'lastOneIn')).toMatchObject({ player: 'a', pot: 25, bounty: 20 });
    expect(cash(s, 'a')).toBe(85 + 25 + 20 - 5);
  });
  it('the best hand at or above the Threat wins pot and bounty; ties split, odd dollars stay', () => {
    const s = setup({ monster: 'toast-drone', traits: ['limping', 'thick-hide'], hands: { a: [['net', 9], ['hack', 4]], b: [['hack', 9], ['net', 4]], c: [['net', 1], ['hack', 2]] } });
    bids(s, { a: 0, b: 0, c: 0 }); bids(s, { a: 0, b: 0, c: 0 });
    const ev = bids(s, { a: 0, b: 0, c: 0 });
    const sd = ev.find((e) => e.type === 'showdown')!;
    expect(sd).toMatchObject({ caught: true, winners: ['a', 'b'], threat: 12, pot: 15, potShare: 7, bountyShare: 10 });
    expect(cash(s, 'a')).toBe(95 + 17 - 5); // the next hand's ante is already paid
    expect(ev.find((e) => e.type === 'handEnd')).toMatchObject({ pot: 1 });
  });
  it('below the Threat the monster escapes and the pot stays on the table', () => {
    const s = setup({ monster: 'toast-drone', traits: ['thick-hide', 'jackpot'], hands: { a: [['net', 1], ['hack', 2]], b: [['net', 2], ['hack', 3]], c: [['blade', 9], ['blade', 8]] } });
    for (let r = 0; r < 3; r++) bids(s, { a: 0, b: 0, c: 0 });
    expect(s.huntNo).toBe(2);
    expect(s.pot).toBe(15 + 15); // carried pot plus the new antes
  });
  it('Crowd Shy and Jackpot change the Threat and bounty', () => {
    const s = setup({ monster: 'toast-drone', traits: ['crowd-shy', 'jackpot'], hands: { a: [['net', 9], ['hack', 7]], b: [['net', 1], ['hack', 1]], c: [['net', 2], ['hack', 2]] } });
    let ev: ReturnType<typeof bids> = [];
    for (let r = 0; r < 3; r++) ev = bids(s, { a: 0, b: 0, c: 0 });
    expect(ev.find((e) => e.type === 'showdown')).toMatchObject({ threat: 15, bounty: 40, winners: ['a'] });
  });
  it('busted players are out; the game ends with one player left', () => {
    const { state } = createGame({ seed: 11, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], config: { startingCash: 5 } });
    pickAll(state);
    expect(state.phase).toBe('GAME_OVER');
    expect(state.winners.length).toBeGreaterThan(0);
    expect(state.players.some((p) => p.out)).toBe(true);
  });
});

describe('whole games', () => {
  it('10,000 bot games finish, and cash is conserved', () => {
    for (let seed = 1; seed <= 10000; seed++) {
      const players = 2 + (seed % 4);
      let start = 0;
      const s = playBotGame(seed, players, (_e, st) => { if (!start) start = config.startingCash * st.players.length; });
      expect(s.phase).toBe('GAME_OVER');
      expect(total(s)).toBe(start + s.bankPaid - s.bankReturned);
      expect(s.players.every((p) => p.cash >= 0)).toBe(true);
    }
  });
  it('the same seed replays the same game', () => {
    expect(JSON.stringify(playBotGame(42, 4))).toBe(JSON.stringify(playBotGame(42, 4)));
  });
});

describe('cards', () => {
  it('every card passes the checker', () => expect(checkSets(Object.values(SETS))).toEqual([]));
  it('the checker names a bad effect', () => {
    const bad = { ...SETS.one, traits: [{ id: 'x', name: 'X', rulesText: 'x', effects: [{ do: 'explode' }] }] };
    expect(checkSets([bad])).toContain('x: unknown effect "explode"');
  });
  it('the engine never mentions a card by name', () => {
    const src = readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((f) => String(f).endsWith('.ts')).map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n').toLowerCase();
    const names = Object.values(SETS).flatMap((s) => [...s.monsters, ...s.traits, ...s.hunters].map((c) => c.name.toLowerCase()));
    expect(names.filter((n) => new RegExp(`\\b${n.replace(/[^a-z0-9 ]/g, '.')}\\b`).test(src))).toEqual([]);
  });
});
