/**
 * Test 13: every Set One card has a test of its ability, and every monster a
 * test of its On the loose effect. The last test fails if a card is missing one.
 */
import { describe, expect, it } from 'vitest';
import { SETS } from '@olj/cards';
import { bounty, effectiveConfig, hitNumbers, IllegalAction, legalActions, threat, viewFor, type GameState } from '../src/index.js';
import {
  act, agree, BLANK, BLANK2, BLANK3, drive, game, gear, hunter as H, monster as M, ofType, P, phase, plain,
  resource as R, shootout, SURE, toDeal, trait as T, until, type Setup,
} from './helpers.js';
import { score } from './score-helper.js';

const stayPolicy = (x: GameState, p: string, legal: ReturnType<typeof legalActions>) =>
  legal.find((a) => a.type === 'shootoutChoice' && a.stay) ?? legal.find((a) => a.type === 'pass') ?? plain(x, p, legal);

/** Play a hunt to a catch and stop between hunts. */
function toBetween(s: GameState) {
  toDeal(s);
  s.cards.monsters[s.hunt!.monster].threat = 0;
  const ev = agree(s);
  ev.push(...drive(s, phase('BETWEEN_HUNTS')));
  return ev;
}
/** Play a hunt to a deal that falls short. */
function fallShort(s: GameState) {
  toDeal(s);
  s.cards.monsters[s.hunt!.monster].threat = 999;
  return agree(s);
}
/** Make every standing player's choice for this roll. */
function choose(s: GameState, plan: Record<string, { stay: boolean; target?: string | null; use?: string }>) {
  const ev = [];
  for (const [p, c] of Object.entries(plan)) ev.push(...act(s, { type: 'shootoutChoice', player: p, ...c }));
  return ev;
}
const lastChoice = (p: string, c: { stay: boolean; target?: string | null }) => ({ type: 'shootoutChoice' as const, player: p, ...c });
/** All players stay without hitting until the monster wakes. */
function everyoneDies(o: Setup = {}) {
  const s = game(o);
  toDeal(s); shootout(s, 'p1');
  drive(s, phase('BETWEEN_HUNTS'), stayPolicy);
  return s;
}
const cfgLoose = (slug: string, o: Setup = {}) => effectiveConfig(game({ ...o, loose: [M(slug)] }));
const base = effectiveConfig(game({}));

const ability: Record<string, () => void> = {};
const loose: Record<string, () => void> = {};

