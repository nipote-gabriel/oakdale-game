import { scoreHunt, type GameState, type PlayerId } from '../src/index.js';
import { game, gear, hunter, monster as M, trait as T } from './helpers.js';

/** Score the players in the current hunt. */
export function score(s: GameState, players: PlayerId[]) { return scoreHunt(s, players); }

/** Score a made-up hand: monster, face-up traits, hunters and played gear. */
score.of = (o: { monster: string; traits: string[]; picks: Record<PlayerId, string>; played: Record<PlayerId, string[]>; loose?: string[]; players?: number }) => {
  const s = game({ players: o.players ?? 3, loose: o.loose?.map(M) });
  const h = s.hunt!;
  h.monster = o.monster.includes('.') ? o.monster : M(o.monster);
  h.traits = o.traits.map((t) => ({ id: t.includes('.') ? t : T(t), faceUp: true }));
  h.picks = Object.fromEntries(Object.entries(o.picks).map(([p, id]) => [p, hunter(id)]));
  h.played = { ...o.played };
  return scoreHunt(s, Object.keys(o.picks));
};
void gear;
