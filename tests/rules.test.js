// Rule checks for Hold'em. Usage: node tests/rules.test.js
require('../js/ai.js');
const OAK = globalThis.OAK;
const assert = require('assert');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };
const cfg = OAK.CONFIG, M = OAK.MONSTERS;

function rigged(armies, opts = {}) {
  const g = new OAK.Game({ seed: opts.seed || 1, controllers: ['human', 'human'] });
  g.setArmy(0, armies[0], { skipValidation: true });
  g.setArmy(1, armies[1], { skipValidation: true });
  g.nextHand();
  return g;
}

test('type triangle and arena', () => {
  assert.strictEqual(OAK.strength(M.sand_serpent, M.wolf_runner, 'Calm', cfg).total, 5);  // 3 + 2 (Fire beats Grove)
  assert.strictEqual(OAK.strength(M.wolf_runner, M.sand_serpent, 'Grove', cfg).total, 6); // 5 + 1 arena
  assert.strictEqual(OAK.strength(M.ironback, M.ash_drake, 'Fire', cfg).total, 7);        // 5 + 2 (Stone beats Fire)
});

test('blinds are posted and rise', () => {
  const g = rigged([['ash_drake', 'ironback'], ['wolf_runner', 'moss_wisp']]);
  const h = g.s.hand;
  assert.strictEqual(h.bets[h.dealer], 1);
  assert.strictEqual(h.bets[1 - h.dealer], 2);
  assert.deepStrictEqual([g.blinds(4).bb, g.blinds(5).bb], [2, 4]);
});

function playToShowdown(g, picks) {
  g.submit(0, { fighter: picks[0] }); g.submit(1, { fighter: picks[1] });
  // round 1: small blind calls, big blind checks; round 2: both check
  g.submit(g.s.hand.toAct, { action: 'call' });
  g.submit(g.s.hand.toAct, { action: 'check' });
  g.submit(g.s.hand.toAct, { action: 'check' });
  g.submit(g.s.hand.toAct, { action: 'check' });
}

test('showdown: loser dies, winner takes pot and bounty', () => {
  const g = rigged([['ash_drake'], ['moss_wisp', 'hive_scout']]);
  g.s.hand.arena = 'Calm';
  const d0 = g.s.hand.dealt[0][0], d1 = g.s.hand.dealt[1].find((u) => g.mon(u).defId === 'moss_wisp') || g.s.hand.dealt[1][0];
  playToShowdown(g, [d0, d1]);
  assert.strictEqual(g.s.phase, 'handEnd');
  assert.strictEqual(g.s.hand.result.winner, 0);
  assert.ok(!g.mon(d1).alive);
  const lost = M[g.mon(d1).defId].power;
  assert.strictEqual(g.player(0).chips, 30 + 2 + lost);
  assert.strictEqual(g.player(1).chips, 30 - 2 - lost);
});

test('folding saves the monster and loses the bets', () => {
  const g = rigged([['ash_drake'], ['moss_wisp']]);
  g.submit(0, { fighter: g.s.hand.dealt[0][0] }); g.submit(1, { fighter: g.s.hand.dealt[1][0] });
  const sb = g.s.hand.toAct;
  g.submit(sb, { action: 'fold' });
  assert.strictEqual(g.player(sb).chips, 29);
  assert.ok(g.player(0).army.length === 1 && g.player(1).army.length === 1);
});

test('tie kills both fighters', () => {
  const g = rigged([['wolf_runner', 'moss_wisp'], ['wolf_runner', 'moss_wisp']]);
  g.s.hand.arena = 'Calm';
  const f = [0, 1].map((p) => g.s.hand.dealt[p].find((u) => g.mon(u).defId === 'wolf_runner'));
  playToShowdown(g, f);
  assert.ok(!g.mon(f[0]).alive && !g.mon(f[1]).alive);
});

test('blinded out ends the game', () => {
  const g = rigged([['ash_drake', 'ironback'], ['wolf_runner', 'moss_wisp']]);
  g.player(0).chips = 0; g.player(1).chips += 28;
  g.checkOut();
  assert.strictEqual(g.s.phase, 'gameOver');
  assert.strictEqual(g.s.winner, 1);
});

test('AI view hides the opponent dealt cards and fighter', () => {
  const g = new OAK.Game({ seed: 9 });
  g.start(['ash_drake', 'ironback', 'wolf_runner', 'mire_stalker', 'hive_scout', 'moss_wisp']);
  const v = g.viewFor(1);
  const mine = g.s.hand.dealt[0];
  assert.ok(!JSON.stringify(v).includes(`"${mine[0]}"`));
});

console.log(`\n${n} tests passed`);
