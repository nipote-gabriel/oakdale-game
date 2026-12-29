import { describe, expect, it } from 'vitest';
import { apply, compare, createGame, handValue, killChance, points, toAct, view, type Card, type State } from '../src/engine';
import { botGame } from '../src/sim';

const c = (rank: number | null, color: Card['color'] = 'red'): Card => ({ id: `${color}-${rank}-${Math.random()}`, rank, color: rank === null ? null : color });
const v = (...cs: Card[]) => handValue(cs);
const beats = (a: Card[], b: Card[]) => compare(handValue(a), handValue(b)) > 0;

describe('hands', () => {
  it('sets beat color, color beats a run, a run beats high card', () => {
    expect(beats([c(2, 'red'), c(2, 'blue')], [c(10, 'red'), c(11, 'red')])).toBe(true);
    expect(beats([c(3, 'red'), c(9, 'red')], [c(10, 'blue'), c(11, 'green')])).toBe(true);
    expect(beats([c(4, 'blue'), c(5, 'green')], [c(11, 'yellow')])).toBe(true);
  });
  it('bigger sets beat smaller ones, then the higher rank', () => {
    expect(beats([c(3), c(3, 'blue'), c(3, 'green')], [c(11), c(11, 'blue')])).toBe(true);
    expect(beats([c(9), c(9, 'blue')], [c(8), c(8, 'blue')])).toBe(true);
    expect(v(c(5), c(5, 'blue'), c(5, 'green'), c(5, 'yellow')).name).toBe('Quads of 5s');
  });
  it('more of one color beats fewer, a longer run beats a shorter one', () => {
    expect(beats([c(2), c(4), c(6)], [c(10), c(11)])).toBe(true);
    expect(beats([c(2, 'red'), c(3, 'blue'), c(4, 'green')], [c(10, 'red'), c(11, 'blue')])).toBe(true);
  });
  it('blanks count for nothing, and anything numbered beats all blanks', () => {
    expect(v(c(null), c(null)).cat).toBe(-1);
    expect(beats([c(2)], [c(null), c(null), c(null)])).toBe(true);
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
function rig(s: State) {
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
  it('no deal: the best hand takes the middle, then kills loser cards on two dice at or above their number', () => {
    const s = game(); rig(s);
    lay(s, { a: ['a7', 'a7b'], b: ['b11', 'b4'] });
    noDeal(s);
    expect(s.phase).toBe('STAND');
    const mid = points(s.middle);
    const ev = stand(s, { a: true, b: true });
    expect(ev.find((e) => e.type === 'reveal')).toMatchObject({ winners: ['a'] });
    const battle = ev.find((e) => e.type === 'battle')!;
    expect(battle.attacks.map((a) => a.card.id).sort()).toEqual(['b11', 'b4']);
    for (const a of battle.attacks) expect(a.killed).toBe(a.dice[0] + a.dice[1] >= a.card.rank!);
    const killed = battle.attacks.filter((a) => a.killed).map((a) => a.card);
    expect(points(hand(s, 'a').won)).toBe(mid + points(killed));
    expect(hand(s, 'b').won).toHaveLength(0);
  });
  it('backing down: you lose your cards, but nobody scores them', () => {
    const s = game(); rig(s);
    lay(s, { a: ['a7', 'a7b'], b: ['b11', 'b4'] });
    noDeal(s);
    const mid = points(s.middle);
    const ev = stand(s, { a: true, b: false });
    expect(ev.some((e) => e.type === 'reveal')).toBe(false);
    expect(points(hand(s, 'a').won)).toBe(mid);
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
    const lead = (s: State) => points(hand(s, 'a').won) - points(hand(s, 'b').won);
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
  it('300 bot games finish, and every middle card ends up won or left unclaimed', () => {
    for (let seed = 1; seed <= 300; seed++) {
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
