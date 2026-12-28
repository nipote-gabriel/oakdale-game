import { describe, expect, it } from 'vitest';
import { apply, compare, createGame, handValue, toAct, view, type Card, type State } from '../src/engine';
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

describe('a round', () => {
  it('deals 10 numbered and 8 blank cards each, and flips one middle card', () => {
    const s = game();
    expect(s.players.every((p) => p.hand.length === 18 && p.hand.filter((x) => x.rank === null).length === 8)).toBe(true);
    expect(s.middle).toHaveLength(1);
    expect(s.deck).toHaveLength(39);
    expect(toAct(s)).toEqual(['a', 'b']);
  });
  it('cards are face down: others see only how many, and only once the step ends', () => {
    const s = game();
    apply(s, { type: 'play', player: 'a', cards: hand(s, 'a').hand.slice(0, 2).map((x) => x.id) });
    expect(view(s, 'b').players.find((p) => p.id === 'a')!.laid).toBe(0);
    apply(s, { type: 'play', player: 'b', cards: [] });
    expect(view(s, 'b').players.find((p) => p.id === 'a')!.laid).toBe(2);
    expect(s.middle).toHaveLength(2);
  });
  it('at most 3 cards a step', () => {
    const s = game();
    expect(() => apply(s, { type: 'play', player: 'a', cards: hand(s, 'a').hand.slice(0, 4).map((x) => x.id) })).toThrow();
  });
  it('a lone player takes the middle; with nobody in, it carries over', () => {
    const s = game();
    apply(s, { type: 'play', player: 'a', cards: [] }); apply(s, { type: 'play', player: 'b', cards: [] });
    apply(s, { type: 'play', player: 'a', cards: [] }); apply(s, { type: 'play', player: 'b', cards: [] });
    expect(s.middle).toHaveLength(3); // carried 2, plus round 2's first card
    const one = hand(s, 'a').hand[0].id;
    apply(s, { type: 'play', player: 'a', cards: [one] }); apply(s, { type: 'play', player: 'b', cards: [] });
    apply(s, { type: 'play', player: 'a', cards: [] }); apply(s, { type: 'play', player: 'b', cards: [] });
    expect(hand(s, 'a').won).toHaveLength(4);
  });
  it('a deal splits the middle without showing the cards', () => {
    const s = game();
    const [a, b] = [hand(s, 'a'), hand(s, 'b')];
    apply(s, { type: 'play', player: 'a', cards: [a.hand[0].id] }); apply(s, { type: 'play', player: 'b', cards: [b.hand[0].id] });
    apply(s, { type: 'play', player: 'a', cards: [] }); apply(s, { type: 'play', player: 'b', cards: [] });
    expect(s.phase).toBe('PROPOSE');
    const [m1, m2] = s.middle;
    const first = toAct(s)[0], other = first === 'a' ? 'b' : 'a';
    apply(s, { type: 'propose', player: first, give: { [m1.id]: first, [m2.id]: other } });
    const ev = apply(s, { type: 'answer', player: other, accept: true });
    expect(ev.some((e) => e.type === 'reveal')).toBe(false);
    expect(hand(s, first).won).toEqual([m1]);
    expect(hand(s, other).won).toEqual([m2]);
  });
  it('no deal: the best hand takes the middle; a tie carries it over', () => {
    const s = game();
    const [a, b] = [hand(s, 'a'), hand(s, 'b')];
    a.hand.unshift({ id: 'a7', rank: 7, color: 'red' }, { id: 'a7b', rank: 7, color: 'blue' });
    b.hand.unshift({ id: 'b11', rank: 11, color: 'red' });
    apply(s, { type: 'play', player: 'a', cards: ['a7', 'a7b'] }); apply(s, { type: 'play', player: 'b', cards: ['b11'] });
    apply(s, { type: 'play', player: 'a', cards: [] }); apply(s, { type: 'play', player: 'b', cards: [] });
    apply(s, { type: 'pass', player: toAct(s)[0] });
    const ev = apply(s, { type: 'pass', player: toAct(s)[0] });
    expect(ev.find((e) => e.type === 'reveal')).toMatchObject({ winners: ['a'] });
    expect(hand(s, 'a').won).toHaveLength(2);
  });
});

describe('whole games', () => {
  it('300 bot games finish, and every middle card ends up won or left unclaimed', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = botGame(seed, 2 + (seed % 4));
      expect(s.phase).toBe('OVER');
      const won = s.players.reduce((t, p) => t + p.won.length, 0);
      expect(won + s.middle.length + s.deck.length).toBe(40);
      expect(s.winners.length).toBeGreaterThan(0);
    }
  });
  it('the same seed plays the same game', () => {
    expect(JSON.stringify(botGame(9, 3))).toBe(JSON.stringify(botGame(9, 3)));
  });
});
