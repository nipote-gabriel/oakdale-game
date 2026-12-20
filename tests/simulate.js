// All-AI games: checks invariants and prints rough stats.
// Usage: node tests/simulate.js [games] [players]
require('../js/ai.js');
const OAK = globalThis.OAK;
const N = +process.argv[2] || 100, players = +process.argv[3] || 4;
const st = { cypher: 0, lastStanding: 0, timeout: 0, none: 0, rounds: 0, kinds: {}, maxRounds: 0, byPers: {} };
for (let g = 0; g < N; g++) {
  const game = new OAK.Game({ seed: 900 + g, players, controllers: ['ai', 'ai', 'ai', 'ai'] });
  const total0 = game.s.players.reduce((s, p) => s + p.mana, 0);
  game.start();
  let guard = 0;
  while (game.s.phase !== 'gameOver') {
    if (game.s.phase !== 'roundEnd') throw new Error(`stuck in ${game.s.phase} seed ${game.s.seed}`);
    const total = game.s.players.reduce((s, p) => s + p.mana, 0) + game.s.bank;
    if (total !== total0) throw new Error(`mana not conserved: ${total} vs ${total0} (seed ${game.s.seed} round ${game.s.round})`);
    if (game.s.players.some((p) => p.mana < 0)) throw new Error('negative mana');
    st.kinds[game.s.r.result.kind] = (st.kinds[game.s.r.result.kind] || 0) + 1;
    game.advance();
    if (++guard > 500) throw new Error('too long');
  }
  st.rounds += game.s.round; st.maxRounds = Math.max(st.maxRounds, game.s.round);
  if (/cypher/.test(game.s.endReason)) st.cypher++;
  else if (/last kingdom/.test(game.s.endReason)) st.lastStanding++;
  else if (/closest/.test(game.s.endReason)) st.timeout++;
  else st.none++;
  if (typeof game.s.winner === 'number') { const k = game.player(game.s.winner).personality; st.byPers[k] = (st.byPers[k] || 0) + 1; }
}
console.log(st);
console.log('avg rounds', (st.rounds / N).toFixed(1));
