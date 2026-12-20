// Rule tests for Cypher of Kingdoms. Run: node tests/rules.test.js
require('../js/config.js');
require('../js/data.js');
const E = require('../js/engine.js');
require('../js/ai.js');
const OAK = globalThis.OAK;
const cfg = OAK.CONFIG;

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || ''} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
function ok(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }
// An rng that rolls the given dice faces in order.
const faces = (...f) => { let i = 0; return () => (f[i++] - 0.5) / 6; };
const land = (l) => ({ kind: 'land', land: l });
const num = (n) => ({ kind: 'number', n });

console.log('Cypher of Kingdoms — rules');

test('target: +2 per matching land, -2 once for an opposite land', () => {
  eq(E.target(7, 'Forest', [], cfg).target, 7);
  eq(E.target(7, 'Forest', [land('Forest'), land('Forest')], cfg).target, 11);
  eq(E.target(7, 'Forest', [land('Desert'), land('Desert')], cfg).target, 5, 'penalty applies once');
  eq(E.target(7, 'Swamp', [land('Mountain'), land('Swamp')], cfg).target, 7);
  eq(E.target(7, 'Forest', [land('Swamp')], cfg).target, 7, 'non-opposite lands do nothing');
});

test('lands widen the hit range but the kill number stays the creature\'s own', () => {
  const t = E.target(7, 'Forest', [land('Forest'), land('Forest')], cfg);
  eq([t.target, t.kill], [11, 7]);
  eq(E.target(7, 'Forest', [land('Desert')], cfg).kill, 7, 'penalty leaves kill alone');
  eq(E.target(0, 'Forest', [land('Forest')], cfg).kill, 7, 'jester kills on 7');
  // Forest 7 with one Forest: hits under 9, kills only on 7.
  let r = E.resolveShowdown([{ p: 0, power: 7, land: 'Forest' }, { p: 1, power: 12, land: 'Swamp' }], [land('Forest')], cfg, faces(4, 5, 6, 6));
  eq(r.res[0].best, 'miss', 'rolling 9 is neither under 9 nor a kill');
  r = E.resolveShowdown([{ p: 0, power: 7, land: 'Forest' }, { p: 1, power: 12, land: 'Swamp' }], [land('Forest')], cfg, faces(3, 4, 6, 6));
  eq(r.res[0].best, 'kill', 'exact 7 kills');
  r = E.resolveShowdown([{ p: 0, power: 7, land: 'Forest' }, { p: 1, power: 12, land: 'Swamp' }], [land('Forest')], cfg, faces(4, 4, 6, 6));
  eq(r.res[0].best, 'hit', '8 is in the widened range'); eq(r.res[0].gap, 1, 'gap measured from 7');
  const ch = E.chances(11, 1, cfg, false, 7);
  ok(Math.abs(ch.kill - 6 / 36) < 1e-9 && Math.abs(ch.hit - 27 / 36) < 1e-9, 'chances use the fixed kill number');
});

test('target: each number equal to the power gives an extra roll', () => {
  eq(E.target(5, 'Forest', [num(5), num(5), num(4)], cfg).rolls, 3);
  eq(E.target(5, 'Forest', [num(6)], cfg).rolls, 1);
});

test('chances add up and extra rolls help', () => {
  const one = E.chances(7, 1, cfg), two = E.chances(7, 2, cfg);
  ok(Math.abs(one.kill + one.hit + one.miss - 1) < 1e-9);
  ok(Math.abs(one.kill - 6 / 36) < 1e-9, 'exact 7 is 6/36');
  ok(Math.abs(one.hit - 15 / 36) < 1e-9, 'under 7 is 15/36');
  ok(two.kill > one.kill && two.miss < one.miss);
  eq(E.chances(0, 1, cfg).miss, 1, 'power 0 can never hit');
  ok(Math.abs(E.chances(13, 1, cfg).hit - 1) < 1e-9, 'target 13 always hits');
});

test('showdown: one exact roll kills every other creature and takes all', () => {
  const r = E.resolveShowdown([{ p: 0, power: 7, land: 'Forest' }, { p: 1, power: 12, land: 'Swamp' }], [], cfg, faces(3, 4, 1, 1));
  eq(r.kind, 'kill'); eq(r.dead, [1]); eq(r.shares, [0]); eq(r.gemTo, 0);
});

test('showdown: two exact rolls slay each other; spoils to the bank', () => {
  const r = E.resolveShowdown([{ p: 0, power: 7, land: 'Forest' }, { p: 1, power: 4, land: 'Swamp' }], [], cfg, faces(3, 4, 2, 2));
  eq(r.kind, 'mutual'); eq(r.dead, [0, 1]); ok(r.toBank); eq(r.gemTo, null);
});

