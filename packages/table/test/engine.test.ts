import { describe, expect, it } from 'vitest';
import { apply, compare, createGame, handValue, killChance, points, toAct, view, type Card, type State } from '../src/engine';
import { botGame } from '../src/sim';

const c = (rank: number | null, color: Card['color'] = 'red'): Card => ({ id: `${color}-${rank}-${Math.random()}`, rank, color: rank === null ? null : color });
const v = (...cs: Card[]) => handValue(cs);
const beats = (a: Card[], b: Card[]) => compare(handValue(a), handValue(b)) > 0;

describe('hands', () => {
  it('3 of a kind > 3 of a color > 3 in a row > pair > high card', () => {
    const trips = [c(4, 'red'), c(4, 'blue'), c(4, 'green')];
    const run = [c(5, 'red'), c(6, 'blue'), c(7, 'green')];
    const color = [c(2, 'red'), c(9, 'red'), c(11, 'red')];
    const pair = [c(11, 'red'), c(11, 'blue'), c(3, 'green')];
    const high = [c(11, 'red'), c(9, 'blue'), c(2, 'green')];
    const order = [trips, color, run, pair, high];
    for (let i = 0; i < order.length - 1; i++) expect(beats(order[i], order[i + 1])).toBe(true);
    expect(order.map((h) => v(...h).name)).toEqual(['Three of 4s', '3 red', '3 in a row to 7', 'Pair of 11s', 'High 11']);
  });
  it('2 in a row and 2 of a color are only high card now', () => {
    expect(v(c(4, 'red'), c(5, 'red')).cat).toBe(0);
  });
  it('within a kind: more cards, then the higher top, then the other cards', () => {
    expect(beats([c(3), c(3, 'blue'), c(3, 'green'), c(3, 'yellow')], [c(11), c(11, 'blue'), c(11, 'green')])).toBe(true);
    expect(beats([c(2), c(3, 'blue'), c(4, 'green'), c(5)], [c(9), c(10, 'blue'), c(11, 'green')])).toBe(true);
    expect(beats([c(9), c(9, 'blue'), c(5)], [c(9, 'green'), c(9, 'yellow'), c(4)])).toBe(true);
  });
  it('blanks count for nothing', () => {
    expect(v(c(null), c(null)).cat).toBe(-1);
    expect(compare(v(c(7), c(null)), v(c(7, 'blue')))).toBe(0);
  });
});

function game(): State {
  return createGame(5, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]).state;
}
const hand = (s: State, id: string) => s.players.find((p) => p.id === id)!;

const none = (s: State) => { for (const id of toAct(s)) apply(s, { type: 'play', player: id, cards: [] }); };
const lay = (s: State, plays: Record<string, string[]>) => { for (const [id, cards] of Object.entries(plays)) apply(s, { type: 'play', player: id, cards }); };
/** Both lay, nobody deals, then each shows (true) or backs down (false). */
function noDeal(s: State) { while (s.phase === 'PROPOSE') apply(s, { type: 'pass', player: toAct(s)[0] }); }
function stand(s: State, show: Record<string, boolean>) { let ev: ReturnType<typeof apply> = []; for (const [id, sh] of Object.entries(show)) ev = apply(s, { type: 'stand', player: id, show: sh }); return ev; }
/** A known board (green 10, yellow 5) and known cards for a and b. */
function rig(s: State) {
  s.middle = [{ id: 'm.green-10', rank: 10, color: 'green' }, { id: 'm.yellow-5', rank: 5, color: 'yellow' }];
  const [a, b] = [hand(s, 'a'), hand(s, 'b')];
  a.hand.unshift({ id: 'a7', rank: 7, color: 'red' }, { id: 'a7b', rank: 7, color: 'blue' });
  b.hand.unshift({ id: 'b11', rank: 11, color: 'red' }, { id: 'b4', rank: 4, color: 'green' });
}

describe('battle', () => {
  it('two dice kill a 2 always, a 7 about 58% of the time, an 11 1 in 12', () => {
    expect(killChance(2)).toBe(1);
    expect(killChance(7)).toBeCloseTo(21 / 36);
    expect(killChance(11)).toBeCloseTo(3 / 36);
  });
  it('blanks are never attacked, and a tie means no battle', () => {
    const s = game(); rig(s);
    const blank = hand(s, 'b').hand.find((c) => c.rank === null)!;
    lay(s, { a: ['a7', 'a7b'], b: [blank.id] });
    noDeal(s);
    const ev = stand(s, { a: true, b: true });
    expect(ev.some((e) => e.type === 'battle')).toBe(false);
  });
});

