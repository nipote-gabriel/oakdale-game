import { describe, expect, it } from 'vitest';
import {
  applyAction, applyActionInPlace, checkSets, createGame, currentPurse, effectiveConfig, legalActions, playersToAct, viewFor,
  IllegalAction, type Action, type GameState,
} from '../src/index.js';
import { playBotGame } from '../src/sim.js';
import { makeRng } from '../src/rng.js';
import { SETS } from '@olj/cards';
import {
  act, agree, BLANK, BLANK2, BLANK3, cashTotal, drive, game, gear, hunter, monster, ofType, P, phase, plain,
  resource, shootout, SURE, SURE2, TEST_SET, toDeal, trait, until,
} from './helpers.js';
import { score } from './score-helper.js';

/** Random legal play, with deal steps that sometimes run out of time. */
export function randomGame(players: number, seed: number, maxSteps = 20000): GameState {
  const s = createGame({ players, seed, sets: ['one'] });
  const rnd = makeRng(seed * 977 + 13);
  const total = cashTotal(s);
  for (let i = 0; s.phase !== 'GAME_OVER'; i++) {
    if (i > maxSteps) throw new Error(`seed ${seed}: no end after ${maxSteps} steps (${s.phase})`);
    if ((s.phase === 'DEAL' || s.phase === 'LAST_SECOND_DEAL') && rnd() < 0.15) { applyActionInPlace(s, { type: 'timeout' }); continue; }
    const who = s.players.map((p) => p.id).filter((p) => legalActions(s, p).length);
    if (!who.length) throw new Error(`seed ${seed}: stuck in ${s.phase}`);
    const p = who[Math.floor(rnd() * who.length)];
    const legal = legalActions(s, p);
    const a: Action = rnd() < 0.03 && playersToAct(s).includes(p) ? { type: 'timeout', player: p } : legal[Math.floor(rnd() * legal.length)];
    applyActionInPlace(s, a);
    if (cashTotal(s) !== total) throw new Error(`seed ${seed}: money changed`);
  }
  return s;
}

describe('1. money is conserved', () => {
  it('player cash + pot + bank never changes, and the bank may go negative', () => {
    const s = createGame({ players: 4, seed: 3, sets: ['one'] });
    expect(s.bank).toBeLessThan(0); // the bank paid out starting cash
    const total = cashTotal(s);
    for (let seed = 1; seed <= 150; seed++) {
      const r = playBotGame({ players: 3 + (seed % 3), sets: ['one'] }, seed); // throws if money changes at any step
      // The bank starts at $0 and pays every player's starting cash, so the total is always $0.
      expect(cashTotal(r.state)).toBe(0);
    }
    expect(total).toBe(0);
  });
});

describe('2. a total equal to the Threat is a catch', () => {
  it('catches when the sum is exactly the Threat', () => {
    const s = game({ monsters: [monster('toast-drone')] });
    toDeal(s);
    const m = s.hunt!.monster;
    s.cards.monsters[m].threat = score(s, s.hunt!.inIds).sum;
    const ev = agree(s);
    expect(ofType(ev, 'reveal')[0]).toMatchObject({ caught: true });
    expect(s.cards.monsters[m].threat).toBe(ofType(ev, 'reveal')[0].sum);
    expect(ofType(ev, 'caught')).toHaveLength(1);
  });
  it('and one less is not', () => {
    const s = game({ monsters: [monster('toast-drone')] });
    toDeal(s);
    s.cards.monsters[s.hunt!.monster].threat = score(s, s.hunt!.inIds).sum + 1;
    expect(ofType(agree(s), 'reveal')[0]).toMatchObject({ caught: false });
    expect(s.hunt?.outcome ?? 'gone').not.toBe('catch');
  });
});

/** Start a shootout and make the roll-1 choices. */
function roll1(s: GameState, choices: Record<string, { stay: boolean; target?: string | null; use?: string }>) {
  const ev = [];
  for (const [p, c] of Object.entries(choices)) ev.push(...act(s, { type: 'shootoutChoice', player: p, ...c }));
  return ev;
}