// ------------------------------------------------------------------ monsters
ability[M('toast-drone')] = () => { expect(game({}).cards.monsters[M('toast-drone')].effects).toEqual([]); };
loose[M('toast-drone')] = () => {
  const s = game({ loose: [M('toast-drone')] });
  toDeal(s); shootout(s, 'p1');
  const ev = choose(s, { p1: { stay: false }, p2: { stay: false }, p3: { stay: false } });
  expect(ofType(ev, 'leave').map((e) => e.cashLoss)).toEqual([10, 10, 10]);
};
ability[M('crypto-pigeon')] = () => { expect(game({}).cards.monsters[M('crypto-pigeon')].effects).toEqual([]); };
loose[M('crypto-pigeon')] = () => {
  const cash = { p1: 50, p2: 120, p3: 50 };
  expect(P(game({ cash, loose: [M('crypto-pigeon')] }), 'p2').cash).toBe(P(game({ cash }), 'p2').cash - 10);
  expect(P(game({ cash, loose: [M('crypto-pigeon')] }), 'p1').cash).toBe(P(game({ cash }), 'p1').cash);
};
ability[M('pop-up-ad')] = () => { expect(game({}).cards.monsters[M('pop-up-ad')].effects).toEqual([]); };
loose[M('pop-up-ad')] = () => {
  const s = game({ loose: [M('pop-up-ad')] });
  toBetween(s);
  const ev = act(s, { type: 'buyResource', player: s.between!.order[s.between!.index], index: 0 });
  expect(ofType(ev, 'bought')[0].cost).toBe(15);
};
ability[M('smart-fridge-prime')] = () => { expect(game({}).cards.monsters[M('smart-fridge-prime')].effects).toEqual([]); };
loose[M('smart-fridge-prime')] = () => {
  const s = game({ loose: [M('smart-fridge-prime')], resources: { p1: [R('potion'), R('scapegoat')] } });
  toBetween(s);
  expect(P(s, 'p1').resources).toHaveLength(1);
};
ability[M('haunted-tote-bag')] = () => { expect(game({}).cards.monsters[M('haunted-tote-bag')].effects).toEqual([]); };
loose[M('haunted-tote-bag')] = () => {
  const s = everyoneDies({ loose: [M('haunted-tote-bag')] });
  for (const p of s.players) expect(p.cash).toBe(s.baseConfig.restartCash + 15);
};
ability[M('the-reply-guy')] = () => { expect(game({}).cards.monsters[M('the-reply-guy')].effects).toEqual([]); };
loose[M('the-reply-guy')] = () => {
  const raises = (o: Setup) => {
    const s = game({ ...o, cash: { p1: 190, p2: 190, p3: 190 } });
    drive(s, phase('BET'));
    let n = 0;
    while (legalActions(s, s.hunt!.toAct!).some((a) => a.type === 'raise')) { act(s, { type: 'raise', player: s.hunt!.toAct!, amount: 10 }); n++; }
    return n;
  };
  expect(raises({})).toBe(3);
  expect(raises({ loose: [M('the-reply-guy')] })).toBe(5);
};
const hoard = (slug: string) => () => {
  const s = game({ monsters: [M(slug)] });
  toDeal(s);
  s.cards.monsters[s.hunt!.monster].threat = 0;
  const ev = agree(s);
  expect(ofType(ev, 'gainedResource').filter((e) => e.card === M(slug)).map((e) => e.player).sort()).toEqual(['p1', 'p2', 'p3']);
};
const bite = (slug: string) => () => {
  const s = game({ monsters: [M(slug)] });
  toDeal(s);
  s.cards.monsters[s.hunt!.monster].threat = 999;
  const ev = agree(s);
  const totals = ofType(ev, 'reveal')[0].totals as { player: string; total: number }[];
  const min = Math.min(...totals.map((t) => t.total));
  expect(ofType(ev, 'hunterKilled').map((e) => e.player).sort()).toEqual(totals.filter((t) => t.total === min).map((t) => t.player).sort());
  expect(ofType(ev, 'hunterKilled')[0].how).toBe('bite');
};
ability[M('unpaid-intern-4000')] = hoard('unpaid-intern-4000');
loose[M('unpaid-intern-4000')] = () => {
  const s = game({ loose: [M('unpaid-intern-4000')] });
  toBetween(s);
  const ev = act(s, { type: 'recruit', player: s.between!.order[s.between!.index] });
  expect(ofType(ev, 'recruited')[0].cost).toBe(25);
};
ability[M('grief-bot')] = () => {
  const s = game({ monsters: [M('grief-bot')] });
  drive(s, phase('BET'));
  const p = s.hunt!.toAct!, pot = s.pot;
  const ev = act(s, { type: 'bail', player: p });
  expect(ofType(ev, 'paidToPot')[0]).toMatchObject({ player: p, amount: 5 });
  expect(s.pot).toBe(pot + 5);
};
loose[M('grief-bot')] = () => {
  const s = game({ loose: [M('grief-bot')] });
  toDeal(s); shootout(s, 'p1');
  expect(legalActions(s, 'p1').some((a) => a.type === 'shootoutChoice' && !a.stay)).toBe(false);
  expect(() => act(s, { type: 'shootoutChoice', player: 'p1', stay: false })).toThrow(IllegalAction);
  choose(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' }, p3: { stay: true, target: 'p1' } });
  drive(s, (x) => x.phase === 'SHOOTOUT_CHOICE', stayPolicy);
  expect(legalActions(s, 'p1').some((a) => a.type === 'shootoutChoice' && !a.stay)).toBe(true); // roll 2
};
ability[M('the-raccoon-union')] = hoard('the-raccoon-union');
loose[M('the-raccoon-union')] = () => {
  const cash = { p1: 20, p2: 100, p3: 100 };
  expect(P(game({ cash, loose: [M('the-raccoon-union')] }), 'p1').cash).toBe(P(game({ cash }), 'p1').cash + 10);
};
ability[M('customer-support')] = () => {
  const s = game({ monsters: [M('customer-support')] });
  expect(effectiveConfig(s).dealSeconds).toBe(30);
  const ev = toDeal(s) && drive(s, phase('DEAL'));
  void ev;
  expect(effectiveConfig(game({})).dealSeconds).toBe(60);
};
loose[M('customer-support')] = () => {
  const c = cfgLoose('customer-support');
  expect(c.dealSeconds).toBe(30);
  expect(c.lastSecondDealSeconds).toBe(7);
};
ability[M('recall-notice')] = bite('recall-notice');
loose[M('recall-notice')] = () => {
  const armorFirst = { p1: [gear('net', 4), gear('net', 5), gear('net', 6), gear('net', 7), gear('hack', 4)], p2: [gear('blade', 1), gear('hack', 5), gear('hack', 6), gear('hack', 7), gear('pulse', 4)], p3: [gear('blade', 4), gear('blade', 5), gear('blade', 6), gear('blade', 7), gear('pulse', 5)] };
  const run = (o: Setup) => {
    const s = game({ ...o, crews: { p1: [SURE], p2: [BLANK2], p3: [BLANK3] }, hands: armorFirst });
    toDeal(s); shootout(s, 'p1');
    choose(s, { p3: { stay: false }, p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' } });
    return s;
  };
  const free = run({});
  expect(free.phase).toBe('SHOOTOUT_DEFEND');
  expect(legalActions(free, 'p2').some((a) => a.type === 'revealGear')).toBe(true);
  const locked = run({ loose: [M('recall-notice')] });
  expect(locked.phase).not.toBe('SHOOTOUT_DEFEND');
  expect(P(locked, 'p2').crew).not.toContain(BLANK2);
};
ability[M('terms-and-conditions')] = () => {
  const s = game({ monsters: [M('terms-and-conditions')] });
  toDeal(s);
  const purse = s.pot + bounty(s);
  const split = { p1: purse - 2, p2: 1, p3: 1 };
  for (let i = 0; i < 3; i++) act(s, { type: 'proposeSplit', player: 'p1', shares: split });
  expect(() => act(s, { type: 'proposeSplit', player: 'p2', shares: split })).toThrow(IllegalAction);
};
loose[M('terms-and-conditions')] = () => { expect(cfgLoose('terms-and-conditions').blameCost).toBe(60); };
ability[M('mother-goose-9')] = bite('mother-goose-9');
loose[M('mother-goose-9')] = () => {
  const s = game({ loose: [M('mother-goose-9')], hands: {} });
  for (const p of s.players) expect(s.hunt!.hands[p.id]).toHaveLength(4);
};
ability[M('deepfake-dave')] = () => {
  const s = game({ monsters: [M('deepfake-dave')] });
  expect(viewFor(s, 'p1').hunt!.monster.threat).toBeNull();
  expect(viewFor(game({}), 'p1').hunt!.monster.threat).not.toBeNull();
};
loose[M('deepfake-dave')] = () => {
  const s = game({ loose: [M('deepfake-dave')] });
  drive(s, (x) => x.phase === 'PLAY_GEAR' && x.hunt!.round === 2);
  expect(s.hunt!.traits.map((t) => t.faceUp)).toEqual([true, false]);
};
ability[M('sourdough')] = () => {
  const s = game({ monsters: [M('sourdough')] });
  drive(s, phase('BET'));
  expect(threat(s, 3)).toBe(50);
  act(s, { type: 'raise', player: s.hunt!.toAct!, amount: 10 });
  act(s, { type: 'raise', player: s.hunt!.toAct!, amount: 10 });
  expect(threat(s, 3)).toBe(54);
};
loose[M('sourdough')] = () => {
  const s = game({ monsters: [M('toast-drone')], loose: [M('sourdough')] });
  expect(threat(s, 3)).toBe(18 + 3);
};
const flushHand = { p1: [gear('blade', 4), gear('blade', 5), gear('blade', 6)] };
ability[M('subway-swan')] = () => {
  expect(score.of({ monster: 'subway-swan', traits: [], picks: { p1: 'old-reliable' }, played: flushHand }).totals[0].flush).toBe(0);
};
loose[M('subway-swan')] = () => {
  expect(score.of({ monster: 'crypto-pigeon', traits: [], picks: { p1: 'old-reliable' }, played: flushHand, loose: ['subway-swan'] }).totals[0].flush).toBe(3);
};
ability[M('the-wellness-coach')] = () => {
  const r = score.of({ monster: 'the-wellness-coach', traits: [], picks: { p1: 'big-rhonda', p2: 'old-reliable' }, played: { p1: [], p2: [] } });
  expect(r.totals.map((t) => t.power)).toEqual([5, 8]);
};
loose[M('the-wellness-coach')] = () => {
  const r = score.of({ monster: 'toast-drone', traits: [], picks: { p1: 'old-reliable' }, played: { p1: [gear('pulse', 4)] }, loose: ['the-wellness-coach'] });
  expect(r.totals[0].gear[0].value).toBe(4 + 3);
};
ability[M('the-landlord')] = () => {
  const s = game({ monsters: [M('the-landlord')] });
  const ev = drive(s, phase('DEAL'));
  expect(ofType(ev, 'paidToPot').filter((e) => e.card === M('the-landlord'))).toHaveLength(9); // 3 rounds × 3 players
};
loose[M('the-landlord')] = () => { expect(cfgLoose('the-landlord').ante).toBe(10); };
ability[M('the-open-mic')] = () => {
  const s = game({ monsters: [M('the-open-mic')] });
  drive(s, phase('BET'));
  expect(legalActions(s, s.hunt!.toAct!).some((a) => a.type === 'bail')).toBe(true);
  drive(s, (x) => x.phase === 'BET' && x.hunt!.round === 2);
  expect(legalActions(s, s.hunt!.toAct!).some((a) => a.type === 'bail')).toBe(false);
  expect(() => act(s, { type: 'bail', player: s.hunt!.toAct! })).toThrow(IllegalAction);
};
loose[M('the-open-mic')] = () => {
  const s = game({ loose: [M('the-open-mic')] });
  s.hunt!.picks = { p1: BLANK, p2: BLANK2, p3: BLANK3 };
  expect(hitNumbers(s, 'p1', 1)).toEqual([7]);
  expect(hitNumbers(game({}), 'p1', 1)).toEqual([]);
};
ability[M('the-wedding-swarm')] = bite('the-wedding-swarm');
loose[M('the-wedding-swarm')] = () => {
  const s = game({ monsters: [M('toast-drone')], loose: [M('the-wedding-swarm')] });
  expect(bounty(s)).toBe(bounty(game({ monsters: [M('toast-drone')] })) + 10);
};
ability[M('the-moth-dealership')] = hoard('the-moth-dealership');
loose[M('the-moth-dealership')] = () => {
  const s = game({ monsters: [M('toast-drone')], loose: [M('the-moth-dealership')] });
  expect(bounty(s)).toBe(bounty(game({ monsters: [M('toast-drone')] })) - 10);
};
ability[M('the-homeowners-association')] = () => {
  // One card in the whole hunt: p2's 7 (the highest), not p1's 6.
  const r = score.of({ monster: 'the-homeowners-association', traits: [], picks: { p1: 'old-reliable', p2: 'old-reliable' }, played: { p1: [gear('net', 4), gear('net', 6)], p2: [gear('net', 7), gear('net', 5)] } });
  expect(r.totals.map((t) => t.gear.map((g) => g.value))).toEqual([[4, 6], [0, 5]]);
  // A tie goes to the player closest to the dealer's left (p1, as the last seat deals).
  const tie = score.of({ monster: 'the-homeowners-association', traits: [], picks: { p1: 'old-reliable', p2: 'old-reliable' }, played: { p1: [gear('net', 6)], p2: [gear('hack', 6)] } });
  expect(tie.totals.map((t) => t.gear[0].value)).toEqual([0, 6]);
};
loose[M('the-homeowners-association')] = () => {
  const s = game({ loose: [M('the-homeowners-association')], crews: { p1: [BLANK, H('old-reliable'), H('quickdraw')], p2: [BLANK2], p3: [BLANK3] } });
  toBetween(s);
  expect(P(s, 'p1').crew).toHaveLength(2);
};
ability[M('the-algorithm')] = () => {
  const s = game({ monsters: [M('the-algorithm')] });
  toDeal(s);
  const ev = agree(s);
  expect(ofType(ev, 'traitDealt')).toHaveLength(1);
  expect(ofType(ev, 'traitDealt')[0].faceUp).toBe(true);
};
loose[M('the-algorithm')] = () => { expect(cfgLoose('the-algorithm').retireAt).toBe(225); };
ability[M('the-last-mall')] = () => {
  const s = game({ monsters: [M('the-last-mall')] });
  const ev = fallShort(s);
  expect(ofType(ev, 'onTheLoose')[0]).toMatchObject({ counted: 2, escapes: 2 });
};
loose[M('the-last-mall')] = () => {
  const s = game({ loose: [M('the-last-mall')], hands: {} });
  for (const p of s.players) expect(s.hunt!.hands[p.id]).toHaveLength(6);
};

// ------------------------------------------------------------------ hunters
const printedHits = (slug: string) => () => {
  const s = game({});
  s.hunt!.picks.p1 = H(slug);
  const card = s.cards.hunters[H(slug)];
  for (const r of [1, 2, 3]) expect(hitNumbers(s, 'p1', r)).toEqual(card.hits[r - 1]);
  expect(card.ability).toEqual([]);
  const sc = score.of({ monster: 'crypto-pigeon', traits: [], picks: { p1: slug }, played: { p1: [] } });
  expect(sc.totals[0].power).toBe(card.power);
};
for (const slug of ['quickdraw', 'slow-burn', 'big-rhonda', 'lucky-seven', 'loop-and-lou', 'old-reliable']) ability[H(slug)] = printedHits(slug);
ability[H('mercy-protocol')] = () => {
  printedHits('mercy-protocol')();
  const s = game({});
  s.hunt!.picks.p1 = H('mercy-protocol');
  expect(hitNumbers(s, 'p1', 1)).toEqual([]);
};
ability[H('the-coward')] = () => {
  const s = game({ crews: { p1: [H('the-coward')], p2: [BLANK2], p3: [BLANK3] } });
  toDeal(s); shootout(s, 'p2');
  choose(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' }, p3: { stay: true, target: 'p1' } });
  drive(s, (x) => x.phase === 'SHOOTOUT_CHOICE', stayPolicy);
  const standing = s.hunt!.shootout!.standing.filter((p) => p !== 'p1');
  const ev = choose(s, Object.fromEntries([['p1', { stay: false }], ...standing.map((p) => [p, { stay: true, target: 'p1' === p ? null : standing.find((q) => q !== p) ?? null }])]));
  expect(ofType(ev, 'leave')[0]).toMatchObject({ player: 'p1', roll: 2, cashLoss: 0, owesThing: false });
};
ability[H('dead-man-s-switch')] = () => {
  const s = game({ crews: { p1: [SURE], p2: [H('dead-man-s-switch')], p3: [BLANK3] } });
  toDeal(s); shootout(s, 'p3');
  const ev = choose(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p3' }, p3: { stay: true, target: 'p1' } });
  expect(ofType(ev, 'switchKill')[0]).toMatchObject({ by: 'p2', player: 'p1' });
  expect(ofType(ev, 'hunterKilled').map((e) => e.player)).toEqual(expect.arrayContaining(['p1', 'p2']));
};
ability[H('the-accountant')] = () => {
  const s = game({ crews: { p1: [H('the-accountant')], p2: [BLANK2], p3: [BLANK3] } });
  toDeal(s);
  expect(s.hunt!.peeks.p1).toEqual([3]);
  expect(s.hunt!.peeks.p2).toBeUndefined();
};
ability[H('doc-halfway')] = () => {
  const run = (lives: boolean) => {
    const s = game({ crews: { p1: [SURE], p2: [H('doc-halfway')], p3: [BLANK3] } });
    toDeal(s); shootout(s, 'p3');
    choose(s, { p3: { stay: false }, p1: { stay: true, target: 'p2' } });
    until(s, lastChoice('p2', { stay: true, target: 'p1' }), (_c, ev) => ofType(ev, 'saveRoll')[0]?.lives === lives && !ofType(ev, 'hunterKilled').some((e) => e.player === 'p1'));
    return s;
  };
  expect(run(true).players[1].crew).toContain(H('doc-halfway'));
  const dead = run(false);
  expect(dead.players[1].crew).not.toContain(H('doc-halfway'));
};
ability[H('auntie-static')] = () => {
  const r = score.of({ monster: 'crypto-pigeon', traits: [], picks: { p1: 'auntie-static', p2: 'old-reliable' }, played: { p1: [gear('pulse', 4), gear('pulse', 5), gear('pulse', 6)], p2: flushHand.p1 } });
  expect(r.totals.map((t) => t.flush)).toEqual([10, 6]);
};
ability[H('snake-eyes')] = () => {
  const s = game({ crews: { p1: [H('snake-eyes')], p2: [BLANK2], p3: [BLANK3] } });
  toDeal(s); shootout(s, 'p1');
  choose(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' } });
  const { ev } = until(s, lastChoice('p3', { stay: true, target: 'p1' }), (_c, e) => ofType(e, 'hit').length > 0);
  expect(ofType(ev, 'hit')[0]).toMatchObject({ shooter: 'p1', victims: ['p2', 'p3'], total: 2 });
  expect(ofType(ev, 'hunterKilled').map((e) => e.player).sort()).toEqual(['p2', 'p3']);
};
ability[H('bad-credit-benny')] = () => {
  const plainGame = game({});
  const withBenny = game({ crews: { p1: [BLANK], p2: [BLANK2, H('bad-credit-benny')], p3: [BLANK3] } });
  expect(P(withBenny, 'p2').cash).toBe(P(plainGame, 'p2').cash + 5);
  expect(P(withBenny, 'p1').cash).toBe(P(plainGame, 'p1').cash);
};
ability[H('the-union-rep')] = () => {
  const s = game({ crews: { p1: [H('the-union-rep')], p2: [BLANK2], p3: [BLANK3] } });
  toDeal(s);
  s.cards.monsters[s.hunt!.monster].threat = 0;
  const ev = agree(s);
  expect(ofType(ev, 'gainedCash').filter((e) => e.card === H('the-union-rep'))).toEqual([expect.objectContaining({ player: 'p1', amount: 5 })]);
};
ability[H('the-temp')] = () => {
  const s = everyoneDies({ crews: { p1: [H('the-temp')], p2: [BLANK2], p3: [BLANK3] } });
  expect(P(s, 'p1').crew).toHaveLength(2);
  expect(P(s, 'p2').crew).toHaveLength(1);
};
ability[H('ghost-signal')] = () => {
  const s = game({ crews: { p1: [BLANK], p2: [H('ghost-signal')], p3: [BLANK3] } });
  toDeal(s); shootout(s, 'p1');
  const targets = () => legalActions(s, 'p1').filter((a) => a.type === 'shootoutChoice' && a.stay).map((a) => (a as { target?: string }).target);
  expect(targets()).toEqual(['p3']);
  choose(s, { p1: { stay: true, target: 'p3' }, p3: { stay: true, target: 'p1' } });
  until(s, lastChoice('p2', { stay: true, target: 'p1' }), (_c, ev) => !ofType(ev, 'hunterKilled').length);
  drive(s, (x) => x.phase === 'SHOOTOUT_CHOICE', stayPolicy);
  expect(targets()).toEqual(['p2', 'p3']);
};
ability[H('judge-ninety')] = () => {
  const s = game({ crews: { p1: [H('judge-ninety')], p2: [BLANK2], p3: [BLANK3] } });
  toDeal(s); shootout(s, 'p1');
  const ev = choose(s, { p1: { stay: false }, p2: { stay: false }, p3: { stay: false } });
  expect(ofType(ev, 'blameAvoided')[0]).toMatchObject({ player: 'p1' });
  expect(s.players.map((p) => p.blame)).toEqual([0, 0, 0]);
};

// ------------------------------------------------------------------ traits
const withTraits = (traits: string[], o: Setup = {}) => {
  const s = game({ monsters: [M('toast-drone')], ...o });
  s.hunt!.traits = traits.map((t) => ({ id: T(t), faceUp: true }));
  return s;
};
ability[T('overgrown')] = () => { expect(threat(withTraits(['overgrown']), 3)).toBe(26); };
ability[T('limping')] = () => { expect(threat(withTraits(['limping']), 3)).toBe(10); };
ability[T('crowd-shy')] = () => {
  expect(threat(withTraits(['crowd-shy']), 2)).toBe(18);
  expect(threat(withTraits(['crowd-shy']), 3)).toBe(23);
  expect(threat(withTraits(['crowd-shy']), 4)).toBe(28);
};
ability[T('pricey')] = () => { expect(bounty(withTraits(['pricey']))).toBe(35); };
ability[T('marked-down')] = () => { expect(bounty(withTraits(['marked-down']))).toBe(5); };
const g1 = (traits: string[], played: string[], hunterSlug = 'lucky-seven', m = 'crypto-pigeon') =>
  score.of({ monster: m, traits, picks: { p1: hunterSlug }, played: { p1: played } }).totals[0];
ability[T('picky')] = () => { expect(g1(['picky'], [gear('blade', 7), gear('pulse', 7)]).gear.map((g) => g.value)).toEqual([0, 1]); };
ability[T('underdog')] = () => { expect(g1(['underdog'], [gear('blade', 1), gear('blade', 2), gear('blade', 3)]).gear.map((g) => g.value)).toEqual([5, 5, 3]); };
ability[T('camera-shy')] = () => {
  const r = score.of({ monster: 'crypto-pigeon', traits: ['camera-shy'], picks: { p1: 'lucky-seven', p2: 'big-rhonda', p3: 'old-reliable' }, played: { p1: [], p2: [], p3: [] } });
  expect(r.totals.map((t) => t.power)).toEqual([3, 0, 8]);
};
ability[T('jammed')] = () => { expect(g1(['jammed'], [gear('blade', 4), gear('blade', 6)]).gear.map((g) => g.value)).toEqual([4, 0]); };
ability[T('color-blind')] = () => {
  // Crypto Pigeon is a Beast: weak to Net, ignores Hack.
  expect(g1([], [gear('net', 4), gear('hack', 4)]).gear.map((g) => g.value)).toEqual([6, 0]);
  expect(g1(['color-blind'], [gear('net', 4), gear('hack', 4)]).gear.map((g) => g.value)).toEqual([4, 4]);
};
ability[T('thin-skinned')] = () => { expect(g1(['thin-skinned'], [gear('net', 4)]).gear[0].value).toBe(8); };
ability[T('suited-up')] = () => { expect(g1(['suited-up'], [gear('pulse', 4), gear('pulse', 5), gear('pulse', 6)]).flush).toBe(12); };
ability[T('no-signal')] = () => {
  const t = g1(['no-signal'], [gear('pulse', 4), gear('pulse', 5), gear('pulse', 6)]);
  expect(t.isFlush).toBe(true);
  expect(t.flush).toBe(0);
};
ability[T('straight-shooter')] = () => {
  expect(g1(['straight-shooter'], [gear('blade', 6), gear('net', 4), gear('hack', 5)]).patterns).toBe(8);
  expect(g1(['straight-shooter'], [gear('blade', 6), gear('net', 4), gear('hack', 7)]).patterns).toBe(0);
};
ability[T('double-vision')] = () => {
  expect(g1(['double-vision'], [gear('blade', 5), gear('net', 5), gear('hack', 7)]).patterns).toBe(5);
  expect(g1(['double-vision'], [gear('blade', 5), gear('net', 6), gear('hack', 7)]).patterns).toBe(0);
};
ability[T('exactly-what-it-looks-like')] = () => {
  const played = [gear('net', 4), gear('pulse', 5), gear('blade', 6)];
  expect(g1(['exactly-what-it-looks-like'], played)).toEqual(g1([], played));
  expect(threat(withTraits(['exactly-what-it-looks-like']), 3)).toBe(18);
};

// ------------------------------------------------------------------ resources
ability[R('potion')] = () => {
  const s = game({ crews: { p1: [SURE], p2: [BLANK2], p3: [BLANK3] }, resources: { p2: [R('potion')] } });
  toDeal(s); shootout(s, 'p1');
  choose(s, { p3: { stay: false }, p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' } });
  expect(s.phase).toBe('SHOOTOUT_DEFEND');
  act(s, { type: 'useResource', player: 'p2', resource: P(s, 'p2').resources[0].uid });
  expect(P(s, 'p2').crew).toContain(BLANK2);
  expect(P(s, 'p2').resources).toEqual([]);
};
ability[R('smoke-bomb')] = () => {
  const s = game({ resources: { p1: [R('smoke-bomb')] } });
  toDeal(s); shootout(s, 'p2');
  choose(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' }, p3: { stay: true, target: 'p1' } });
  drive(s, (x) => x.phase === 'SHOOTOUT_CHOICE', stayPolicy);
  const ev = choose(s, { p1: { stay: false, use: P(s, 'p1').resources[0].uid }, p2: { stay: true, target: 'p3' }, p3: { stay: true, target: 'p2' } });
  expect(ofType(ev, 'leave')[0]).toMatchObject({ player: 'p1', roll: 2, cashLoss: 0, owesThing: false });
};
ability[R('scanner')] = () => {
  const s = game({ resources: { p2: [R('scanner')] } });
  drive(s, (x) => x.phase === 'BET' && x.hunt!.round === 3);
  const uid = P(s, 'p2').resources[0].uid;
  expect(viewFor(s, 'p2').hunt!.traits[2].id).toBeNull();
  act(s, { type: 'useResource', player: 'p2', resource: uid });
  expect(viewFor(s, 'p2').hunt!.traits[2].id).toBe(s.hunt!.traits[2].id);
  expect(viewFor(s, 'p1').hunt!.traits[2].id).toBeNull();
};
ability[R('getaway-car')] = () => {
  const s = game({ resources: { p1: [R('getaway-car')] }, cash: { p1: 100, p2: 100, p3: 100 } });
  toDeal(s); shootout(s, 'p2');
  choose(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' }, p3: { stay: true, target: 'p1' } });
  drive(s, (x) => x.phase === 'SHOOTOUT_CHOICE', stayPolicy);
  const cash = P(s, 'p1').cash;
  const ev = choose(s, { p1: { stay: false, use: P(s, 'p1').resources[0].uid }, p2: { stay: true, target: 'p3' }, p3: { stay: true, target: 'p2' } });
  expect(ofType(ev, 'leave')[0].cashLoss).toBe(Math.floor((Math.floor(cash / 2 / 5) * 5) / 2 / 5) * 5);
  expect(ofType(ev, 'leave')[0].owesThing).toBe(true);
  expect(P(s, 'p1').resources[0].uses).toBe(2);
};
ability[R('loaded-dice')] = () => {
  const s = game({ resources: { p1: [R('loaded-dice')] } });
  toDeal(s); shootout(s, 'p1');
  choose(s, { p1: { stay: true, target: 'p2' }, p2: { stay: true, target: 'p1' }, p3: { stay: true, target: 'p1' } });
  expect(s.phase).toBe('SHOOTOUT_DICE');
  const ev = act(s, { type: 'useResource', player: 'p1', resource: P(s, 'p1').resources[0].uid });
  expect(ofType(ev, 'rerolled')[0]).toMatchObject({ player: 'p1' });
};
ability[R('scapegoat')] = () => {
  const s = game({ resources: { p1: [R('scapegoat')] } });
  toDeal(s); shootout(s, 'p1');
  choose(s, { p1: { stay: false }, p2: { stay: false }, p3: { stay: false } });
  expect(s.phase).toBe('BLAME_REACT');
  act(s, { type: 'useResource', player: 'p1', resource: P(s, 'p1').resources[0].uid, target: 'p3' });
  expect(s.players.map((p) => p.blame)).toEqual([0, 0, 1]);
};

// ------------------------------------------------------------------ run them
describe('13. every Set One card does what it says', () => {
  const set = SETS.one;
  for (const c of [...set.hunters, ...set.monsters, ...set.traits, ...set.resources]) {
    it(`${c.name}: ability`, () => { if (!ability[c.id]) throw new Error(`no test for ${c.id}`); ability[c.id](); });
  }
  for (const m of set.monsters) {
    it(`${m.name}: on the loose`, () => { if (!loose[m.id]) throw new Error(`no loose test for ${m.id}`); loose[m.id](); });
  }
  it('no card is missing a test', () => {
    const missing = [...set.hunters, ...set.monsters, ...set.traits, ...set.resources].filter((c) => !ability[c.id]).map((c) => c.id);
    const missingLoose = set.monsters.filter((m) => !loose[m.id]).map((m) => m.id);
    expect({ missing, missingLoose }).toEqual({ missing: [], missingLoose: [] });
    expect(base.handSize).toBe(5);
  });
});
