/** Bot-vs-bot games and the statistics the spec asks for. */
import type { Config } from './config.js';
import { botAct, randomTraits, type BotMemory, type BotTraits } from './bots.js';
import { applyActionInPlace, createGame, legalActions, playersToAct } from './engine.js';
import { makeRng } from './rng.js';
import type { GameEvent, GameState, PlayerId } from './types.js';
import { viewFor } from './view.js';
import type { CardSet } from '@olj/cards';

export interface SimOptions {
  games: number; players: number; sets: string[]; seed?: number;
  config?: Partial<Config>; exclude?: string[]; extraSets?: CardSet[];
  maxSteps?: number;
}

export interface GameResult { state: GameState; events: GameEvent[]; leaderAt4th: PlayerId[] | null; traits: Record<PlayerId, BotTraits> }

const DEAL_PHASES = new Set(['DEAL', 'LAST_SECOND_DEAL']);

export function playBotGame(o: Omit<SimOptions, 'games'>, seed: number, keepEvents = true): GameResult {
  const s = createGame({ players: o.players, seed, sets: o.sets, config: o.config, exclude: o.exclude, extraSets: o.extraSets });
  const rnd = makeRng(seed ^ 0x5bd1e995);
  const traits: Record<PlayerId, BotTraits> = {};
  const mem: Record<PlayerId, BotMemory> = {};
  for (const p of s.players) { traits[p.id] = randomTraits(rnd); mem[p.id] = {}; }
  const events: GameEvent[] = [];
  const total = () => s.bank + s.pot + s.players.reduce((t, p) => t + p.cash, 0);
  const money = total();
  let leaderAt4th: PlayerId[] | null = null;
  let steps = 0, dealPasses = 0;
  const limit = o.maxSteps ?? 50000;
  const push = (ev: GameEvent[]) => { if (keepEvents) for (const e of ev) events.push(e); else for (const e of ev) if (STAT_EVENTS.has(e.type)) events.push(e); };
  while (s.phase !== 'GAME_OVER') {
    if (++steps > limit) throw new Error(`Game ${seed} did not finish in ${limit} steps (phase ${s.phase})`);
    if (DEAL_PHASES.has(s.phase)) {
      const d = s.hunt!.deal!;
      if (dealPasses >= d.players.length * 2) { push(applyActionInPlace(s, { type: 'timeout' })); dealPasses = 0; continue; }
      const p = d.players[Math.floor(rnd() * d.players.length)];
      const legal = legalActions(s, p).filter((a) => a.type !== 'useResource');
      const a = botAct(viewFor(s, p), legal, s.cards, traits[p], rnd, mem[p]);
      dealPasses = a.type === 'pass' ? dealPasses + 1 : 0;
      push(applyActionInPlace(s, a));
    } else {
      dealPasses = 0;
      const who = playersToAct(s);
      if (!who.length) throw new Error(`Game ${seed} is stuck in ${s.phase}`);
      const p = who[0];
      const legal = legalActions(s, p);
      // A peek, when on offer, is usually worth taking before betting.
      const peek = legal.find((a) => a.type === 'useResource' && s.phase === 'BET');
      const a = peek && rnd() < 0.6 ? peek : botAct(viewFor(s, p), legal.filter((x) => x.type !== 'useResource' || ['SHOOTOUT_DICE', 'SHOOTOUT_DEFEND', 'BLAME_REACT'].includes(s.phase)), s.cards, traits[p], rnd, mem[p]);
      push(applyActionInPlace(s, a));
    }
    if (!leaderAt4th && s.escapes >= 4) {
      const cost = s.baseConfig.blameCost;
      const score = (id: PlayerId) => { const p = s.players.find((x) => x.id === id)!; return p.cash - cost * p.blame; };
      const best = Math.max(...s.players.map((p) => score(p.id)));
      leaderAt4th = s.players.filter((p) => score(p.id) === best).map((p) => p.id);
    }
    if (total() !== money) throw new Error(`Game ${seed}: money changed from ${money} to ${total()}`);
  }
  return { state: s, events, leaderAt4th, traits };
}

const STAT_EVENTS = new Set(['huntStart', 'monsterFlipped', 'huntersRevealed', 'reveal', 'caught', 'huntEnd', 'bust', 'gameOver', 'shootoutStart', 'shootoutEnd']);