test('showdown: the closest strike takes the whole pot and the gem; a tie splits the pot, gem returns', () => {
  // 12 rolls 10 (2 away) vs 10 rolls 6 (4 away)
  let r = E.resolveShowdown([{ p: 0, power: 12, land: 'Forest' }, { p: 1, power: 10, land: 'Swamp' }], [], cfg, faces(5, 5, 3, 3));
  eq(r.kind, 'hit'); eq(r.hitters, [0, 1]); eq(r.shares, [0]); eq(r.gemTo, 0); eq(r.dead, []);
  // A 4 rolling 3 (1 away) beats a 12 rolling 10 (2 away)
  r = E.resolveShowdown([{ p: 0, power: 12, land: 'Forest' }, { p: 1, power: 4, land: 'Swamp' }], [], cfg, faces(5, 5, 1, 2));
  eq(r.shares, [1]); eq(r.gemTo, 1, 'small creature wins with the closer strike');
  // 12 rolls 10 and 10 rolls 8: both 2 away
  r = E.resolveShowdown([{ p: 0, power: 12, land: 'Forest' }, { p: 1, power: 10, land: 'Swamp' }], [], cfg, faces(5, 5, 4, 4));
  eq(r.shares, [0, 1]); eq(r.gemTo, null, 'tie');
  r = E.resolveShowdown([{ p: 0, power: 12, land: 'Forest' }, { p: 1, power: 10, land: 'Swamp' }], [], { ...cfg, splitPot: true }, faces(5, 5, 3, 3));
  eq(r.shares, [0, 1], 'splitPot option');
});

test('showdown: with extra rolls, the hit closest to the number counts', () => {
  // 9 with an extra roll: rolls 4 (5 away) then 8 (1 away)
  const r = E.resolveShowdown([{ p: 0, power: 9, land: 'Forest' }, { p: 1, power: 12, land: 'Swamp' }], [num(9)], cfg, faces(2, 2, 4, 4, 3, 3));
  eq(r.res[0].gap, 1); eq(r.res[0].bestTotal, 8);
});

test('Jester: fights as 7 and flips the rolling — everyone must roll over', () => {
  eq(E.target(0, 'Forest', [], cfg).target, 7);
  let r = E.resolveShowdown([{ p: 0, power: 0, land: 'Forest' }, { p: 1, power: 12, land: 'Swamp' }], [], cfg, faces(5, 4, 5, 4));
  ok(r.flipped);
  eq(r.res[0].best, 'hit', 'jester rolls 9 over 7'); eq(r.res[1].best, 'miss', '9 is not over 12');
  eq(r.shares, [0]);
  r = E.resolveShowdown([{ p: 0, power: 0, land: 'Forest' }, { p: 1, power: 3, land: 'Swamp' }], [], cfg, faces(1, 2, 6, 6));
  eq(r.res[0].best, 'miss', 'jester rolled 3, not over 7');
  eq(r.res[1].best, 'hit', 'a 3 rolling 12 hits under the flip');
  ok(Math.abs(E.chances(3, 1, cfg, true).hit - 33 / 36) < 1e-9, 'over 3 with no kill');
});

test('Sacrificial Lamb: its killer dies with it; spoils to the bank', () => {
  const r = E.resolveShowdown([{ p: 0, power: 7, land: 'Forest' }, { p: 1, power: 1, land: 'Swamp' }, { p: 2, power: 9, land: 'Desert' }], [], cfg, faces(3, 4, 6, 6, 6, 6));
  eq(r.kind, 'lamb'); eq(r.dead.sort(), [0, 1, 2]); ok(r.toBank); eq(r.gemTo, null);
  const r2 = E.resolveShowdown([{ p: 0, power: 7, land: 'Forest' }, { p: 1, power: 9, land: 'Swamp' }], [], cfg, faces(3, 4, 6, 6));
  eq(r2.kind, 'kill', 'no lamb, normal kill');
});

test('showdown: everyone misses → bank', () => {
  const r = E.resolveShowdown([{ p: 0, power: 3, land: 'Forest' }, { p: 1, power: 2, land: 'Swamp' }], [], cfg, faces(6, 6, 6, 6));
  eq(r.kind, 'miss'); ok(r.toBank);
});

test('showdown: a kill on an extra roll counts', () => {
  const r = E.resolveShowdown([{ p: 0, power: 6, land: 'Forest' }, { p: 1, power: 11, land: 'Swamp' }], [num(6)], cfg, faces(1, 1, 3, 3, 2, 2));
  eq(r.res[0].rolls.length, 2); eq(r.kind, 'kill'); eq(r.dead, [1]);
});

function game(seed = 1) {
  const g = new E.Game({ seed, players: 4, controllers: ['human', 'human', 'human', 'human'], autoAI: false });
  g.start();
  return g;
}