/** Three players; board green 10, yellow 5; a and b each lay a 7, c lays `cCards`. */
function three(cCards: Card[]) {
  const s = createGame(5, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]).state;
  s.middle = [{ id: 'm.green-10', rank: 10, color: 'green' }, { id: 'm.yellow-5', rank: 5, color: 'yellow' }];
  hand(s, 'a').hand.unshift({ id: 'a7', rank: 7, color: 'red' });
  hand(s, 'b').hand.unshift({ id: 'b7', rank: 7, color: 'blue' });
  hand(s, 'c').hand.unshift(...cCards);
  lay(s, { a: ['a7'], b: ['b7'], c: cCards.map((x) => x.id) });
  return s;
}
const ally = (s: State) => {
  expect(toAct(s)).toEqual(['a']);
  apply(s, { type: 'propose', player: 'a', with: ['b'], give: { 'm.green-10': 'a', 'm.yellow-5': 'b' } });
  expect(toAct(s)).toEqual(['b']); // c gets no say
  return apply(s, { type: 'answer', player: 'b', accept: true });
};

describe('alliances', () => {
  it('two players can deal without the third; the third then fights or backs down', () => {
    const s = three([{ id: 'c2', rank: 2, color: 'red' }, { id: 'c8', rank: 8, color: 'blue' }]);
    const ev = ally(s);
    expect(ev.some((e) => e.type === 'ally')).toBe(true);
    expect(s.phase).toBe('STAND');
    expect(toAct(s).sort()).toEqual(['a', 'b', 'c']); // alliance members choose too
  });
  it('the alliance plays one hand from all its cards (a 7 and a 7 make a pair) and splits as agreed', () => {
    const s = three([{ id: 'c2', rank: 2, color: 'red' }, { id: 'c8', rank: 8, color: 'blue' }]);
    ally(s);
    const before = { a: hand(s, 'a').score, b: hand(s, 'b').score };
    const ev = stand(s, { a: true, b: true, c: true });
    const r = ev.find((e) => e.type === 'reveal')!;
    expect(r.winners).toEqual(['A1']);
    expect(r.sides.A1).toEqual(['a', 'b']);
    expect(r.hands.A1.name).toBe('Pair of 7s');
    const killed = points(ev.find((e) => e.type === 'battle')!.attacks.filter((x) => x.killed).map((x) => x.card));
    // pot 15: 7 each, 1 stays
    expect(hand(s, 'a').score - before.a + hand(s, 'b').score - before.b).toBe(10 + 5 + 14 + killed);
    expect(hand(s, 'a').score - before.a).toBeGreaterThanOrEqual(17);
  });
  it('if the fighter backs down, the alliance splits the middle unopposed', () => {
    const s = three([{ id: 'c2', rank: 2, color: 'red' }]);
    ally(s);
    const before = { a: hand(s, 'a').score, b: hand(s, 'b').score };
    const ev = stand(s, { a: true, b: true, c: false });
    expect(ev.some((e) => e.type === 'reveal')).toBe(false);
    expect(hand(s, 'a').score - before.a).toBe(10 + 7);
    expect(hand(s, 'b').score - before.b).toBe(5 + 7);
  });
  it('a lone fighter with a better hand beats the alliance and battles both of them', () => {
    const s = three([{ id: 'c11', rank: 11, color: 'red' }, { id: 'c9', rank: 9, color: 'blue' }]); // 9-10-11 in a row
    ally(s);
    const ev = stand(s, { a: true, b: true, c: true });
    expect(ev.find((e) => e.type === 'reveal')!.winners).toEqual(['c']);
    expect(ev.find((e) => e.type === 'battle')!.attacks.map((x) => x.owner).sort()).toEqual(['a', 'b']);
  });
  it('a turned-down offer forms nothing, and you can only offer to players not already in a deal', () => {
    const s = three([{ id: 'c2', rank: 2, color: 'red' }]);
    apply(s, { type: 'propose', player: 'a', with: ['b'], give: { 'm.green-10': 'a', 'm.yellow-5': 'b' } });
    apply(s, { type: 'answer', player: 'b', accept: false });
    expect(s.alliances).toHaveLength(0);
    // b now offers c a deal; then a, alone, has nobody left to deal with
    expect(toAct(s)).toEqual(['b']);
    apply(s, { type: 'propose', player: 'b', with: ['c'], give: { 'm.green-10': 'b', 'm.yellow-5': 'c' } });
    apply(s, { type: 'answer', player: 'c', accept: true });
    expect(s.phase).toBe('STAND');
    expect(toAct(s).sort()).toEqual(['a', 'b', 'c']);
  });
  it('one member can back out: the partner fights alone and takes the deserter\'s promised cards', () => {
    const s = three([{ id: 'c2', rank: 2, color: 'red' }, { id: 'c8', rank: 8, color: 'blue' }]);
    ally(s);
    const ev = stand(s, { a: true, b: false, c: true });
    const r = ev.find((e) => e.type === 'reveal')!;
    expect(Object.keys(r.sides).sort()).toEqual(['a', 'c']); // no alliance left
    // a alone: 7 + board 10, 5 = High 10 with 7; c: 8, 2 + board = High 10 with 8, so c wins
    expect(r.winners).toEqual(['c']);
    expect(ev.find((e) => e.type === 'battle')!.attacks.map((x) => x.owner)).toEqual(['a']);
  });
  it('a member who backs out of a 3-way alliance leaves the other two with all the cards', () => {
    const s = createGame(5, ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }))).state;
    s.middle = [{ id: 'm1', rank: 10, color: 'green' }, { id: 'm2', rank: 5, color: 'yellow' }];
    for (const id of ['a', 'b', 'c', 'd']) hand(s, id).hand.unshift({ id: id + '2', rank: 2, color: 'red' });
    lay(s, { a: ['a2'], b: ['b2'], c: ['c2'], d: ['d2'] });
    apply(s, { type: 'propose', player: toAct(s)[0], with: ['b', 'c'].filter((x) => x !== toAct(s)[0]).concat(toAct(s)[0] === 'a' ? [] : ['a']).slice(0, 2), give: { m1: 'b', m2: 'c' } });
    for (const id of toAct(s)) apply(s, { type: 'answer', player: id, accept: true });
    while (s.phase === 'PROPOSE') apply(s, { type: 'pass', player: toAct(s)[0] });
    const ev = stand(s, { a: true, b: false, c: true, d: false });
    expect(ev.some((e) => e.type === 'reveal')).toBe(false);
    const takes = ev.filter((e) => e.type === 'take');
    expect(takes.map((t) => t.player).sort()).toEqual(['a', 'c']);
    expect(takes.flatMap((t) => t.cards.map((c) => c.id)).sort()).toEqual(['m1', 'm2']);
  });
  it('if every member backs out, the alliance is gone', () => {
    const s = three([{ id: 'c2', rank: 2, color: 'red' }]);
    ally(s);
    const ev = stand(s, { a: false, b: false, c: true });
    expect(ev.find((e) => e.type === 'take')).toMatchObject({ player: 'c', why: 'folds' });
  });
});

