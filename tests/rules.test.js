// Focused rule checks. Usage: node tests/rules.test.js
require('../js/ai.js');
const OAK = globalThis.OAK;
const assert = require('assert');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok -', name); }

// Build a game frozen at the tactics phase with chosen armies & environment.
function setup({ mine, theirs, env = {}, alloc = [{}, {}], hiddenBefore = [] }) {
  const g = new OAK.Game({ seed: 7, controllers: ['human', 'human'] });
  g.setRoster(0, ['mire_stalker', 'ironback', 'moss_wisp', 'wolf_runner', 'hive_scout']);
  g.setRoster(1, ['ash_drake', 'sand_serpent', 'hive_soldier', 'stone_sentinel', 'ember_phoenix'], { skipValidation: true });
  g.s.round = 1; g.beginEncounter();
  const enc = g.s.enc;
  Object.assign(enc.cards, { terrain: 'Plains', battlefield: 'Mixed', condition: 'Calm', reward: 4, encounter: 'Skirmish' }, env);
  Object.keys(enc.shown).forEach((k) => (enc.shown[k] = true));
  const byDef = (p, d) => {
    let u = g.player(p).roster.find((x) => g.mon(x).defId === d);
    if (!u) { u = g.createMonster(d, p); g.player(p).roster.push(u); }
    return u;
  };
  enc.sides[0].deployed = mine.map((d) => byDef(0, d));
  enc.sides[1].deployed = theirs.map((d) => byDef(1, d));
  [0, 1].forEach((p) => Object.entries(alloc[p]).forEach(([d, n]) => (enc.sides[p].alloc[byDef(p, d)] = n)));
  hiddenBefore.forEach(([p, d]) => (enc.hiddenBefore[byDef(p, d)] = true));
  g.s.phase = 'tactics';
  return { g, byDef };
}
const total = (g, fx, p) => g.computeArmies(fx)[p].total;

test('reference probability table', () => {
  const C = OAK.CONFIG;
  const exp = { '-4': 2.9, '-3': 9.1, '-2': 18.7, '-1': 32.3, 0: 50, 1: 67.7, 2: 81.3, 3: 90.9, 4: 97.1, 6: 97.1 };
  for (const [d, p] of Object.entries(exp)) assert.strictEqual(+(OAK.winProbabilityA(+d, 0, C) * 100).toFixed(1), p);
});

test('terrain, size, condition modifiers', () => {
  const { g } = setup({ mine: ['ironback'], theirs: ['ash_drake'], env: { terrain: 'Plains', battlefield: 'Open', condition: 'Storm' } });
  // Ironback 4 +2 favored +1 open = 7 ; Ash Drake 5 +1 open -1 storm = 5 (Predator: Ironback not smaller)
  assert.strictEqual(total(g, {}, 0), 7);
  assert.strictEqual(total(g, {}, 1), 5);
});

test('minimum strength 0 per monster', () => {
  const { g } = setup({ mine: ['moss_wisp'], theirs: ['ash_drake'], env: { terrain: 'Plains', battlefield: 'Open' } });
  assert.strictEqual(total(g, {}, 0), 0); // 1 -2 -1 = -2 -> 0
});

test('Adapt ignores unfavored terrain', () => {
  const { g } = setup({ mine: ['wolf_runner'], theirs: ['ember_phoenix'], env: { terrain: 'Plains' } });
  assert.strictEqual(total(g, {}, 1), 4);
});

test('Predator, Swarm, Last Stand, Ambush, Counter', () => {
  const { g } = setup({ mine: ['hive_scout', 'wolf_runner'], theirs: ['ash_drake'], env: { terrain: 'Desert' }, alloc: [{}, { ash_drake: 1 }], hiddenBefore: [[1, 'ash_drake']] });
  // Ash Drake 5 +2 desert +1 supply +1 predator(scout small) = 9 (no ambush ability)
  assert.strictEqual(total(g, {}, 1), 9);
  // Hive scout 2 -2 desert = 0 ; wolf 3 -2 +1 counter = 2
  assert.strictEqual(total(g, {}, 0), 2);
  const s2 = setup({ mine: ['wolf_runner'], theirs: ['stone_sentinel'], env: { terrain: 'Forest' } });
  assert.strictEqual(total(s2.g, {}, 1), 6); // 4 + 2 last stand
  const s3 = setup({ mine: ['wolf_runner'], theirs: ['hive_soldier', 'sand_serpent'], env: { terrain: 'Plains' }, hiddenBefore: [[1, 'sand_serpent']] });
  // soldier 3+2 =5 (no swarm partner); serpent 4 +1 ambush = 5
  assert.strictEqual(total(s3.g, {}, 1), 10);
});

test('Decoy cancels; two Decoys cancel each other', () => {
  const { g, byDef } = setup({ mine: ['wolf_runner'], theirs: ['sand_serpent'] });
  const fx = g.resolveTactics([{ card: { id: 'decoy' } }, { card: { id: 'blood_rush' }, target: byDef(1, 'sand_serpent') }]);
  assert.deepStrictEqual(fx.cancelled, [false, true]);
  assert.strictEqual(total(g, fx, 1), 4);
  const fx2 = g.resolveTactics([{ card: { id: 'decoy' } }, { card: { id: 'decoy' } }]);
  assert.deepStrictEqual(fx2.cancelled, [true, true]);
});