test('setup: each kingdom has a full 0–12 set and pays the ante', () => {
  const g = game();
  for (const pl of g.s.players) {
    eq(pl.hand.map((id) => g.cr(id).power), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    eq(pl.mana, cfg.startingMana - cfg.ante);
  }
  eq(g.s.r.pot, 4 * cfg.ante); eq(g.s.phase, 'ante'); ok(!g.s.r.gemShown);
});

test('a single kingdom opting in claims the gem and pot unopposed', () => {
  const g = game();
  g.flipGem();
  const gem = g.s.r.gem;
  g.submit(0, { join: true }); g.submit(1, { join: false }); g.submit(2, { join: false }); g.submit(3, { join: false });
  eq(g.s.phase, 'roundEnd');
  eq(g.player(0).mana, cfg.startingMana - cfg.ante - cfg.optIn + 4 * cfg.ante + cfg.optIn);
  eq(g.player(0).gems, [gem]);
});

test('nobody opts in: pot goes to the bank and pours into the next pot', () => {
  const g = game();
  g.flipGem();
  for (let p = 0; p < 4; p++) g.submit(p, { join: false });
  eq(g.s.bank, 4); g.advance();
  eq(g.s.bank, 0); eq(g.s.r.pot, 8);
});

function toAuction(seed) {
  const g = game(seed);
  g.flipGem();
  for (let p = 0; p < 4; p++) g.submit(p, { join: true });
  for (let p = 0; p < 4; p++) g.submit(p, { creature: `c${p}_${7 + p}` });
  return g;
}

test('activation flips two cards, then an auction; retreat ends unopposed', () => {
  const g = toAuction(3);
  eq(g.s.phase, 'auction'); eq(g.s.r.board.length, 2);
  const order = [];
  while (g.s.r.playing.length > 1) { order.push(g.s.r.toAct); g.submit(g.s.r.toAct, { action: 'fold' }); }
  eq(g.s.phase, 'roundEnd'); eq(g.s.r.result.kind, 'uncontested');
});

test('auction: checks flip the third card, second auction then a showdown', () => {
  const g = toAuction(4);
  for (let i = 0; i < 4; i++) g.submit(g.s.r.toAct, { action: 'check' });
  eq(g.s.r.board.length, 3); eq(g.s.r.auction, 2);
  for (let i = 0; i < 4; i++) g.submit(g.s.r.toAct, { action: 'check' });
  eq(g.s.phase, 'roundEnd'); ok(g.s.r.result.showdown, 'showdown happened');
});

test('auction: a raise must be met; table cap forbids raises others cannot match', () => {
  const g = toAuction(5);
  const p = g.s.r.toAct;
  g.submit(p, { action: 'raise' });
  eq(g.s.r.wager, cfg.betUnit[0]);
  const q = g.s.r.toAct;
  eq(g.options(q).owe, cfg.betUnit[0]); ok(!g.options(q).canCheck);
  const g2 = toAuction(6);
  const a = g2.s.r.toAct;
  g2.s.players.forEach((pl) => { if (pl.id !== a) pl.mana = 0; });
  ok(!g2.options(a).canRaise, 'cap');
});

test('mana is conserved through a full round', () => {
  const g = toAuction(7);
  const total = () => g.s.players.reduce((t, pl) => t + pl.mana, 0) + g.s.bank + (g.s.phase === 'roundEnd' ? 0 : g.s.r.pot);
  const before = total();
  g.submit(g.s.r.toAct, { action: 'raise' });
  while (g.s.phase === 'auction') { const o = g.options(g.s.r.toAct); g.submit(g.s.r.toAct, { action: o.owe ? 'call' : 'check' }); }
  eq(total(), before);
});

test('used creatures rest and cost their number in mana to reactivate', () => {
  const g = toAuction(11);
  for (let i = 0; i < 4; i++) g.submit(g.s.r.toAct, { action: 'check' });
  for (let i = 0; i < 4; i++) g.submit(g.s.r.toAct, { action: 'check' });
  eq(g.s.phase, 'roundEnd');
  const c = g.cr('c0_7');
  if (c.alive) {
    ok(!c.ready, 'resting');
    const m = g.player(0).mana, bank = g.s.bank;
    g.reactivate(0, 'c0_7');
    ok(c.ready); eq(g.player(0).mana, m - 7); eq(g.s.bank, bank + 7);
  }
  const d = g.cr('c1_8');
  if (d.alive) {
    g.advance(); g.flipGem();
    for (let p = 0; p < 4; p++) g.submit(p, { join: true });
    let threw = false;
    try { g.submit(1, { creature: 'c1_8' }); } catch (e) { threw = true; }
    ok(threw, 'cannot activate a resting creature');
  }
});

test('viewFor never shows a rival\'s active creature', () => {
  const g = toAuction(8);
  const v = g.viewFor(1);
  ok(v.creature && v.creature.id === 'c1_8');
  const txt = JSON.stringify(v.others);
  ok(!txt.includes('c0_7') && !txt.includes('"land":"'), 'no creature ids or unrevealed lands');
});

test('cypher win: 5 points in every suit ends the game', () => {
  const g = game(9);
  g.player(2).gems = E.GEM_NAMES.map((suit) => ({ suit, value: 5 }));
  g.flipGem();
  for (let p = 0; p < 4; p++) g.submit(p, { join: false });
  eq(g.s.phase, 'gameOver'); eq(g.s.winner, 2);
});

test('a kingdom that cannot pay the ante falls', () => {
  const g = game(10);
  g.flipGem();
  for (let p = 0; p < 4; p++) g.submit(p, { join: false });
  g.player(3).mana = 0;
  g.advance();
  ok(g.player(3).out);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
