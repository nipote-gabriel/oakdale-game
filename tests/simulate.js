// AI-vs-AI matches: checks invariants and prints rough stats.
// Usage: node tests/simulate.js [games]
require('../js/ai.js');
const OAK = globalThis.OAK;
const N = +process.argv[2] || 300;
const pers = ['aggressive', 'cautious', 'tricky'];
const st = { wins: {}, draws: 0, hands: 0, showdowns: 0, folds: 0, blindedOut: 0, armyWiped: 0, maxHands: 0 };
for (let g = 0; g < N; g++) {
  const p0 = pers[g % 3], p1 = pers[Math.floor(g / 3) % 3];
  const game = new OAK.Game({ seed: 500 + g, controllers: ['ai', 'ai'], personality0: p0, personality: p1 });
  game.start();
  // At the end of each hand the pot has been paid out: only chips remain.
  const total = () => game.s.players.reduce((s, p) => s + p.chips, 0);
  const start = 2 * OAK.CONFIG.startingSupplies;
  let guard = 0;
  while (game.s.phase !== 'gameOver') {
    if (game.s.phase !== 'handEnd') throw new Error(`stuck in ${game.s.phase} seed ${game.s.seed}`);
    if (total() !== start) throw new Error(`supplies not conserved seed ${game.s.seed}: ${total()} vs ${start}`);
    if (game.s.players.some((p) => p.chips < 0)) throw new Error('negative supplies');
    game.advance();
    if (++guard > 400) throw new Error('game too long');
  }
  st.hands += game.s.handNo; st.maxHands = Math.max(st.maxHands, game.s.handNo);
  st.showdowns += game.s.history.filter((h) => h.folded == null).length;
  st.folds += game.s.history.filter((h) => h.folded != null).length;
  if (/blinded/.test(game.s.endReason)) st.blindedOut++; else if (/monsters/.test(game.s.endReason)) st.armyWiped++;
  const w = game.s.winner;
  if (w === 'draw') st.draws++; else { const k = w === 0 ? p0 : p1; st.wins[k] = (st.wins[k] || 0) + 1; }
}
console.log(st);
console.log('avg hands', (st.hands / N).toFixed(1), '· showdown share', (st.showdowns / st.hands).toFixed(2));
