/**
 * Simple bots for the simulator. A bot sees only what `viewFor` gives its
 * player, the list of its legal actions, and the public card data.
 *   greed   — how big a share it asks for and how hard it bets
 *   nerve   — how readily it stays in a shootout or calls off a deal
 *   honesty — how likely it is to keep a deal instead of calling it off
 */
import { CLASSES } from './config.js';
import type { Catalog, Action, PlayerId } from './types.js';
import type { PlayerView } from './view.js';

export interface BotTraits { greed: number; nerve: number; honesty: number }
export interface BotMemory { proposedIn?: string; acted?: string }

export function randomTraits(rnd: () => number): BotTraits {
  return { greed: rnd(), nerve: rnd(), honesty: rnd() };
}

/** Rough value of a gear card for this player: number, match and weakness, ignored as 0. */
function gearValue(v: PlayerView, cards: Catalog, gearId: string, hunterId: string | null): number {
  const g = cards.gear[gearId];
  const h = v.hunt!;
  const cls = CLASSES[h.monster.class as keyof typeof CLASSES];
  if (g.suit === cls.ignores) return 0;
  let val = g.number;
  if (hunterId && cards.hunters[hunterId].suit === g.suit) val += v.config.matchBonus;
  if (g.suit === cls.weakTo) val += v.config.weaknessBonus;
  return val;
}

/** What this player expects to add: Power plus their best three gear cards. */
function myEstimate(v: PlayerView, cards: Catalog, hunterId: string | null): number {
  const h = v.hunt!;
  const hid = hunterId ?? h.myPick;
  const power = hid ? cards.hunters[hid].power : 6;
  const played = h.myPlayed.map((g) => gearValue(v, cards, g, hid));
  const rest = h.myHand.map((g) => gearValue(v, cards, g, hid)).sort((a, b) => b - a).slice(0, Math.max(0, 3 - played.length));
  return power + [...played, ...rest].reduce((a, b) => a + b, 0);
}

/** A rough guess at the team total: me, plus an average hunter for each other player still in. */
function teamEstimate(v: PlayerView, cards: Catalog): number {
  const others = v.players.filter((p) => p.inHunt && p.id !== v.me).length;
  return myEstimate(v, cards, null) + others * 24;
}

function threatGuess(v: PlayerView): number {
  const h = v.hunt!;
  const sizes: Record<string, number> = { small: 35, standard: 55, big: 75, boss: 100 };
  return h.monster.threat ?? sizes[h.monster.size];
}

/** The option with the highest score; ties broken at random. */
function best<T>(opts: T[], score: (x: T) => number, rnd: () => number): T {
  let top: T[] = [], max = -Infinity;
  for (const o of opts) { const v = score(o); if (v > max) { max = v; top = [o]; } else if (v === max) top.push(o); }
  return top[Math.floor(rnd() * top.length)];
}