describe('entry and the pot', () => {
  it('everyone starts with 25; laying cards costs 5 into the pot; laying none is free', () => {
    const s = game();
    expect(s.players.every((p) => p.score === 25)).toBe(true);
    lay(s, { a: [hand(s, 'a').hand[0].id, hand(s, 'a').hand[1].id], b: [] });
    expect(hand(s, 'b').score).toBe(25);
    // a was alone, so a pays 5 and takes the middle and the pot back
    expect(hand(s, 'a').score).toBe(25 - 5 + 5 + points(hand(s, 'a').won));
  });
  it('you need 5 points to lay cards', () => {
    const s = game();
    hand(s, 'a').score = 4;
    expect(() => apply(s, { type: 'play', player: 'a', cards: [hand(s, 'a').hand[0].id] })).toThrow();
  });
  it('the board counts in everyone\'s hand', () => {
    const s = game(); rig(s);
    hand(s, 'b').hand.unshift({ id: 'b10', rank: 10, color: 'red' }, { id: 'b10b', rank: 10, color: 'blue' });
    lay(s, { a: ['a7', 'a7b'], b: ['b10', 'b10b'] }); // b makes three 10s with the board's green 10
    noDeal(s);
    const ev = stand(s, { a: true, b: true });
    expect(ev.find((e) => e.type === 'reveal')).toMatchObject({ winners: ['b'] });
    expect((ev.find((e) => e.type === 'reveal') as { hands: Record<string, { name: string }> }).hands.b.name).toBe('Three of 10s');
  });
  it('a deal splits the pot evenly; a tie keeps the pot in the middle', () => {
    const s = game(); rig(s);
    lay(s, { a: ['a7'], b: ['b11'] });
    const [m1, m2] = s.middle;
    const first = toAct(s)[0], other = first === 'a' ? 'b' : 'a';
    const before = { a: hand(s, 'a').score, b: hand(s, 'b').score };
    apply(s, { type: 'propose', player: first, give: { [m1.id]: 'a', [m2.id]: 'b' } });
    apply(s, { type: 'answer', player: other, accept: true });
    expect(hand(s, 'a').score - before.a).toBe(m1.rank! + 5);
    expect(hand(s, 'b').score - before.b).toBe(m2.rank! + 5);
  });
  it('a game ends when fewer than 2 players can afford to lay cards', () => {
    const s = game();
    hand(s, 'b').score = 0;
    none(s);
    expect(s.phase).toBe('OVER');
  });
});

