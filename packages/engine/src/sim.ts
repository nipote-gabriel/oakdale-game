import { applyActionInPlace, createGame, legalActions, playersToAct } from './engine.js';
import { botAct, randomTraits, type BotTraits } from './bots.js';
import { makeRng } from './rng.js';
import { viewFor } from './view.js';
import type { GameEvent, GameState } from './types.js';

export interface SimStats {
  games: number; players: number; hands: number;
  caught: Record<string, [number, number]>; lastOneIn: number; escapes: number; ties: number;
  potTotal: number; bidsSeen: number; bidsNonzero: number; folds: number;
  traitDecides: Record<string, number>; traitSeen: Record<string, number>;
  seatWins: number[]; endedEarly: number; busts: number; avgHands: number;
  hunterPicked: Record<string, number>; hunterWins: Record<string, number>; hunterOffered: Record<string, number>;
}

export function playBotGame(seed: number, players: number, onEvents?: (e: GameEvent[], s: GameState) => void) {
  const rnd = makeRng(seed ^ 0x5bd1e995);
  const ids = Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `Bot ${i + 1}` }));
  const traits: Record<string, BotTraits> = Object.fromEntries(ids.map((p) => [p.id, randomTraits(rnd)]));
  const { state: s, events } = createGame({ seed, players: ids });
  onEvents?.(events, s);
  let guard = 0;
  while ((s.phase as string) !== 'GAME_OVER') {
    if (++guard > 10000) throw new Error('game did not finish');
    for (const id of playersToAct(s)) {
      if ((s.phase as string) === 'GAME_OVER') break;
      const legal = legalActions(s, id);
      if (!legal.length) continue;
      const a = botAct(viewFor(s, id), legal, s.cards, rnd, traits[id]);
      const ev = applyActionInPlace(s, a);
      onEvents?.(ev, s);
    }
  }
  return s;
}

export function runSim(games: number, players: number, seed = 1): SimStats {
  const st: SimStats = { games, players, hands: 0, caught: {}, lastOneIn: 0, escapes: 0, ties: 0, potTotal: 0, bidsSeen: 0, bidsNonzero: 0, folds: 0, traitDecides: {}, traitSeen: {}, seatWins: Array(players).fill(0), endedEarly: 0, busts: 0, avgHands: 0, hunterPicked: {}, hunterWins: {}, hunterOffered: {} };
  for (let g = 0; g < games; g++) {
    let traitsNow: string[] = [];
    const s = playBotGame(seed + g * 7919, players, (evs, state) => {
      for (const e of evs) {
        if (e.type === 'handStart') traitsNow = [];
        if (e.type === 'traitFlipped') traitsNow.push(e.trait as string);
        if (e.type === 'bidsRevealed') for (const b of Object.values(e.bids as Record<string, number>)) { st.bidsSeen++; if (b > 0) st.bidsNonzero++; }
        if (e.type === 'choicesRevealed') for (const c of Object.values(e.choices as Record<string, string>)) if (c === 'fold') st.folds++;
        if (e.type === 'busted') st.busts++;
        if (e.type === 'lastOneIn' || e.type === 'showdown') {
          st.hands++;
          const size = state.cards.monsters[e.monster as string].size;
          const c = (st.caught[size] ??= [0, 0]);
          c[1]++;
          st.potTotal += e.pot as number;
          if (e.type === 'lastOneIn') { st.lastOneIn++; c[0]++; }
          else {
            for (const t of traitsNow) st.traitSeen[t] = (st.traitSeen[t] ?? 0) + 1;
            if (e.caught) {
              c[0]++;
              if ((e.winners as string[]).length > 1) st.ties++;
              // a trait decides the hand if removing its effect changes who wins
              const sc = e.scores as Record<string, { total: number; cards: { notes: string[] }[]; bonuses: { label: string }[] }>;
              for (const t of traitsNow) {
                const name = state.cards.traits[t].name;
                const touched = Object.values(sc).some((x) => x.bonuses.some((b) => b.label === name) || x.cards.some((cd) => cd.notes.some((n) => n.startsWith(name))));
                if (touched) st.traitDecides[t] = (st.traitDecides[t] ?? 0) + 1;
              }
            } else st.escapes++;
          }
        }
      }
    });
    if (s.huntNo < s.hunts) st.endedEarly++;
    st.avgHands += s.huntNo;
    for (const w of s.winners) st.seatWins[Number(w.slice(1)) - 1] += 1 / s.winners.length;
    for (const p of s.players) {
      for (const o of p.offered) st.hunterOffered[o] = (st.hunterOffered[o] ?? 0) + 1;
      st.hunterPicked[p.hunter!] = (st.hunterPicked[p.hunter!] ?? 0) + 1;
      if (s.winners.includes(p.id)) st.hunterWins[p.hunter!] = (st.hunterWins[p.hunter!] ?? 0) + 1 / s.winners.length;
    }
  }
  st.avgHands /= games;
  return st;
}

export function formatStats(st: SimStats, cards: GameState['cards']) {
  const pct = (a: number, b: number) => `${b ? ((100 * a) / b).toFixed(1) : '0.0'}%`;
  const lines = [
    `${st.games} games, ${st.players} players, ${st.hands} hands (${st.avgHands.toFixed(1)} hunts a game; ${pct(st.endedEarly, st.games)} ended early with one player left)`,
    '',
    'Monsters caught, by size:',
    ...['small', 'standard', 'big', 'boss'].map((z) => `  ${z.padEnd(9)} ${pct(st.caught[z]?.[0] ?? 0, st.caught[z]?.[1] ?? 0)} of ${st.caught[z]?.[1] ?? 0}`),
    `Escaped at the showdown: ${pct(st.escapes, st.hands)} of hands`,
    `Decided by last one in: ${pct(st.lastOneIn, st.hands)} of hands`,
    `Split by a tie: ${pct(st.ties, st.hands)} of hands`,
    `Average pot at the end of a hand: $${(st.potTotal / Math.max(1, st.hands)).toFixed(0)}`,
    `Secret bids above $0: ${pct(st.bidsNonzero, st.bidsSeen)}; folds per hand: ${(st.folds / Math.max(1, st.hands)).toFixed(2)}`,
    `Players busted out per game: ${(st.busts / st.games).toFixed(2)}`,
    '',
    'Traits that changed a score in a caught showdown (share of showdowns where it was face up):',
    ...Object.keys(cards.traits).map((t) => `  ${cards.traits[t].name.padEnd(13)} ${cards.traits[t].effects.every((e) => ['threat', 'threatPerPlayer', 'bountyTimes'].includes(e.do)) ? 'changes the Threat or bounty, not scores' : pct(st.traitDecides[t] ?? 0, st.traitSeen[t] ?? 0)}`),
    '',
    `Hunters (fair win rate is ${pct(1, st.players)}): win rate when picked, and how often picked when offered`,
    ...Object.keys(cards.hunters).sort((a, b) => (st.hunterWins[b] ?? 0) / (st.hunterPicked[b] || 1) - (st.hunterWins[a] ?? 0) / (st.hunterPicked[a] || 1))
      .map((h) => `  ${cards.hunters[h].name.padEnd(18)} P${cards.hunters[h].power}  wins ${pct(st.hunterWins[h] ?? 0, st.hunterPicked[h] ?? 0).padStart(6)}  picked ${pct(st.hunterPicked[h] ?? 0, st.hunterOffered[h] ?? 0)}`),
    '',
    'Wins by seat: ' + st.seatWins.map((w, i) => `seat ${i + 1} ${pct(w, st.games)}`).join(', '),
  ];
  return lines.join('\n');
}