export interface Stats {
  games: number; players: number;
  endings: Record<string, number>;
  avgHunts: number; avgBusts: number;
  outcomes: Record<string, number>;
  bySize: Record<string, { flips: number; catches: number }>;
  byClass: Record<string, { flips: number; catches: number }>;
  byMonster: Record<string, { flips: number; catches: number }>;
  byHunter: Record<string, { picks: number; wins: number }>;
  bySuit: Record<string, { picks: number; wins: number }>;
  flushRate: number;
  looseByHunt: number[];
  leaderAt4thWins: number; gamesReaching4th: number;
  seatWins: number[];
  /** Revealed totals by number of hunters scored: average sum and average Threat. */
  totalsByHunters: Record<number, { hunts: number; sum: number; threat: number }>;
  /** Shootouts by number of hunters who started them, and how many had a winner. */
  shootoutsBySize: Record<number, { count: number; winner: number }>;
}

export function runSim(o: SimOptions): Stats {
  const st: Stats = {
    games: o.games, players: o.players, endings: {}, avgHunts: 0, avgBusts: 0, outcomes: {},
    bySize: {}, byClass: {}, byMonster: {}, byHunter: {}, bySuit: {}, flushRate: 0, looseByHunt: [],
    leaderAt4thWins: 0, gamesReaching4th: 0, seatWins: Array(o.players).fill(0),
    totalsByHunters: {}, shootoutsBySize: {},
  };
  const looseSum: number[] = [], looseCount: number[] = [];
  let hands = 0, flushes = 0, hunts = 0, busts = 0;
  const base = o.seed ?? 1;
  for (let g = 0; g < o.games; g++) {
    const r = playBotGame(o, base + g * 7919, false);
    const s = r.state;
    st.endings[s.endReason!] = (st.endings[s.endReason!] ?? 0) + 1;
    hunts += s.huntsCompleted;
    const winners = new Set(s.winners);
    for (const w of s.winners) st.seatWins[s.players.find((p) => p.id === w)!.seat] += 1 / s.winners.length;
    if (r.leaderAt4th) { st.gamesReaching4th++; if (r.leaderAt4th.some((p) => winners.has(p))) st.leaderAt4thWins++; }
    let monster = '', shooters = 0;
    for (const e of r.events) {
      switch (e.type) {
        case 'huntStart': { const n = (e.hunt as number) - 1; looseSum[n] = (looseSum[n] ?? 0) + (e.loose as string[]).length; looseCount[n] = (looseCount[n] ?? 0) + 1; break; }
        case 'monsterFlipped': {
          monster = e.monster as string;
          const m = s.cards.monsters[monster];
          for (const [tab, k] of [[st.byMonster, m.name], [st.bySize, m.size], [st.byClass, m.class]] as const) (tab[k] ??= { flips: 0, catches: 0 }).flips++;
          break;
        }
        case 'caught': {
          const m = s.cards.monsters[e.monster as string];
          for (const [tab, k] of [[st.byMonster, m.name], [st.bySize, m.size], [st.byClass, m.class]] as const) tab[k].catches++;
          break;
        }
        case 'huntersRevealed':
          for (const [p, hid] of Object.entries(e.picks as Record<string, string>)) {
            const hc = s.cards.hunters[hid];
            const win = winners.has(p) ? 1 / winners.size : 0;
            (st.byHunter[hc.name] ??= { picks: 0, wins: 0 }).picks++; st.byHunter[hc.name].wins += win;
            (st.bySuit[hc.suit] ??= { picks: 0, wins: 0 }).picks++; st.bySuit[hc.suit].wins += win;
          }
          break;
        case 'reveal': {
          for (const t of e.totals as { isFlush: boolean }[]) { hands++; if (t.isFlush) flushes++; }
          const n = (e.participants as string[]).length;
          const row = (st.totalsByHunters[n] ??= { hunts: 0, sum: 0, threat: 0 });
          row.hunts++; row.sum += e.sum as number; row.threat += e.threat as number;
          break;
        }
        case 'shootoutStart': shooters = (e.players as string[]).length; break;
        case 'shootoutEnd': { const row = (st.shootoutsBySize[shooters] ??= { count: 0, winner: 0 }); row.count++; if (e.winner) row.winner++; break; }
        case 'huntEnd': st.outcomes[e.outcome as string] = (st.outcomes[e.outcome as string] ?? 0) + 1; break;
        case 'bust': busts++; break;
      }
    }
  }
  st.avgHunts = hunts / o.games;
  st.avgBusts = busts / o.games;
  st.flushRate = hands ? flushes / hands : 0;
  st.looseByHunt = looseSum.map((v, i) => v / looseCount[i]);
  return st;
}