describe('3. two hunters who hit each other both die', () => {
  it('both die, nobody wins', () => {
    const s = game({ crews: { p1: [SURE], p2: [SURE2], p3: [BLANK] } });
    toDeal(s); shootout(s, 'p3');
    const ev = roll1(s, { p3: { stay: false }, p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' } });
    expect(ofType(ev, 'hunterKilled').map((e) => e.player).sort()).toEqual(['p1', 'p2']);
    expect(ofType(ev, 'shootoutEnd')[0]).toMatchObject({ winner: null });
    expect(P(s, 'p1').crew).not.toContain(SURE);
    expect(P(s, 'p2').crew).not.toContain(SURE2);
  });
});

describe('4 and 6. after roll 3 everyone still standing dies; bust players restart', () => {
  it('kills everyone standing even with Armor and a Potion, and they go bust with 1 hunter, nothing and the restart cash', () => {
    const s = game({
      crews: { p1: [BLANK, hunter('old-reliable')], p2: [BLANK2], p3: [BLANK3] },
      resources: { p1: [resource('potion')], p2: [resource('potion')] },
      hands: { p1: [gear('blade', 1), gear('net', 4), gear('net', 5), gear('net', 6), gear('net', 7)], p2: [gear('pulse', 1), gear('hack', 4), gear('hack', 5), gear('hack', 6), gear('hack', 7)], p3: [gear('blade', 4), gear('blade', 5), gear('blade', 6), gear('blade', 7), gear('pulse', 4)] },
    });
    toDeal(s); shootout(s, 'p1');
    // Nobody can hit: three rolls of staying, two last-second deals that run out.
    const ev = drive(s, (x) => !x.hunt?.shootout || x.phase === 'BETWEEN_HUNTS' || x.phase === 'BLAME', (x, p, legal) =>
      legal.find((a) => a.type === 'shootoutChoice' && a.stay) ?? legal.find((a) => a.type === 'pass'));
    expect(ofType(ev, 'monsterWakes')).toHaveLength(1);
    expect(ofType(ev, 'hunterKilled').map((e) => e.player).sort()).toEqual(['p1', 'p2', 'p3']);
    drive(s, phase('BETWEEN_HUNTS'));
    for (const id of ['p1', 'p2', 'p3']) {
      const p = P(s, id);
      expect(p.crew).toHaveLength(1);
      expect(p.resources).toEqual([]);
      expect(p.cash).toBe(s.baseConfig.restartCash);
      expect(p.busts).toBe(1);
    }
  });
  it('a bust player who had The Temp in the hunt draws 2 hunters', () => {
    const s = game({ crews: { p1: [hunter('the-temp')], p2: [BLANK2], p3: [BLANK3] } });
    toDeal(s); shootout(s, 'p1');
    drive(s, phase('BETWEEN_HUNTS'), (x, p, legal) => legal.find((a) => a.type === 'shootoutChoice' && a.stay) ?? legal.find((a) => a.type === 'pass') ?? plain(x, p, legal));
    expect(P(s, 'p1').crew).toHaveLength(2);
    expect(P(s, 'p2').crew).toHaveLength(1);
  });
});

describe('5. leave prices', () => {
  const setup = () => {
    const s = game({ crews: { p1: [BLANK], p2: [BLANK2], p3: [BLANK3] }, cash: { p1: 100, p2: 100, p3: 100 } });
    toDeal(s); shootout(s, 'p2');
    return s;
  };
  const stayUntil = (s: GameState, roll: number) => drive(s, (x) => x.phase === 'SHOOTOUT_CHOICE' && x.hunt!.shootout!.roll === roll, (x, p, legal) =>
    legal.find((a) => a.type === 'shootoutChoice' && a.stay) ?? legal.find((a) => a.type === 'pass'));
  it('roll 1 is free (but owes one thing)', () => {
    const s = setup();
    const before = P(s, 'p1').cash;
    const ev = act(s, { type: 'shootoutChoice', player: 'p1', stay: false });
    roll1(s, { p2: { stay: true, target: 'p3' }, p3: { stay: true, target: 'p2' } });
    expect(ofType([...ev, ...s.hunt!.shootout ? [] : []], 'leave')).toHaveLength(0); // shown when choices are revealed
    expect(s.hunt!.shootout!.left.p1).toEqual({ roll: 1, cashLoss: 0, owesThing: true });
    drive(s, phase('BETWEEN_HUNTS'), (x, p, legal) => legal.find((a) => a.type === 'shootoutChoice' && a.stay) ?? legal.find((a) => a.type === 'pass') ?? plain(x, p, legal));
    expect(P(s, 'p1').cash).toBe(before);
    expect(P(s, 'p1').crew).toEqual([BLANK]);
  });
  it('roll 2 costs half your cash, rounded down to $5', () => {
    const s = setup();
    stayUntil(s, 2);
    const cash = P(s, 'p1').cash;
    act(s, { type: 'shootoutChoice', player: 'p1', stay: false });
    act(s, { type: 'shootoutChoice', player: 'p2', stay: true, target: 'p3' });
    act(s, { type: 'shootoutChoice', player: 'p3', stay: true, target: 'p2' });
    expect(s.hunt!.shootout!.left.p1.cashLoss).toBe(Math.floor(cash / 2 / 5) * 5);
    drive(s, phase('BETWEEN_HUNTS'), (x, p, legal) => legal.find((a) => a.type === 'shootoutChoice' && a.stay) ?? legal.find((a) => a.type === 'pass') ?? plain(x, p, legal));
    expect(P(s, 'p1').cash).toBe(cash - Math.floor(cash / 2 / 5) * 5);
    expect(P(s, 'p1').crew).toEqual([BLANK]);
  });
  it('roll 3 leaves you with $10', () => {
    const s = setup();
    stayUntil(s, 3);
    const cash = P(s, 'p1').cash;
    act(s, { type: 'shootoutChoice', player: 'p1', stay: false });
    act(s, { type: 'shootoutChoice', player: 'p2', stay: true, target: 'p3' });
    const ev = act(s, { type: 'shootoutChoice', player: 'p3', stay: true, target: 'p2' });
    expect(ofType(ev, 'leave')[0]).toMatchObject({ player: 'p1', roll: 3, cashLoss: cash - 10 });
    drive(s, phase('BETWEEN_HUNTS'));
    expect(P(s, 'p1').cash).toBe(10);
    expect(P(s, 'p1').crew).toEqual([BLANK]);
    expect(P(s, 'p1').busts).toBe(0);
  });
});

describe('7. a last-second deal uses only the survivors', () => {
  it('only living players are in it, and only they are scored', () => {
    const s = game({ crews: { p1: [SURE], p2: [BLANK2], p3: [BLANK3] } });
    toDeal(s); shootout(s, 'p1');
    roll1(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' }, p3: { stay: true, target: 'p1' } });
    expect(s.phase).toBe('LAST_SECOND_DEAL');
    expect(s.hunt!.deal!.players).toEqual(['p1', 'p3']);
    const purse = currentPurse(s);
    expect(purse).toBe(s.pot + s.cards.monsters[s.hunt!.monster].bounty + 20); // Pricey is face up; Marked Down is not
    expect(() => act(s, { type: 'proposeSplit', player: 'p1', shares: { p1: purse - 2, p2: 1, p3: 1 } })).toThrow(IllegalAction);
    act(s, { type: 'proposeSplit', player: 'p1', shares: { p1: purse - 10, p3: 10 } });
    const ev = act(s, { type: 'acceptSplit', player: 'p3' });
    expect(ofType(ev, 'reveal')[0].participants).toEqual(['p1', 'p3']);
  });
});

describe('8. where the pot goes', () => {
  it('a deal that falls short rolls the pot over', () => {
    const s = game({});
    toDeal(s);
    s.cards.monsters[s.hunt!.monster].threat = 999;
    const pot = s.pot;
    const ev = agree(s);
    expect(ofType(ev, 'escaped')[0]).toMatchObject({ reason: 'fellShort', potRollsOver: pot });
    drive(s, phase('BETWEEN_HUNTS'));
    expect(s.pot).toBe(pot);
  });
  it('a shootout sends the pot to the bank', () => {
    const s = game({});
    toDeal(s); shootout(s, 'p1');
    const pot = s.pot, bank = s.bank;
    roll1(s, { p1: { stay: false }, p2: { stay: false }, p3: { stay: false } });
    drive(s, phase('BETWEEN_HUNTS'));
    expect(s.pot).toBe(0);
    expect(s.bank).toBe(bank + pot);
  });
});

describe('9. scoring order', () => {
  it('Underdog then a suit match: a 1 of your suit is 5 + 1', () => {
    const r = score.of({ monster: 'toast-drone', traits: ['underdog'], picks: { p1: 'old-reliable' }, played: { p1: [gear('blade', 1)] } });
    // Toast Drone is a Machine, which ignores Blade: ignored cards count as 0 after every bonus.
    expect(r.totals[0].gear[0].value).toBe(0);
    const r2 = score.of({ monster: 'crypto-pigeon', traits: ['underdog'], picks: { p1: 'old-reliable' }, played: { p1: [gear('blade', 1), gear('pulse', 2)] } });
    expect(r2.totals[0].gear.map((g) => g.value)).toEqual([6, 5]);
  });
  it('an ignored card still counts toward a flush', () => {
    const r = score.of({ monster: 'toast-drone', traits: [], picks: { p1: 'old-reliable' }, played: { p1: [gear('blade', 4), gear('blade', 5), gear('blade', 6)] } });
    const t = r.totals[0];
    expect(t.gear.map((g) => g.value)).toEqual([0, 0, 0]);
    expect(t.isFlush).toBe(true);
    expect(t.total).toBe(6 + 8); // flush bonus + Power
  });
  it('Color Blind with Thin Skinned: no weakness to double, and nothing ignored', () => {
    const r = score.of({ monster: 'toast-drone', traits: ['color-blind', 'thin-skinned'], picks: { p1: 'lucky-seven' }, played: { p1: [gear('pulse', 4), gear('blade', 5)] } });
    // Lucky Seven is Pulse: match +1 only, no weakness. Blade is no longer ignored.
    expect(r.totals[0].gear.map((g) => g.value)).toEqual([5, 5]);
    const r2 = score.of({ monster: 'toast-drone', traits: ['thin-skinned'], picks: { p1: 'old-reliable' }, played: { p1: [gear('pulse', 4)] } });
    expect(r2.totals[0].gear[0].value).toBe(4 + 2 * 2);
  });
  it('Suited Up with No Signal: the flush is worth 0', () => {
    const r = score.of({ monster: 'crypto-pigeon', traits: ['suited-up', 'no-signal'], picks: { p1: 'old-reliable' }, played: { p1: [gear('blade', 4), gear('blade', 5), gear('blade', 6)] } });
    expect(r.totals[0].isFlush).toBe(true);
    expect(r.totals[0].flush).toBe(0);
    const r2 = score.of({ monster: 'crypto-pigeon', traits: ['suited-up'], picks: { p1: 'old-reliable' }, played: { p1: [gear('blade', 4), gear('blade', 5), gear('blade', 6)] } });
    expect(r2.totals[0].flush).toBe(12);
  });
  it('replace, then bonuses, then ignored, then highest-to-0 once, then flush and patterns, then Power', () => {
    // Picky turns 7s into 0 before the weakness bonus; Jammed zeroes the highest card once.
    const r = score.of({ monster: 'the-open-mic', traits: ['picky', 'jammed', 'straight-shooter'], picks: { p1: 'old-reliable' }, played: { p1: [gear('blade', 5), gear('blade', 6), gear('blade', 7)] } });
    const t = r.totals[0];
    // Freak: weak to Blade (+2), ignores Pulse. 5→8, 6→9, 7→0→3. Highest (9) → 0 once.
    expect(t.gear.map((g) => g.value)).toEqual([8, 0, 3]);
    expect(t.patterns).toBe(8); // printed 5-6-7
    expect(t.flush).toBe(6);
    expect(t.total).toBe(8 + 0 + 3 + 8 + 6 + 8);
  });
});

describe('10. views hide what they should', () => {
  it('no hidden trait, other hand, deck order or seed leaks into a view', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = createGame({ players: 3 + (seed % 3), seed, sets: ['one'] });
      const rnd = makeRng(seed);
      for (let i = 0; i < 4000 && s.phase !== 'GAME_OVER'; i++) {
        for (const p of s.players) {
          const v = viewFor(s, p.id);
          const json = JSON.stringify(v);
          expect(json).not.toMatch(/"seed"|"rng"/);
          const h = s.hunt;
          if (h) {
            h.traits.forEach((t, k) => {
              if (!t.faceUp && !(h.peeks[p.id] ?? []).includes(k + 1)) expect(json).not.toContain(t.id);
            });
            for (const q of s.players) if (q.id !== p.id) for (const g of h.hands[q.id] ?? []) expect(json).not.toContain(`"${g}"`);
            if (!h.outcome && !h.shootout) for (const q of s.players) if (q.id !== p.id) for (const g of h.played[q.id] ?? []) expect(json).not.toContain(`"${g}"`);
          }
          expect(json).not.toContain(JSON.stringify(s.decks.monsters));
        }
        if ((s.phase === 'DEAL' || s.phase === 'LAST_SECOND_DEAL') && rnd() < 0.2) { applyActionInPlace(s, { type: 'timeout' }); continue; }
        const who = s.players.map((p) => p.id).filter((p) => legalActions(s, p).length);
        const p = who[Math.floor(rnd() * who.length)];
        const legal = legalActions(s, p);
        applyActionInPlace(s, legal[Math.floor(rnd() * legal.length)]);
      }
    }
  });
  it('a peeked trait shows only to the player who peeked', () => {
    const s = game({ crews: { p1: [hunter('the-accountant')], p2: [BLANK2], p3: [BLANK3] } });
    toDeal(s);
    const third = s.hunt!.traits[2];
    expect(third.faceUp).toBe(false);
    expect(viewFor(s, 'p1').hunt!.traits[2].id).toBe(third.id);
    expect(viewFor(s, 'p2').hunt!.traits[2].id).toBeNull();
  });
});

describe('11. loose effects', () => {
  it('stack, start on the next hunt, and last to the end', () => {
    const s = game({ monsters: [monster('mother-goose-9'), monster('toast-drone'), monster('crypto-pigeon'), monster('pop-up-ad')], loose: [monster('unpaid-intern-4000')] });
    expect(effectiveConfig(s).recruitCost).toBe(25);
    toDeal(s);
    s.cards.monsters[s.hunt!.monster].threat = 999;
    act(s, { type: 'timeout' }); // the deal runs out of time
    roll1(s, { p1: { stay: false }, p2: { stay: false }, p3: { stay: false } }); // Mother Goose escapes
    expect(s.phase).toBe('BLAME');
    expect(s.loose.map((l) => l.id)).toContain(monster('mother-goose-9'));
    expect(effectiveConfig(s).handSize).toBe(5); // not yet: the escape hunt is still going
    act(s, { type: 'voteBlame', player: 'p1', target: 'p2' }); act(s, { type: 'voteBlame', player: 'p2', target: 'p3' }); act(s, { type: 'voteBlame', player: 'p3', target: 'p1' });
    expect(s.hunt).toBeNull();
    expect(effectiveConfig(s).handSize).toBe(4); // from the end of that hunt on
    drive(s, (x) => x.huntNo === 2 && x.phase === 'CHOOSE_HUNTER');
    expect(effectiveConfig(s).handSize).toBe(4);
    expect(effectiveConfig(s).recruitCost).toBe(25); // stacked with the Intern
    for (const p of s.players) expect(s.hunt!.hands[p.id]).toHaveLength(4);
    drive(s, (x) => x.huntNo === 4 && x.phase === 'CHOOSE_HUNTER');
    expect(effectiveConfig(s).handSize).toBe(4);
  });
});

describe('12. The Last Mall', () => {
  it('counts as 2 escapes and can trigger Collapse from 4', () => {
    const s = game({ players: 4, crews: { p1: [BLANK], p2: [BLANK2], p3: [BLANK3], p4: [SURE] }, monsters: [monster('the-last-mall')], escapes: 4 });
    toDeal(s);
    s.cards.monsters[s.hunt!.monster].threat = 999;
    const ev = agree(s);
    expect(ofType(ev, 'onTheLoose')[0]).toMatchObject({ counted: 2, escapes: 6 });
    drive(s, phase('GAME_OVER'));
    expect(s.endReason).toBe('collapse');
  });
});

describe('14. a JSON-only card works in a full game', () => {
  it('passes the checker and plays through to the end', () => {
    expect(checkSets([SETS.one, TEST_SET]).errors).toEqual([]);
    const s = createGame({ players: 4, seed: 5, sets: ['one'], extraSets: [TEST_SET], scenario: { monsters: ['test.monster.glitter-bomb'] } });
    const rnd = makeRng(9);
    let caughtEvents: unknown[] = [];
    for (let i = 0; s.phase !== 'GAME_OVER' && i < 20000; i++) {
      if (s.phase === 'DEAL') {
        const d = s.hunt!.deal!;
        if (s.huntNo === 1) { const ev = agree(s); caughtEvents = ev; continue; }
        applyActionInPlace(s, { type: 'timeout' }); continue;
      }
      if (s.phase === 'LAST_SECOND_DEAL') { applyActionInPlace(s, { type: 'timeout' }); continue; }
      const who = s.players.map((p) => p.id).filter((p) => legalActions(s, p).some((a) => a.type !== 'useResource'));
      const p = who[Math.floor(rnd() * who.length)];
      const legal = legalActions(s, p).filter((a) => a.type !== 'bail' || s.huntNo > 1);
      applyActionInPlace(s, legal[Math.floor(rnd() * legal.length)]);
    }
    expect(s.phase).toBe('GAME_OVER');
    const ev = caughtEvents as { type: string; card?: string; player?: string }[];
    expect(ev.find((e) => e.type === 'caught')).toBeTruthy();
    expect(ev.filter((e) => e.type === 'gainedCash' && e.card === 'test.monster.glitter-bomb')).toHaveLength(4);
  });
  it('its loose effect applies once it escapes', () => {
    const s = createGame({ players: 3, seed: 2, sets: ['one'], extraSets: [TEST_SET], scenario: { loose: ['test.monster.glitter-bomb'] } });
    expect(effectiveConfig(s).ante).toBe(7);
  });
});

describe('15. determinism', () => {
  it('the same seed and actions give the same game', () => {
    const a = playBotGame({ players: 4, sets: ['one'] }, 1234);
    const b = playBotGame({ players: 4, sets: ['one'] }, 1234);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
    const c = playBotGame({ players: 4, sets: ['one'] }, 1235);
    expect(JSON.stringify(c.events)).not.toBe(JSON.stringify(a.events));
  });
  it('applyAction does not change the state it is given', () => {
    const s = game({});
    const before = JSON.stringify(s);
    const { state } = applyAction(s, { type: 'pickHunter', player: 'p1', hunter: BLANK });
    expect(JSON.stringify(s)).toBe(before);
    expect(state.hunt!.pending.p1).toBe(BLANK);
  });
});

describe('16. random legal games finish', () => {
  for (const n of [3, 4, 5]) {
    it(`3,334 random ${n}-player games end without an error or a stuck phase`, () => {
      const count = n === 3 ? 3334 : n === 4 ? 3333 : 3333;
      const ends: Record<string, number> = {};
      for (let i = 0; i < count; i++) {
        const s = randomGame(n, n * 100000 + i);
        ends[s.endReason!] = (ends[s.endReason!] ?? 0) + 1;
      }
      expect(Object.values(ends).reduce((a, b) => a + b, 0)).toBe(count);
    });
  }
});

describe('other rules', () => {
  it('illegal actions are refused', () => {
    const s = game({});
    expect(() => act(s, { type: 'check', player: 'p1' })).toThrow(IllegalAction);
    expect(() => act(s, { type: 'pickHunter', player: 'p1', hunter: SURE })).toThrow(IllegalAction);
  });
  it('the winner of a shootout takes one thing from each loser', () => {
    const s = game({ crews: { p1: [SURE], p2: [BLANK2, hunter('old-reliable')], p3: [BLANK3] }, resources: { p3: [resource('potion')] } });
    toDeal(s); shootout(s, 'p1');
    roll1(s, { p3: { stay: false }, p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' } });
    expect(s.phase).toBe('TAKE_THINGS');
    expect(s.hunt!.shootout!.takeFrom).toEqual(['p2', 'p3']);
    act(s, { type: 'takeThing', player: 'p1', from: 'p2', kind: 'hunter', id: hunter('old-reliable') });
    act(s, { type: 'takeThing', player: 'p1', from: 'p3', kind: 'resource', id: P(s, 'p3').resources[0]?.uid });
    expect(P(s, 'p1').crew).toContain(hunter('old-reliable'));
    expect(P(s, 'p1').resources.map((r) => r.card)).toEqual([resource('potion')]);
  });
  it('calling off a deal earns the blame', () => {
    const s = game({});
    toDeal(s); shootout(s, 'p2');
    roll1(s, { p1: { stay: false }, p2: { stay: false }, p3: { stay: false } });
    expect(P(s, 'p2').blame).toBe(1);
  });
  it('when time runs out, the deal players vote; ties go to most cash at the shootout start', () => {
    const s = game({ cash: { p1: 50, p2: 80, p3: 60 } });
    toDeal(s);
    act(s, { type: 'timeout' });
    roll1(s, { p1: { stay: false }, p2: { stay: false }, p3: { stay: false } });
    expect(s.phase).toBe('BLAME');
    act(s, { type: 'voteBlame', player: 'p1', target: 'p2' });
    act(s, { type: 'voteBlame', player: 'p2', target: 'p3' });
    act(s, { type: 'voteBlame', player: 'p3', target: 'p1' });
    expect(P(s, 'p2').blame).toBe(1);
  });
  it('Collapse ranks by cash minus blame', () => {
    const s = game({ monsters: [monster('toast-drone')], escapes: 5, cash: { p1: 100, p2: 90, p3: 40 } });
    s.players[0].blame = 2;
    toDeal(s);
    s.cards.monsters[s.hunt!.monster].threat = 999;
    agree(s);
    drive(s, phase('GAME_OVER'));
    expect(s.endReason).toBe('collapse');
    expect(s.winners).toEqual(['p2']);
  });
  it('Retire: reaching the target at the end of a hunt wins', () => {
    const s = game({ cash: { p1: 195, p2: 50, p3: 50 } });
    toDeal(s);
    s.cards.monsters[s.hunt!.monster].threat = 0;
    const d = s.hunt!.deal!;
    const purse = currentPurse(s);
    act(s, { type: 'proposeSplit', player: 'p1', shares: { p1: purse - 2, p2: 1, p3: 1 } });
    act(s, { type: 'acceptSplit', player: 'p2' }); act(s, { type: 'acceptSplit', player: 'p3' });
    void d;
    drive(s, phase('GAME_OVER'));
    expect(s.endReason).toBe('retire');
    expect(s.winners).toEqual(['p1']);
  });
  it('the last player in plays alone, without a deal', () => {
    const s = game({});
    drive(s, phase('BET'));
    const order = () => s.hunt!.toAct!;
    act(s, { type: 'bail', player: order() });
    act(s, { type: 'bail', player: order() });
    expect(s.phase).toBe('SOLO_PLAY');
    const solo = s.hunt!.inIds[0];
    const ev = [];
    for (let i = 0; i < 3; i++) ev.push(...act(s, { type: 'playGear', player: solo, gear: s.hunt!.hands[solo][0] }));
    expect(ofType(ev, 'dealStart')).toHaveLength(0);
    expect(['soloCatch', 'soloEscape']).toContain(ofType(ev, 'huntEnd')[0].outcome);
    expect(ofType(ev, 'reveal')[0].participants).toEqual([solo]);
  });
});

void SURE2; void until; void trait;
