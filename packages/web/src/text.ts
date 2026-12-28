import type { Catalog, GameEvent, PlayerView } from '@olj/engine';
import { ME } from './local';

export const money = (n: number) => (n < 0 ? `−$${-n}` : `$${n}`);
export const SUIT_NAMES: Record<string, string> = { blade: 'Blade', pulse: 'Pulse', net: 'Net', hack: 'Hack' };
export const CLASS_NAMES: Record<string, string> = { machine: 'Machine', beast: 'Beast', program: 'Program', freak: 'Freak' };
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function makeText(cards: Catalog, view: PlayerView) {
  const name = (p: unknown) => (p === ME ? 'You' : view.players.find((x) => x.id === p)?.name ?? String(p));
  const verb = (p: unknown, you: string, they: string) => (p === ME ? you : they);
  const event = (e: GameEvent): string | null => {
    const p = e.player;
    switch (e.type) {
      case 'handStart': return `Hunt ${e.hunt} of ${e.hunts}. Everyone antes. Pot ${money(e.pot as number)}.`;
      case 'monsterFlipped': { const m = cards.monsters[e.monster as string]; return `Wanted: ${m.name}. Threat ${m.threat}, bounty ${money(m.bounty)}.`; }
      case 'bidStart': return null;
      case 'noBidding': return 'Someone is all in: no bidding this round.';
      case 'bidLocked': return null;
      case 'choiceLocked': return null;
      case 'bidsRevealed': return `Bids: ${list(Object.entries(e.bids as Record<string, number>).map(([q, b]) => `${name(q)} ${money(b)}`))}.`;
      case 'matchStart': return `Top bid ${money(e.top as number)}. Match or fold.`;
      case 'choicesRevealed': {
        const c = Object.entries(e.choices as Record<string, string>);
        const f = c.filter(([, x]) => x === 'fold' || x === 'foldRefund').map(([q]) => name(q)), m = c.filter(([, x]) => x === 'match').map(([q]) => name(q));
        return [m.length ? `${list(m)} ${m.length === 1 && m[0] !== 'You' ? 'matches' : 'match'}.` : '', f.length ? `${list(f)} ${f.length === 1 && f[0] !== 'You' ? 'folds' : 'fold'}.` : ''].filter(Boolean).join(' ');
      }
      case 'traitFlipped': { const t = cards.traits[e.trait as string]; return `Trait ${e.index}: ${t.name}. ${t.rulesText}`; }
      case 'lastOneIn': return `Everyone else folded. ${name(p)} ${verb(p, 'take', 'takes')} the pot (${money(e.pot as number)}) and the bounty (${money(e.bounty as number)})${e.extra ? `, plus ${money(e.extra as number)} from The Union Rep` : ''}.`;
      case 'showdown': {
        const w = e.winners as string[];
        return e.caught
          ? `Showdown: ${list(w.map(name))} ${w.length > 1 ? 'split' : verb(w[0], 'catch', 'catches')} it with ${e.best}. Threat ${e.threat}.`
          : `Showdown: the best hand was ${e.best}, short of Threat ${e.threat}. It escapes; the pot stays.`;
      }
      case 'handEnd': return null;
      case 'busted': return `${name(p)} ${verb(p, 'are', 'is')} out of money and out of the game.`;
      case 'potToBank': return `The pot left on the table (${money(e.amount as number)}) goes back to the bank.`;
      case 'gameOver': { const w = e.winners as string[]; return `Game over. ${list(w.map(name))} ${w.length > 1 || w[0] === ME ? 'win' : 'wins'}.`; }
      case 'gameStart': return null;
      case 'huntersDealt': return 'Everyone is dealt 2 hunters and keeps 1.';
      case 'hunterLocked': return null;
      case 'huntersRevealed': return `Hunters: ${list(Object.entries(e.picks as Record<string, string>).map(([q, h]) => `${name(q)}, ${cards.hunters[h].name}`))}.`;
      default: return null;
    }
  };
  return { name, event };
}
export type Text = ReturnType<typeof makeText>;
