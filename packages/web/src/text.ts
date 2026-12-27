/** Plain-words text for events, actions and cards. */
import type { Action, Catalog, GameEvent, PlayerView } from '@olj/engine';
import { ME } from './local';

export const money = (n: number) => (n < 0 ? `−$${-n}` : `$${n}`);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function makeText(cards: Catalog, view: PlayerView) {
  const name = (p: unknown) => (p === ME ? 'You' : view.players.find((x) => x.id === p)?.name ?? String(p));
  const card = (id: unknown): string => {
    const k = String(id);
    const c = cards.monsters[k] ?? cards.hunters[k] ?? cards.traits[k] ?? cards.resources[k] ?? cards.gear[k];
    return c?.name ?? k;
  };
  const verb = (p: unknown, you: string, other: string) => (p === ME ? you : other);

  function event(e: GameEvent): string | null {
    const p = e.player;
    switch (e.type) {
      case 'crewsChosen': return 'Crews are chosen.';
      case 'huntStart': return `Hunt ${e.hunt} begins. ${name(e.dealer)} ${verb(e.dealer, 'deal', 'deals')}.`;
      case 'anteWaived': return `${name(p)} ${verb(p, 'skip', 'skips')} the ante (Bad Credit).`;
      case 'paidIn': {
        const sb = e.smallBlind as { player: string; amount: number }, bb = e.bigBlind as { player: string; amount: number };
        return `Ante ${money(e.ante as number)}. ${name(sb.player)} ${verb(sb.player, 'post', 'posts')} ${money(sb.amount)}, ${name(bb.player)} ${verb(bb.player, 'post', 'posts')} ${money(bb.amount)}. Pot ${money(e.pot as number)}.`;
      }
      case 'monsterFlipped': { const m = cards.monsters[e.monster as string]; return `Wanted: ${m.name}, a ${m.size} ${m.class}. Threat ${m.threat}, bounty ${money(m.bounty)}.`; }
      case 'monsterDeckReshuffled': return 'The monster deck ran out: caught monsters are shuffled back in.';
      case 'huntersRevealed': return `Hunters: ${list(Object.entries(e.picks as Record<string, string>).map(([q, h]) => `${name(q)} — ${card(h)}`))}.`;
      case 'traitDealt': return e.trait ? `Trait ${e.index}: ${card(e.trait)}.` : `Trait ${e.index} is dealt face down.`;
      case 'traitFlipped': return `Face-down trait: ${card(e.trait)}.`;
      case 'traitPeeked': return `${name(p)} ${verb(p, 'peek', 'peeks')} at trait ${e.index}.`;
      case 'bettingStart': return null;
      case 'check': return `${name(p)} ${verb(p, 'check', 'checks')}.`;
      case 'call': return `${name(p)} ${verb(p, 'call', 'calls')} ${money(e.amount as number)}${e.allIn ? ', all in' : ''}.`;
      case 'raise': return `${name(p)} ${verb(p, 'raise', 'raises')} ${money(e.amount as number)}${e.allIn ? ', all in' : ''}.`;
      case 'bail': return `${name(p)} ${verb(p, 'bail', 'bails')}.`;
      case 'allIn': return `${name(p)} ${verb(p, 'are', 'is')} all in.`;
      case 'bettingEnd': return `Betting round ${e.round} is over. Pot ${money(e.pot as number)}.`;
      case 'gearPlayed': return e.round ? 'Everyone plays a gear card face down.' : `${name(p)} ${verb(p, 'play', 'plays')} a gear card.`;
      case 'lastOneIn': return `${name(p)} ${verb(p, 'are', 'is')} the last one in, and ${verb(p, 'hunt', 'hunts')} alone.`;
      case 'dealStart': return `Make a deal: the purse is ${money(e.purse as number)}. ${e.seconds} seconds.${e.proposalLimit ? ` Only ${e.proposalLimit} splits may be proposed.` : ''}`;
      case 'splitProposed': return `${name(p)} ${verb(p, 'propose', 'proposes')}: ${list(Object.entries(e.shares as Record<string, number>).map(([q, v]) => `${name(q)} ${money(v)}`))}.`;
      case 'splitAccepted': return `${name(p)} ${verb(p, 'accept', 'accepts')}.`;
      case 'dealDeclined': return `${name(p)} ${verb(p, 'turn', 'turns')} down the last split.`;
      case 'dealCalledOff': return `${name(p)} ${verb(p, 'call', 'calls')} off the deal!`;
      case 'dealFailed': return e.reason === 'time' ? 'Time runs out. No deal.' : null;
      case 'dealAgreed': return `Deal${e.lastSecond ? ' (last second)' : ''}: ${list(Object.entries(e.shares as Record<string, number>).map(([q, v]) => `${name(q)} ${money(v)}`))}.`;
      case 'reveal': return `Total ${e.sum} against Threat ${e.threat}: ${e.caught ? 'caught' : 'not enough'}.`;
      case 'bountyChangedAtReveal': return `The bounty changed by ${money(e.by as number)}, taken from ${name(p)}'s share.`;
      case 'caught': return `${card(e.monster)} is caught.`;
      case 'escaped': return e.reason === 'shootout' ? `${card(e.monster)} escapes. The pot (${money(e.potToBank as number)}) goes to the bank.` : `${card(e.monster)} escapes. The pot (${money(e.potRollsOver as number)}) rolls over.`;
      case 'onTheLoose': { const m = cards.monsters[e.monster as string]; return `On the loose: ${m.name} — ${m.looseText} (${e.escapes} of 6 escaped${(e.counted as number) > 1 ? `; it counts as ${e.counted}` : ''}.)`; }
      case 'shootoutStart': return `Shootout! ${list((e.players as string[]).map(name))}.`;
      case 'shootoutRollStart': return `Roll ${e.roll}: stay or leave?`;
      case 'lastSecondDeal': return `Last chance for a deal before roll ${e.roll}: ${e.seconds} seconds.`;
      case 'lastSecondDealFailed': return 'No last-second deal.';
      case 'choicesRevealed': {
        const c = e.choices as Record<string, { stay: boolean; target: string | null }>;
        return list(Object.entries(c).map(([q, v]) => (v.stay ? `${name(q)} ${verb(q, 'aim', 'aims')} at ${v.target ? name(v.target) : 'nobody'}` : `${name(q)} ${verb(q, 'leave', 'leaves')}`))) + '.';
      }
      case 'leave': return `${name(p)} ${verb(p, 'leave', 'leaves')}${(e.cashLoss as number) > 0 ? `, losing ${money(e.cashLoss as number)}` : ' for free'}${e.owesThing ? ', and will owe the winner one thing' : ''}.`;
      case 'rolled': return `Dice: ${list(Object.entries(e.totals as Record<string, number>).map(([q, t]) => `${name(q)} ${t}`))}.`;
      case 'rerolled': return `${name(p)} ${verb(p, 'reroll', 'rerolls')}: ${e.total}.`;
      case 'gearRevealed': return e.effect === 'weapon' ? `${name(p)} ${verb(p, 'reveal', 'reveals')} a Weapon: +1 hit number.` : e.effect === 'scope' ? `${name(p)} ${verb(p, 'use', 'uses')} a Scope: ${e.total}.` : `${name(p)} ${verb(p, 'reveal', 'reveals')} Armor.`;
      case 'resourceUsed': return `${name(p)} ${verb(p, 'use', 'uses')} ${card(e.resource)}.`;
      case 'hit': return `${name(e.shooter)} ${verb(e.shooter, 'hit', 'hits')} ${list((e.victims as string[]).map(name))}!`;
      case 'saveRoll': return `${name(p)} ${verb(p, 'roll', 'rolls')} to survive: ${(e.dice as number[]).join(' + ')} — ${e.lives ? 'saved' : 'not enough'}.`;
      case 'switchKill': return `Dead Man's Switch: ${name(p)} ${verb(p, 'die', 'dies')} too.`;
      case 'hunterKilled': return `${card(e.hunter)} (${name(p)}) is dead${e.how === 'monster' ? ': the monster wakes' : e.how === 'bite' ? ': bitten' : ''}.`;
      case 'monsterWakes': return 'After roll 3 the monster wakes up and kills everyone still standing.';
      case 'shootoutEnd': return e.winner ? `${name(e.winner)} ${verb(e.winner, 'win', 'wins')} the shootout.` : 'Nobody wins the shootout.';
      case 'thingTaken': return `${name(e.by)} ${verb(e.by, 'take', 'takes')} ${e.kind === 'cash' ? money(e.amount as number) : e.kind === 'hunter' ? card(e.hunter) : card(e.resource)} from ${name(e.from)}.`;
      case 'nothingToTake': return `${name(e.from)} has nothing to take.`;
      case 'blameVotes': return `Blame votes: ${list(Object.entries(e.votes as Record<string, string>).map(([q, t]) => `${name(q)} → ${name(t)}`))}.`;
      case 'blamed': return e.player ? `${name(p)} ${verb(p, 'take', 'takes')} the blame (${e.tokens} blame).` : 'Nobody takes the blame.';
      case 'blameAvoided': return `${name(p)} can't be blamed.`;
      case 'blameRedirected': return `${name(e.from)} ${verb(e.from, 'pass', 'passes')} the blame to ${name(e.to)}.`;
      case 'paidToPot': return `${name(p)} ${verb(p, 'pay', 'pays')} ${money(e.amount as number)} into the pot (${card(e.card)}).`;
      case 'paidToBank': return `${name(p)} ${verb(p, 'pay', 'pays')} the bank ${money(e.amount as number)} (${card(e.card)}).`;
      case 'gainedCash': return `${name(p)} ${verb(p, 'get', 'gets')} ${money(e.amount as number)} (${card(e.card)}).`;
      case 'gainedResource': return `${name(p)} ${verb(p, 'draw', 'draws')} ${card(e.resource)} (${card(e.card)}).`;
      case 'resourceSwapped': return `${name(p)} ${verb(p, 'swap', 'swaps')} ${card(e.discarded)} for ${card(e.gained)}.`;
      case 'resourceDeclined': return `${name(p)} ${verb(p, 'pass', 'passes')} on ${card(e.resource)}.`;
      case 'resourceDiscarded': return `${name(p)} ${verb(p, 'discard', 'discards')} ${card(e.resource)} (over the limit).`;
      case 'hunterReturned': return `${name(p)} ${verb(p, 'return', 'returns')} ${card(e.hunter)} (crew limit).`;
      case 'bust': return `${name(p)} ${verb(p, 'go', 'goes')} bust: a new hunter and ${money(e.cash as number)}.`;
      case 'huntEnd': return null;
      case 'recruited': return `${name(p)} ${verb(p, 'recruit', 'recruits')} ${card(e.hunter)} for ${money(e.cost as number)}.`;
      case 'bought': return `${name(p)} ${verb(p, 'buy', 'buys')} ${card(e.resource)} for ${money(e.cost as number)}.`;
      case 'timedOut': return `${name(p)} ran out of time.`;
      case 'gameOver': return `Game over (${e.reason}). ${list((e.winners as string[]).map(name))} ${(e.winners as string[]).length > 1 ? 'share the win' : (e.winners as string[])[0] === ME ? 'win' : 'wins'}.`;
      default: return null;
    }
  }

  function action(a: Action, owe = 0): string {
    switch (a.type) {
      case 'check': return 'Check';
      case 'call': return `Call ${money(owe)}`;
      case 'raise': return `Raise ${money(a.amount)}`;
      case 'bail': return 'Bail';
      case 'pass': return 'Pass';
      case 'recruit': return 'Recruit a hunter';
      case 'buyResource': return `Buy ${card(view.market[a.index]?.card)}`;
      case 'voteBlame': return `Blame ${name(a.target)}`;
      case 'takeThing': return a.kind === 'cash' ? `Take ${money(view.config.thingCashValue)} cash` : a.kind === 'hunter' ? `Take ${card(a.id)}` : `Take ${card(view.players.find((p) => p.id === a.from)?.resources.find((r) => r.uid === a.id)?.card)}`;
      case 'swapResource': return `Swap out ${card(view.players.find((p) => p.id === ME)?.resources.find((r) => r.uid === a.discard)?.card)}`;
      case 'useResource': return `Use ${card(view.players.find((p) => p.id === ME)?.resources.find((r) => r.uid === a.resource)?.card)}${a.target ? ` on ${name(a.target)}` : ''}`;
      default: return a.type;
    }
  }

  return { name, card, event, action };
}

export type Text = ReturnType<typeof makeText>;

export const SUIT_NAMES: Record<string, string> = { blade: 'Blade', pulse: 'Pulse', net: 'Net', hack: 'Hack' };
export const CLASS_NAMES: Record<string, string> = { machine: 'Machine', beast: 'Beast', program: 'Program', freak: 'Freak' };
export const SHOOTOUT_TEXT: Record<string, string> = {
  armor: 'Armor: in a shootout, reveal it to stop one hit.',
  weapon: 'Weapon: in a shootout, reveal it before choosing for an extra hit number.',
  scope: 'Scope: in a shootout, reveal it after the dice to add or take away 1.',
};
