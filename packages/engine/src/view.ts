/**
 * viewFor: everything one player may know, and nothing more.
 * Removed: other players' gear and pending picks or choices, deck order, the
 * seed and RNG state, face-down traits the player hasn't peeked at, and a
 * hidden Threat. The next monster's size is public.
 */
import type { Config } from './config.js';
import { activeLoose, effectiveConfig, sources } from './effects.js';
import { currentPurse } from './engine.js';
import type { GameState, Phase, PlayerId, ResourceInstance } from './types.js';

export interface PlayerView {
  me: PlayerId;
  phase: Phase;
  huntNo: number;
  dealer: PlayerId;
  config: Config;
  bank: number;
  pot: number;
  purse: number;
  escapes: number;
  loose: { id: string; name: string; text: string }[];
  market: { uid: string; card: string }[];
  nextMonsterSize: string | null;
  decks: { monsters: number; hunters: number; traits: number; gear: number; resources: number };
  players: {
    id: PlayerId; name: string; seat: number; cash: number; blame: number; busts: number;
    crew: string[]; resources: ResourceInstance[];
    inHunt: boolean; bailed: boolean; allIn: boolean; roundBet: number;
    hunter: string | null; playedCount: number; revealedGear: string[];
    hasActed: boolean;
  }[];
  setupDealt: string[] | null;
  hunt: null | {
    monster: { id: string; name: string; class: string; size: string; threat: number | null; bounty: number; abilityText: string };
    traits: ({ index: number; id: string; faceUp: boolean } | { index: number; id: null; faceUp: false })[];
    round: number; currentBet: number; raisesThisRound: number; raisesThisHunt: number; toAct: PlayerId | null;
    myHand: string[]; myPlayed: string[]; myPick: string | null;
    deal: null | { kind: string; players: PlayerId[]; proposal: Record<PlayerId, number> | null; proposer: PlayerId | null; accepted: PlayerId[]; proposals: number; limit: number | null };
    agreed: { shares: Record<PlayerId, number>; players: PlayerId[] } | null;
    shootout: null | {
      roll: number; standing: PlayerId[]; dealPlayers: PlayerId[]; dead: PlayerId[]; left: Record<PlayerId, unknown>;
      myChoice: { stay: boolean; target: PlayerId | null } | null; choicesRevealed: Record<PlayerId, { stay: boolean; target: PlayerId | null }> | null;
      dice: Record<PlayerId, number[]>; totals: Record<PlayerId, number>; hits: Record<PlayerId, PlayerId[]>; blocks: Record<PlayerId, number>;
      weapon: PlayerId[]; winner: PlayerId | null; takeFrom: PlayerId[]; startCash: Record<PlayerId, number>; calledOffBy: PlayerId | null;
    };
    blame: null | { candidate: PlayerId | null; voters: PlayerId[]; myVote: PlayerId | null };
    outcome: string | null;
  };
  between: null | { current: PlayerId | null };
  winners: PlayerId[];
  endReason: string | null;
}

