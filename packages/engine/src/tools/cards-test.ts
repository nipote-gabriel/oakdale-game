/** npm run cards:test -- --id one.monster.raccoon [--games 2000] [--players 4]
 *  Plays games with and without one card and reports what changed. */
import { buildCatalog } from '../catalog.js';
import { runSim, type Stats } from '../sim.js';

const args = process.argv.slice(2);
const opt = (name: string, def: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const id = opt('id', '');
const games = Number(opt('games', '2000'));
const players = Number(opt('players', '4'));
const sets = opt('sets', 'one').split(',');
const cat = buildCatalog(sets);
const all = { ...cat.gear, ...cat.hunters, ...cat.monsters, ...cat.traits, ...cat.resources } as Record<string, { name?: string }>;
if (!id || !all[id]) { console.error(`Unknown card id "${id}". Example: --id one.monster.raccoon`); process.exit(1); }
const name = all[id].name ?? id;
console.log(`Testing ${name} (${id}): ${games} games with it, ${games} without, ${players} players\n`);
const withIt = runSim({ games, players, sets, seed: 11 });
const without = runSim({ games, players, sets, seed: 11, exclude: [id] });

const totalOut = (s: Stats) => Object.values(s.outcomes).reduce((a, b) => a + b, 0);
const share = (s: Stats, k: string) => (s.outcomes[k] ?? 0) / totalOut(s);
const rows: [string, (s: Stats) => number, 'pct' | 'num'][] = [
  ['Retire endings', (s) => (s.endings.retire ?? 0) / s.games, 'pct'],
  ['Collapse endings', (s) => (s.endings.collapse ?? 0) / s.games, 'pct'],
  ['Average hunts', (s) => s.avgHunts, 'num'],
  ['Average busts', (s) => s.avgBusts, 'num'],
  ['Catches', (s) => share(s, 'catch'), 'pct'],
  ['Fell short', (s) => share(s, 'fellShort'), 'pct'],
  ['Shootout, winner', (s) => share(s, 'shootoutWinner'), 'pct'],
  ['Shootout, no winner', (s) => share(s, 'shootoutNoWinner'), 'pct'],
  ['Solo', (s) => share(s, 'soloCatch') + share(s, 'soloEscape'), 'pct'],
  ['Flush frequency', (s) => s.flushRate, 'pct'],
];
const fmt = (v: number, k: 'pct' | 'num') => (k === 'pct' ? `${(v * 100).toFixed(1)}%` : v.toFixed(2));
console.log(`${''.padEnd(22)}${'with'.padStart(9)}${'without'.padStart(10)}${'change'.padStart(10)}`);
for (const [label, f, k] of rows) {
  const a = f(withIt), b = f(without);
  const d = k === 'pct' ? `${((a - b) * 100 >= 0 ? '+' : '')}${((a - b) * 100).toFixed(1)}` : `${a - b >= 0 ? '+' : ''}${(a - b).toFixed(2)}`;
  console.log(`${label.padEnd(22)}${fmt(a, k).padStart(9)}${fmt(b, k).padStart(10)}${d.padStart(10)}`);
}
const m = withIt.byMonster[name];
if (m) console.log(`\n${name}: caught ${((100 * m.catches) / m.flips).toFixed(1)}% of ${m.flips} hunts`);
const h = withIt.byHunter[name];
if (h) console.log(`\n${name}: win rate when picked ${((100 * h.wins) / h.picks).toFixed(1)}% (even is ${(100 / players).toFixed(1)}%), ${h.picks} picks`);
