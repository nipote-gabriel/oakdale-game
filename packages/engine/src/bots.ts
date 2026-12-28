import { bountyOf, scoreHand, threatOf } from './scoring.js';
import type { Action, Catalog } from './types.js';
import type { PlayerView } from './view.js';

export interface BotTraits { aggression: number; bluff: number }
export const randomTraits = (rnd: () => number): BotTraits => ({ aggression: 0.6 + rnd() * 0.8, bluff: 0.04 + rnd() * 0.16 });

/** Chance of catching the monster and taking the pot, estimated by sampling hidden hands and unflipped traits. */
export function winChance(v: PlayerView, cards: Catalog, rnd: () => number, samples = 80): number {
  if (!v.monster || !v.myHand.length) return 0;
  const m = cards.monsters[v.monster];
  const others = v.players.filter((p) => p.id !== v.me && !p.out && !p.folded);
  const deck = Object.keys(cards.gear).filter((g) => !v.myHand.includes(g));
  const traitPool = Object.keys(cards.traits).filter((t) => !v.traits.includes(t));
  const need = Math.max(0, v.config.traitsPerHand - v.traits.length);
  const mine = v.myHand.map((g) => cards.gear[g]);
  const myHunter = v.myHunter ? cards.hunters[v.myHunter] : undefined;
  let wins = 0;
  for (let n = 0; n < samples; n++) {
    const d = [...deck], tp = [...traitPool];
    const take = <T>(a: T[]) => a.splice(Math.floor(rnd() * a.length), 1)[0];
    const future = Array.from({ length: need }, (_, i) => (i === 0 && v.peek ? (tp.splice(tp.indexOf(v.peek), 1), v.peek) : take(tp)));
    const traits = [...v.traits, ...future].map((t) => cards.traits[t]);
    const threat = threatOf(m, traits, others.length + 1);
    const me = scoreHand(mine, m, traits, v.config, myHunter).total;
    if (me < threat) continue;
    let best = 0, ties = 0;
    for (let o = 0; o < others.length; o++) {
      const h = others[o].hunter ? cards.hunters[others[o].hunter!] : undefined;
      const sc = scoreHand([cards.gear[take(d)], cards.gear[take(d)]], m, traits, v.config, h).total;
      if (sc > best) { best = sc; ties = 0; }
      if (sc === best) ties++;
    }
    if (me > best) wins += 1; else if (me === best) wins += 1 / (ties + 1);
  }
  return wins / samples;
}

export function botAct(v: PlayerView, legal: Action[], cards: Catalog, rnd: () => number, t: BotTraits): Action {
  if (v.phase === 'PICK') {
    // a rough worth: Power, plus a little for an ability, plus taste
    const worth = (id: string) => cards.hunters[id].power + (cards.hunters[id].ability.length ? 2.5 : 0) + rnd() * 2;
    const picks = legal.filter((a): a is Extract<Action, { type: 'pickHunter' }> => a.type === 'pickHunter');
    return picks.reduce((b, a) => (worth(a.hunter) > worth(b.hunter) ? a : b));
  }
  const p = winChance(v, cards, rnd);
  const step = v.config.bidStep;
  const bounty = v.bounty ?? 0;
  const prize = v.pot + bounty;
  if (v.phase === 'MATCH') {
    const owe = v.owe;
    const worth = p * (prize + owe);
    const go = worth * t.aggression > owe * 0.8 || owe <= prize * 0.15 || rnd() < t.bluff * 0.5;
    return legal.find((a) => a.type === (go ? 'match' : 'fold'))!;
  }
  const bids = legal.filter((a): a is Extract<Action, { type: 'bid' }> => a.type === 'bid');
  const max = bids.length ? bids[bids.length - 1].amount : 0;
  let want = 0;
  if (p > 0.55) want = (0.25 + p * 0.5) * prize * t.aggression * (0.6 + rnd() * 0.8);
  else if (p > 0.3) want = rnd() < 0.6 ? step * (1 + Math.floor(rnd() * 2)) : 0;
  else if (rnd() < t.bluff) want = step * (1 + Math.floor(rnd() * 3)) + prize * 0.15 * rnd();
  const amount = Math.max(0, Math.min(max, Math.round(want / step) * step));
  return bids.find((a) => a.amount === amount) ?? bids[0];
}