test('Force Field blocks Smoke Powder; Confuse strips Force Field first', () => {
  const { g, byDef } = setup({ mine: ['ironback', 'moss_wisp'], theirs: ['sand_serpent'] });
  const iron = byDef(0, 'ironback');
  let fx = g.resolveTactics([{}, { card: { id: 'smoke_powder' }, target: iron }]);
  assert.strictEqual(total(g, fx, 0), 6 + 0); // ironback 4+2 plains; wisp 1-2 => 0
  // Opponent has no Confuse; simulate our own Confuse on serpent doesn't matter. Now test Confuse on Force Field:
  const s = setup({ mine: ['sand_serpent', 'moss_wisp'], theirs: ['ironback'] });
  const wisp = s.byDef(0, 'moss_wisp');
  const ib = s.byDef(1, 'ironback');
  fx = s.g.resolveTactics([{ card: { id: 'smoke_powder' }, target: ib, confuse: { [wisp]: ib } }, {}]);
  assert.strictEqual(total(s.g, fx, 1), 4); // 6 - 2
});

test('Sabotage removes supply bonus but not the pot', () => {
  const { g, byDef } = setup({ mine: ['wolf_runner'], theirs: ['sand_serpent'], alloc: [{}, { sand_serpent: 3 }] });
  g.s.enc.pot = 3;
  const fx = g.resolveTactics([{ card: { id: 'sabotage' }, target: byDef(1, 'sand_serpent') }, {}]);
  assert.strictEqual(total(g, fx, 1), 4 + 1); // 4 base +1 remaining supply
  assert.strictEqual(g.s.enc.pot, 3);
  // Counter still sees 1 supply
  assert.strictEqual(total(g, fx, 0), 3 + 1);
});

test('Harden ignores negative size & condition but not terrain', () => {
  const { g, byDef } = setup({ mine: ['ash_drake'], theirs: ['wolf_runner'], env: { terrain: 'Forest', battlefield: 'Narrow', condition: 'Storm' } });
  const d = byDef(0, 'ash_drake');
  const fx = g.resolveTactics([{ card: { id: 'harden' }, target: d }, {}]);
  assert.strictEqual(total(g, {}, 0), 2); // 5 -2 terrain -1 narrow -1 storm +1 predator
  assert.strictEqual(total(g, fx, 0), 4);
});

test('Full encounter flow: uncontested win, upkeep starvation, Regenerate', () => {
  const g = new OAK.Game({ seed: 3, controllers: ['human', 'human'] });
  g.setRoster(0, ['mire_stalker', 'ironback', 'moss_wisp', 'wolf_runner', 'hive_scout']);
  g.setRoster(1, ['ash_drake', 'sand_serpent', 'hive_soldier', 'stone_sentinel', 'ember_phoenix'], { skipValidation: true });
  g.startMatch();
  const r0 = g.player(0).roster;
  g.submit(0, { deploy: [r0[0]] });
  g.submit(1, { deploy: [] });
  assert.strictEqual(g.s.phase, 'encounterEnd');
  assert.strictEqual(g.player(0).vp, 1);
  assert.strictEqual(g.mon(r0[0]).revealed, false, 'uncontested winner stays hidden');
  // Round 2: both pass
  g.advance();
  g.submit(0, { deploy: [] }); g.submit(1, { deploy: [] });
  g.player(1).supplies = 3; // cannot feed 7 upkeep
  g.advance();
  assert.strictEqual(g.s.phase, 'upkeep');
  assert.deepStrictEqual(g.s.upkeep.short, [1]);
  const r1 = g.player(1).roster;
  g.submit(1, { feed: [r1[2], r1[3]] });
  assert.strictEqual(g.player(1).roster.length, 2);
  assert.strictEqual(g.player(1).supplies, 1);
});

test('Deathmatch with Regenerate survives for 2 supplies', () => {
  const g = new OAK.Game({ seed: 11, controllers: ['human', 'human'] });
  g.setRoster(0, ['mire_stalker', 'ironback', 'moss_wisp', 'wolf_runner', 'hive_scout']);
  g.setRoster(1, ['ash_drake', 'sand_serpent', 'hive_soldier', 'stone_sentinel', 'ember_phoenix'], { skipValidation: true });
  g.startMatch();
  const phoenix = g.player(1).roster[4];
  g.s.enc.cards.encounter = 'Deathmatch';
  g.s.enc.armyA = 0;
  g.submit(0, { deploy: [g.player(0).roster[1]] }); g.submit(1, { deploy: [phoenix] });
  g.submit(0, { alloc: {} }); g.submit(1, { alloc: {} });
  g.submit(0, {}); g.submit(1, {});
  assert.strictEqual(g.s.phase, 'tactics');
  g.submit(0, {}); g.submit(1, {});
  // force a 0 win by rigging target
  g.s.enc.target = 2;
  g.submit(0, { choice: 'fight' }); g.submit(1, { choice: 'fight' });
  assert.strictEqual(g.s.phase, 'consequence');
  const before = g.player(1).supplies;
  g.submit(0, { target: phoenix });
  assert.ok(g.mon(phoenix).alive);
  assert.strictEqual(g.player(1).supplies, before - 2);
});

test('AI view hides unrevealed identities', () => {
  const g = new OAK.Game({ seed: 5 });
  g.startConstructed(['mire_stalker', 'ironback', 'moss_wisp', 'wolf_runner', 'hive_scout']);
  const v = g.viewFor(1);
  assert.ok(v.opponent.roster.every((m) => m.defId === null));
  assert.deepStrictEqual(v.opponent.knownDefs, []);
  const s = JSON.stringify(v);
  assert.ok(!/mire_stalker|ironback|moss_wisp|wolf_runner|hive_scout/.test(s.replace(/"self":.*?"opponent"/s, '')), 'no leaked identity');
});

console.log(`\n${passed} tests passed`);
