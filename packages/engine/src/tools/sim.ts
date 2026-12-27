import { buildCatalog, formatStats, runSim } from '../index.js';
const arg = (k: string, d: number) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? Number(process.argv[i + 1]) : d; };
const games = arg('games', 2000), players = arg('players', 4), seed = arg('seed', 1);
console.log(formatStats(runSim(games, players, seed), buildCatalog(['one'])));