// ---------------------------------------------------------------- printing

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : '—');

export function formatStats(st: Stats): string {
  const out: string[] = [];
  const totalHunts = Object.values(st.outcomes).reduce((a, b) => a + b, 0);
  out.push(`${st.games} games, ${st.players} players`);
  out.push('');
  out.push('How games end');
  for (const k of ['retire', 'collapse', 'exhausted']) if (st.endings[k]) out.push(`  ${k.padEnd(12)} ${pct(st.endings[k], st.games)}`);
  out.push(`  average hunts per game  ${st.avgHunts.toFixed(1)}`);
  out.push(`  average busts per player  ${(st.avgBusts / st.players).toFixed(2)}  (${st.avgBusts.toFixed(1)} per game)`);
  out.push('');
  out.push('Hunt outcomes');
  const names: Record<string, string> = { catch: 'catch', fellShort: 'fell short', shootoutWinner: 'shootout, winner', shootoutNoWinner: 'shootout, no winner', soloCatch: 'solo, caught', soloEscape: 'solo, escaped' };
  for (const k of Object.keys(names)) out.push(`  ${names[k].padEnd(20)} ${pct(st.outcomes[k] ?? 0, totalHunts)}`);
  const table = (title: string, tab: Record<string, { flips: number; catches: number }>, order?: string[]) => {
    out.push(''); out.push(title);
    for (const k of order ?? Object.keys(tab).sort((a, b) => tab[b].catches / tab[b].flips - tab[a].catches / tab[a].flips)) {
      if (tab[k]) out.push(`  ${k.padEnd(22)} ${pct(tab[k].catches, tab[k].flips).padStart(6)}  (${tab[k].flips} hunts)`);
    }
  };
  table('Catch rate by size', st.bySize, ['small', 'standard', 'big', 'boss']);
  table('Catch rate by class', st.byClass, ['machine', 'beast', 'program', 'freak']);
  table('Catch rate by monster', st.byMonster);
  const fair = 1 / st.players;
  const wins = (title: string, tab: Record<string, { picks: number; wins: number }>) => {
    out.push(''); out.push(`${title} (share of picks by the game's winner; even is ${pct(fair, 1)})`);
    for (const k of Object.keys(tab).sort((a, b) => tab[b].wins / tab[b].picks - tab[a].wins / tab[a].picks)) out.push(`  ${k.padEnd(22)} ${pct(tab[k].wins, tab[k].picks).padStart(6)}  (${tab[k].picks} picks)`);
  };
  wins('Win rate by hunter', st.byHunter);
  wins('Win rate by suit', st.bySuit);
  out.push('');
  out.push(`Flush frequency        ${pct(st.flushRate, 1)} of revealed hands`);
  out.push(`Loose effects by hunt  ${st.looseByHunt.slice(0, 16).map((v, i) => `${i + 1}:${v.toFixed(1)}`).join('  ')}`);
  out.push(`Leader at 4th escape wins  ${pct(st.leaderAt4thWins, st.gamesReaching4th)} (${st.gamesReaching4th} games reached a 4th escape)`);
  out.push('');
  out.push('Revealed totals by hunters scored (average total vs average Threat)');
  for (const [n, r] of Object.entries(st.totalsByHunters)) out.push(`  ${n} hunter${n === '1' ? ' ' : 's'}  total ${(r.sum / r.hunts).toFixed(1).padStart(5)}   Threat ${(r.threat / r.hunts).toFixed(1).padStart(5)}   (${r.hunts} reveals)`);
  out.push('Shootouts with a winner, by hunters at the start');
  for (const [n, r] of Object.entries(st.shootoutsBySize)) out.push(`  ${n} hunters  ${pct(r.winner, r.count).padStart(6)}  (${r.count} shootouts)`);
  out.push(`Wins by seat           ${st.seatWins.map((w, i) => `seat ${i + 1}: ${pct(w, st.games)}`).join('  ')}`);
  return out.join('\n');
}
