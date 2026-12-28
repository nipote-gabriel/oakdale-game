import { bidLimit, hunterOf } from './engine.js';
import { bountyOf, scoreHand, threatOf, type Score } from './scoring.js';
import type { GameState, Phase } from './types.js';

export interface PlayerView {
  me: string; phase: Phase; huntNo: number; hunts: number; round: number;
  pot: number; topBid: number; limit: number; config: GameState['config'];
  monster: string | null; traits: string[];
  threat: number | null; bounty: number | null;
  players: { id: string; name: string; cash: number; out: boolean; folded: boolean; put: number; pending: boolean; bid: number | null; hunter: string | null }[];
  myOffered: string[]; myHunter: string | null; peek: string | null;
  myHand: string[]; myScore: Score | null; myBid: number | null; myChoice: string | null;
  owe: number;
  winners: string[];
}

/** Everything one player may see. Other hands and secret bids stay hidden. */
export function viewFor(s: GameState, me: string): PlayerView {
  const p = s.players.find((x) => x.id === me)!;
  const m = s.monster ? s.cards.monsters[s.monster] : null;
  const traits = s.traits.map((t) => s.cards.traits[t]);
  const playersIn = s.players.filter((x) => !x.out && !x.folded).length;
  const bidsOpen = s.phase !== 'BID' && s.phase !== 'PICK';
  return {
    me, phase: s.phase, huntNo: s.huntNo, hunts: s.hunts, round: s.round,
    pot: s.pot, topBid: s.topBid, limit: s.phase === 'GAME_OVER' ? 0 : bidLimit(s), config: s.config,
    monster: s.monster, traits: [...s.traits],
    threat: m ? threatOf(m, traits, playersIn) : null, bounty: m ? bountyOf(m, traits) : null,
    players: s.players.map((x) => ({ id: x.id, name: x.name, cash: x.cash, out: x.out, folded: x.folded, put: x.put, pending: x.pending, bid: bidsOpen || x.id === me ? x.bid : null, hunter: s.phase !== 'PICK' || x.id === me ? x.hunter : null })),
    myOffered: s.phase === 'PICK' ? [...p.offered] : [], myHunter: p.hunter,
    peek: (s.phase === 'BID' || s.phase === 'MATCH') && s.traits.length < 2 && hunterOf(s, p)?.ability.some((e) => e.do === 'peekTrait') ? s.decks.traits[1 - s.traits.length] ?? null : null,
    myHand: [...p.hand],
    myScore: m && p.hand.length && !p.out ? scoreHand(p.hand.map((g) => s.cards.gear[g]), m, traits, s.config, hunterOf(s, p)) : null,
    myBid: p.bid, myChoice: p.choice,
    owe: s.phase === 'MATCH' && p.pending ? s.topBid - (p.bid ?? 0) : 0,
    winners: [...s.winners],
  };
}
