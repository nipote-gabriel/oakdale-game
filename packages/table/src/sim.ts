import { apply, createGame, rand, toAct, view, type Ev } from './engine';
import { botAct, makeBot } from './bots';

/** Plays a game with bots only. */
export function botGame(seed: number, n: number, onEv?: (e: Ev[]) => void) {
  const { state: s, events } = createGame(seed, Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Bot ${i + 1}` })));
  onEv?.(events);
  const r = () => rand(s);
  const bots = Object.fromEntries(s.players.map((p) => [p.id, makeBot(r)]));
  for (let guard = 0; s.phase !== 'OVER'; guard++) {
    if (guard > 5000) throw new Error('game did not finish');
    for (const id of toAct(s)) {
      if ((s.phase as string) === 'OVER' || !toAct(s).includes(id)) continue;
      const ev = apply(s, botAct(view(s, id), bots[id], r));
      onEv?.(ev);
    }
  }
  return s;
}