describe('a round', () => {
  it('deals 10 numbered and 8 blank cards each, and flips two middle cards at once', () => {
    const s = game();
    expect(s.players.every((p) => p.hand.length === 18 && p.hand.filter((x) => x.rank === null).length === 8)).toBe(true);
    expect(s.middle).toHaveLength(2);
    expect(s.deck).toHaveLength(38);
    expect(toAct(s)).toEqual(['a', 'b']);
  });
  it('cards are face down: others see only how many, and only once everyone has laid', () => {
    const s = game();
    apply(s, { type: 'play', player: 'a', cards: hand(s, 'a').hand.slice(0, 2).map((x) => x.id) });
    expect(view(s, 'b').players.find((p) => p.id === 'a')!.laid).toBe(0);
    apply(s, { type: 'play', player: 'b', cards: [hand(s, 'b').hand[0].id] });
    expect(view(s, 'b').players.find((p) => p.id === 'a')!.laid).toBe(2);
    expect(view(s, 'b').played).toHaveLength(1);
  });
  it('one chance to lay, at most 4 cards', () => {
    const s = game();
    expect(() => apply(s, { type: 'play', player: 'a', cards: hand(s, 'a').hand.slice(0, 5).map((x) => x.id) })).toThrow();
    apply(s, { type: 'play', player: 'a', cards: hand(s, 'a').hand.slice(0, 4).map((x) => x.id) });
    expect(() => apply(s, { type: 'play', player: 'a', cards: [] })).toThrow();
  });
  it('a lone player takes the middle; with nobody in, it carries over', () => {
    const s = game();
    none(s);
    expect(s.middle).toHaveLength(4); // carried 2, plus round 2's two
    lay(s, { a: [hand(s, 'a').hand[0].id], b: [] });
    expect(hand(s, 'a').won).toHaveLength(4);
  });
  it('a deal splits the middle without showing the cards', () => {
    const s = game();
    lay(s, { a: [hand(s, 'a').hand[0].id], b: [hand(s, 'b').hand[0].id] });
    expect(s.phase).toBe('PROPOSE');
    const [m1, m2] = s.middle;
    const first = toAct(s)[0], other = first === 'a' ? 'b' : 'a';
    apply(s, { type: 'propose', player: first, give: { [m1.id]: first, [m2.id]: other } });
    const ev = apply(s, { type: 'answer', player: other, accept: true });
    expect(ev.some((e) => e.type === 'reveal')).toBe(false);
    expect(hand(s, first).won).toEqual([m1]);
    expect(hand(s, other).won).toEqual([m2]);
  });
  it('no deal: the best hand takes the middle and the pot, then kills loser cards on two dice at or above their number', () => {
    const s = game(); rig(s);
    lay(s, { a: ['a7', 'a7b'], b: ['b11', 'b4'] });
    noDeal(s);
    expect(s.phase).toBe('STAND');
    const mid = points(s.middle), before = hand(s, 'a').score;
    expect(s.pot).toBe(10);
    const ev = stand(s, { a: true, b: true });
    expect(ev.find((e) => e.type === 'reveal')).toMatchObject({ winners: ['a'] });
    const battle = ev.find((e) => e.type === 'battle')!;
    expect(battle.attacks.map((a) => a.card.id).sort()).toEqual(['b11', 'b4']);
    for (const a of battle.attacks) expect(a.killed).toBe(a.dice[0] + a.dice[1] >= a.card.rank!);
    const killed = battle.attacks.filter((a) => a.killed).map((a) => a.card);
    expect(hand(s, 'a').score).toBe(before + mid + 10 + points(killed));
    expect(hand(s, 'b').won).toHaveLength(0);
  });
  it('backing down: you lose your cards, but nobody scores them', () => {
    const s = game(); rig(s);
    lay(s, { a: ['a7', 'a7b'], b: ['b11', 'b4'] });
    noDeal(s);
    const mid = points(s.middle), before = hand(s, 'a').score;
    const ev = stand(s, { a: true, b: false });
    expect(ev.some((e) => e.type === 'reveal')).toBe(false);
    expect(hand(s, 'a').score).toBe(before + mid + 10);
    expect(hand(s, 'b').hand.some((c) => c.id === 'b11')).toBe(false);
  });
  it('if everyone backs down, the middle stays', () => {
    const s = game(); rig(s);
    lay(s, { a: ['a7'], b: ['b11'] });
    noDeal(s);
    stand(s, { a: false, b: false });
    expect(s.middle).toHaveLength(4);
  });
  it('the cascade: win a showdown > take a deal > back down > lose a showdown', () => {
    // the same round played four ways, scored as a's lead over b
    const lead = (s: State) => hand(s, 'a').score - hand(s, 'b').score;
    const ways = {
      win: () => { const s = game(); rig(s); lay(s, { a: ['a7', 'a7b'], b: ['b11', 'b4'] }); noDeal(s); stand(s, { a: true, b: true }); return lead(s); },
      deal: () => { const s = game(); rig(s); lay(s, { a: ['a7', 'a7b'], b: ['b11', 'b4'] });
        const [m1, m2] = [...s.middle].sort((x, y) => y.rank! - x.rank!);
        const first = toAct(s)[0], other = first === 'a' ? 'b' : 'a';
        apply(s, { type: 'propose', player: first, give: { [m1.id]: 'a', [m2.id]: 'b' } }); apply(s, { type: 'answer', player: other, accept: true }); return lead(s); },
      backDown: () => { const s = game(); rig(s); lay(s, { a: ['a7', 'a7b'], b: ['b11', 'b4'] }); noDeal(s); stand(s, { a: false, b: true }); return lead(s); },
      // a lays 2s, which two dice always kill
      lose: () => { const s = game(); rig(s); hand(s, 'b').hand.unshift({ id: 'b9', rank: 9, color: 'red' }, { id: 'b9b', rank: 9, color: 'blue' });
        hand(s, 'a').hand.unshift({ id: 'a2', rank: 2, color: 'red' }, { id: 'a2b', rank: 2, color: 'blue' });
        lay(s, { a: ['a2', 'a2b'], b: ['b9', 'b9b'] }); noDeal(s); stand(s, { a: true, b: true }); return lead(s); },
    };
    const r = Object.fromEntries(Object.entries(ways).map(([k, f]) => [k, f()]));
    expect(r.win).toBeGreaterThan(r.deal);
    expect(r.deal).toBeGreaterThan(r.backDown);
    expect(r.backDown).toBeGreaterThan(r.lose);
  });
});

describe('whole games', () => {
  it('120 bot games finish, and every middle card ends up won or left unclaimed', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const s = botGame(seed, 2 + (seed % 4));
      expect(s.phase).toBe('OVER');
      const won = s.players.reduce((t, p) => t + p.won.filter((x) => x.id.startsWith('m.')).length, 0);
      expect(won + s.middle.length + s.deck.length).toBe(40);
      expect(s.winners.length).toBeGreaterThan(0);
    }
  });
  it('the same seed plays the same game', () => {
    expect(JSON.stringify(botGame(9, 3))).toBe(JSON.stringify(botGame(9, 3)));
  });
});