export function viewFor(s: GameState, me: PlayerId): PlayerView {
  const h = s.hunt;
  const cfg = effectiveConfig(s);
  const so = h?.shootout ?? null;
  const reveal = s.phase === 'REVEAL' || s.phase === 'SOLO_REVEAL' || !!h?.outcome;
  const hidden = h ? sources(s, 'always', { traits: 'none' }).some((x) => x.kind === 'monster' && x.e.do === 'hideInfo' && x.e.what === 'threat') : false;
  const peeks = h?.peeks[me] ?? [];
  const pendingActed = (p: PlayerId) => {
    if (s.phase === 'SETUP') return p in s.pendingSetup;
    if (!h) return false;
    if (s.phase === 'CHOOSE_HUNTER' || s.phase === 'PLAY_GEAR') return p in h.pending;
    if (s.phase === 'SHOOTOUT_CHOICE') return !!so && p in so.choices;
    if (s.phase === 'BLAME') return !!h.blame && p in h.blame.votes;
    return false;
  };
  const m = h ? s.cards.monsters[h.monster] : null;
  return {
    me, phase: s.phase, huntNo: s.huntNo, dealer: s.players[s.dealer].id, config: cfg,
    bank: s.bank, pot: s.pot, purse: currentPurse(s), escapes: s.escapes,
    loose: activeLoose(s).map((l) => ({ id: l.id, name: s.cards.monsters[l.id].name, text: s.cards.monsters[l.id].looseText })),
    market: s.decks.market.map((r) => ({ uid: r.uid, card: r.card })),
    nextMonsterSize: (s.decks.monsters[0] && s.cards.monsters[s.decks.monsters[0]].size) ?? null,
    decks: { monsters: s.decks.monsters.length, hunters: s.decks.hunters.length, traits: s.decks.traits.length, gear: s.decks.gear.length, resources: s.decks.resources.length },
    players: s.players.map((p) => ({
      id: p.id, name: p.name, seat: p.seat, cash: p.cash, blame: p.blame, busts: p.busts,
      crew: [...p.crew], resources: p.resources.map((r) => ({ ...r })),
      inHunt: !!h?.inIds.includes(p.id), bailed: !!h?.bailed.includes(p.id), allIn: !!h?.allIn.includes(p.id), roundBet: h?.roundBets[p.id] ?? 0,
      hunter: h && Object.keys(h.picks).length ? h.picks[p.id] ?? null : null,
      playedCount: h?.played[p.id]?.length ?? 0,
      revealedGear: reveal && h?.played[p.id] && (h.agreed?.players.includes(p.id) || h.inIds.length === 1) ? [...h.played[p.id]] : [...(so?.revealed[p.id] ?? [])],
      hasActed: pendingActed(p.id),
    })),
    setupDealt: s.phase === 'SETUP' ? s.setupDealt[me] ?? null : null,
    hunt: h && m ? {
      monster: { id: m.id, name: m.name, class: m.class, size: m.size, threat: hidden && !reveal ? null : m.threat, bounty: m.bounty, abilityText: m.abilityText },
      traits: h.traits.map((t, i) => (t.faceUp || peeks.includes(i + 1) ? { index: i + 1, id: t.id, faceUp: t.faceUp } : { index: i + 1, id: null, faceUp: false as const })),
      round: h.round, currentBet: h.currentBet, raisesThisRound: h.raisesThisRound, raisesThisHunt: h.raisesThisHunt, toAct: h.toAct,
      myHand: [...(h.hands[me] ?? [])], myPlayed: [...(h.played[me] ?? [])],
      myPick: (h.picks[me] ?? (h.pending[me] as string | undefined)) ?? null,
      deal: h.deal ? { kind: h.deal.kind, players: [...h.deal.players], proposal: h.deal.proposal && { ...h.deal.proposal }, proposer: h.deal.proposer, accepted: [...h.deal.accepted], proposals: h.deal.proposals, limit: Number.isFinite(h.deal.limit) ? h.deal.limit : null } : null,
      agreed: h.agreed ? { shares: { ...h.agreed.shares }, players: [...h.agreed.players] } : null,
      shootout: so ? {
        roll: so.roll, standing: [...so.standing], dealPlayers: [...so.dealPlayers], dead: [...so.dead], left: { ...so.left },
        myChoice: so.choices[me] ? { stay: so.choices[me].stay, target: so.choices[me].target } : null,
        // Choices are revealed together: only once the roll has been made.
        choicesRevealed: s.phase === 'SHOOTOUT_CHOICE' ? null : Object.fromEntries(Object.entries(so.choices).map(([k, v]) => [k, { stay: v.stay, target: v.target }])),
        dice: { ...so.dice }, totals: { ...so.totals }, hits: { ...so.hits }, blocks: { ...so.blocks }, weapon: [...so.weapon],
        winner: so.winner, takeFrom: [...so.takeFrom], startCash: { ...so.startCash }, calledOffBy: so.calledOffBy,
      } : null,
      blame: h.blame ? { candidate: s.phase === 'BLAME' ? null : h.blame.candidate, voters: [...h.blame.voters], myVote: h.blame.votes[me] ?? null } : null,
      outcome: h.outcome,
    } : null,
    between: s.between ? { current: s.between.order[s.between.index] ?? null } : null,
    winners: [...s.winners],
    endReason: s.endReason,
  };
}