export function botAct(v: PlayerView, legal: Action[], cards: Catalog, t: BotTraits, rnd: () => number, mem: BotMemory): Action {
  const me = v.me;
  const of = <T extends Action['type']>(type: T) => legal.filter((a): a is Extract<Action, { type: T }> => a.type === type);
  const pass = of('pass')[0];
  const any = () => legal[Math.floor(rnd() * legal.length)];
  const self = v.players.find((p) => p.id === me)!;
  const h = v.hunt;

  switch (v.phase) {
    case 'SETUP': {
      const opts = of('keepHunters');
      return best(opts, (o) => o.hunters.reduce((s, id) => s + cards.hunters[id].power, 0), rnd);
    }
    case 'CHOOSE_HUNTER': {
      const opts = of('pickHunter');
      return best(opts, (o) => myEstimate(v, cards, o.hunter), rnd);
    }
    case 'BET': {
      const team = teamEstimate(v, cards);
      const need = threatGuess(v);
      const confidence = (team - need) / need; // > 0 means we expect to catch it
      const check = of('check')[0], call = of('call')[0], raises = of('raise'), bail = of('bail')[0];
      const owe = h!.currentBet - self.roundBet;
      const purse = v.purse;
      if (raises.length && confidence > 0.15 - t.greed * 0.2 && rnd() < t.greed * 0.5) return raises[0];
      if (check) return check;
      // Bail when the hunt looks hopeless or the price is too steep for the purse.
      if (bail && (confidence < -0.35 + t.nerve * 0.2 || owe > purse * (0.3 + t.greed * 0.4)) && rnd() > t.nerve * 0.5) return bail;
      return call ?? bail ?? any();
    }
    case 'PLAY_GEAR': case 'SOLO_PLAY': {
      const opts = of('playGear');
      // Low nerve keeps Armor; high nerve keeps a Weapon for a shootout, if the gear is close in value.
      const value = (id: string) => {
        const g = cards.gear[id];
        let val = gearValue(v, cards, id, h!.myPick);
        if (g.shootout === 'weapon') val += 3 * t.nerve * (1 - t.honesty);
        if (g.shootout === 'armor') val += 2 * (1 - t.nerve);
        return val;
      };
      return best(opts, (o) => value(o.gear), rnd);
    }
    case 'DEAL': case 'LAST_SECOND_DEAL': {
      const d = h!.deal!;
      const key = `${v.huntNo}:${d.kind}:${h!.shootout?.roll ?? 0}`;
      const purse = v.purse;
      const fair = Math.floor(purse / d.players.length);
      const weapons = h!.myPlayed.filter((g) => cards.gear[g].shootout === 'weapon').length;
      // A greedy, dishonest bot with a Weapon may call the deal off and shoot for the whole purse.
      const callOff = of('callOffDeal')[0];
      if (callOff && mem.acted !== key && weapons > 0 && rnd() < (1 - t.honesty) * t.nerve * 0.6) { mem.acted = key; return callOff; }
      mem.acted = key;
      const mine = d.proposal?.[me];
      if (d.proposal && mine !== undefined && !d.accepted.includes(me)) {
        if (mine >= fair * (1 - (1 - t.greed) * 0.3) - 1) return of('acceptSplit')[0] ?? pass;
      }
      const propose = of('proposeSplit')[0];
      if (propose && mem.proposedIn !== key && (!d.proposal || d.proposer !== me)) {
        mem.proposedIn = key;
        const extra = Math.floor(purse * t.greed * 0.15);
        const others = d.players.filter((p) => p !== me);
        const each = Math.floor((purse - fair - extra) / Math.max(1, others.length));
        const shares: Record<PlayerId, number> = {};
        for (const p of others) shares[p] = Math.max(0, each);
        shares[me] = purse - others.reduce((s, p) => s + shares[p], 0);
        return { type: 'proposeSplit', player: me, shares };
      }
      return pass;
    }
    case 'SHOOTOUT_CHOICE': {
      const so = h!.shootout!;
      const reveal = of('revealGear')[0];
      const stays = of('shootoutChoice').filter((a) => a.stay);
      const leaves = of('shootoutChoice').filter((a) => !a.stay);
      const stayChance = so.roll === 1 ? 0.35 + t.nerve * 0.6 : so.roll === 2 ? 0.25 + t.nerve * 0.6 : 0.2 + t.nerve * 0.5;
      const freeLeave = leaves.find((a) => a.use);
      const wantStay = !leaves.length || rnd() < stayChance;
      if (wantStay) {
        if (reveal) return reveal;
        // Shoot the richest other player still standing.
        const cash = (p: PlayerId | null | undefined) => (p ? v.players.find((x) => x.id === p)!.cash : -1);
        return best(stays, (o) => cash(o.target), rnd);
      }
      return so.roll >= 2 && freeLeave ? freeLeave : leaves.find((a) => !a.use) ?? leaves[0];
    }
    case 'SHOOTOUT_DICE': {
      const so = h!.shootout!;
      const total = so.totals[me];
      const hits = hitList(v, cards, me, so.roll);
      const target = (h!.shootout!.choicesRevealed ?? {})[me]?.target;
      if (target && !hits.includes(total)) {
        const scope = of('revealGear').find((a) => hits.includes(total + (a.delta ?? 0)));
        if (scope) return scope;
        const dice = of('useResource')[0];
        if (dice && rnd() < 0.5 + t.nerve * 0.5) return dice;
      }
      return pass;
    }
    case 'SHOOTOUT_DEFEND': {
      const armor = of('revealGear')[0];
      return armor ?? of('useResource')[0] ?? pass;
    }
    case 'TAKE_THINGS': {
      const opts = of('takeThing');
      const rank = { resource: 3, hunter: 2, cash: 1 } as const;
      return best(opts, (o) => rank[o.kind], rnd);
    }
    case 'BLAME': {
      const votes = of('voteBlame');
      const cash = (p: PlayerId) => h!.shootout!.startCash[p] ?? 0;
      return best(votes, (o) => cash(o.target), rnd);
    }
    case 'BLAME_REACT': {
      const use = of('useResource');
      return use.length ? use[Math.floor(rnd() * use.length)] : pass;
    }
    case 'HOARD_SWAP': return pass;
    case 'BETWEEN_HUNTS': {
      const rec = of('recruit')[0], buy = of('buyResource');
      const cfg = v.config;
      if (rec && self.crew.length < 2 && self.cash >= cfg.recruitCost + 40) return rec;
      if (buy.length && self.cash >= cfg.resourceCost + 60 - t.greed * 20 && rnd() < 0.5) return buy[Math.floor(rnd() * buy.length)];
      if (rec && self.cash >= cfg.recruitCost + 120) return rec;
      return pass;
    }
    default: return pass ?? any();
  }
}

/** Public hit numbers: the hunter's printed hits plus a revealed Weapon (loose effects are on the rules side). */
function hitList(v: PlayerView, cards: Catalog, p: PlayerId, roll: number): number[] {
  const hid = v.players.find((x) => x.id === p)!.hunter;
  const base = hid ? [...cards.hunters[hid].hits[roll - 1]] : [];
  if (v.hunt?.shootout?.weapon.includes(p)) base.push(base.includes(7) ? 6 : 7);
  return base;
}
