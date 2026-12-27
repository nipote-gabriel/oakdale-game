/** npm run sim -- --games 5000 --players 4 --sets one [--seed 1] [--json] */
import { formatStats, runSim } from '../sim.js';

const args = process.argv.slice(2);
const opt = (name: string, def: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const games = Number(opt('games', '1000'));
const players = Number(opt('players', '4'));
const sets = opt('sets', 'one').split(',');
const seed = Number(opt('seed', '1'));
const t0 = Date.now();
const stats = runSim({ games, players, sets, seed });
if (args.includes('--json')) console.log(JSON.stringify(stats, null, 2));
else console.log(formatStats(stats));
console.log(`\n(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
