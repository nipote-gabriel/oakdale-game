// Headless AI-vs-AI simulation: plays many full matches to catch rule bugs
// and to give rough balance numbers. Usage: node tests/simulate.js [games]
const OAK = require('../js/ai.js') && globalThis.OAK;
const N = +process.argv[2] || 200;
const pers = ['aggressive', 'conservative', 'deceptive'];
const stats = { wins: {}, games: {}, draws: 0, fights: 0, retreats: 0, encounters: 0, uncontested: 0, eliminated: 0, starved: 0, turns: 0 };
for (let g = 0; g < N; g++) {
  const p0 = pers[g % 3], p1 = pers[Math.floor(g / 3) % 3];
  const game = new OAK.Game({ seed: 1000 + g, mode: g % 2 ? 'draft' : 'constructed', controllers: ['ai', 'ai'], personality0: p0, personality: p1 });
  if (game.s.mode === 'draft') game.startDraft(); else game.startConstructed();
  let guard = 0;
  while (game.s.phase !== 'gameOver' && guard++ < 500) {
    if (['encounterEnd', 'upkeepDone'].includes(game.s.phase)) {
      const e = game.s.enc;
      if (game.s.phase === 'encounterEnd') {
        stats.encounters++;
        if (e.bothFought) stats.fights++;
        if (e.sides.some((s) => s.decision === 'retreat')) stats.retreats++;
        if (e.sides.some((s) => s.passed)) stats.uncontested++;
      }
      game.advance();
    } else throw new Error('stuck in ' + game.s.phase);
  }
  // Invariants
  for (const pl of game.s.players) {
    if (pl.supplies < 0) throw new Error('negative supplies seed ' + game.s.seed);
    for (const u of pl.roster) if (!game.mon(u).alive || game.mon(u).owner !== pl.id) throw new Error('roster corrupt');
  }
  const w = game.s.winner;
  const key = (i) => (i === 0 ? p0 : p1);
  stats.games[p0] = (stats.games[p0] || 0) + 1; stats.games[p1] = (stats.games[p1] || 0) + 1;
  if (w === 'draw') stats.draws++; else stats.wins[key(w)] = (stats.wins[key(w)] || 0) + 1;
  if (game.s.players.some((p) => !p.roster.length)) stats.eliminated++;
  stats.starved += game.s.log.filter((l) => /starved/.test(l.text)).length;
}
console.log(JSON.stringify(stats, null, 1));
console.log('fight rate', (stats.fights / stats.encounters).toFixed(2), 'retreat-ended', (stats.retreats / stats.encounters).toFixed(2));
