import { CONFIG, compare, fullDeck, handValue, killChance, points, type Action, type Card, type View } from './engine';
/** Points the winner can expect to kill from these cards. */
const atRisk = (cs: Card[]) => cs.reduce((t, c) => t + (c.rank === null ? 0 : c.rank * killChance(c.rank)), 0);

export const tune = { BLANK: 2, CARD: 2.5, RANK: 0.35 };
const { BLANK: BLANK_COST, CARD: CARD_COST, RANK: RANK_COST } = tune;
export interface Bot { nerve: number; bluff: number }
export const makeBot = (r: () => number): Bot => ({ nerve: 0.7 + r() * 0.6, bluff: 0.05 + r() * 0.15 });

const NUMBERED = fullDeck('x.');
const blankShare = CONFIG.blanks / (CONFIG.blanks + CONFIG.numbered);
/** A guess at k unseen face-down cards. */
function guess(k: number, r: () => number): Card[] {
  return Array.from({ length: k }, () => (r() < blankShare ? { id: 'b', rank: null, color: null } : NUMBERED[Math.floor(r() * NUMBERED.length)]));
}
/** Chance my side beats every other side. My side is me plus my alliance (or the `partners` I'm thinking of).
 *  Each other alliance plays one hand from all its members' cards. `extra` guesses how many more cards each will lay. */
export function winChance(v: View, mine: Card[], r: () => number, extra = 0, samples = 40, partners: string[] = []): number {
  if (!mine.length) return 0;
  const byId = Object.fromEntries(v.players.map((p) => [p.id, p]));
  const live = v.players.filter((p) => p.id !== v.me && !p.backedDown && (p.laid > 0 || (extra > 0 && p.handSize > 0)));
  const mine_al = v.alliances.find((a) => a.members.includes(v.me));
  const mates = [...new Set([...(mine_al?.members ?? []), ...partners])].filter((id) => id !== v.me);
  const groups: string[][] = v.alliances.filter((a) => !a.members.includes(v.me)).map((a) => a.members);
  for (const p of live) if (!mates.includes(p.id) && !groups.some((g) => g.includes(p.id))) groups.push([p.id]);
  const k = (id: string) => { const o = byId[id]; return Math.min(o.laid + (extra ? Math.round(r() * extra * 2) : 0), o.laid + o.handSize); };
  const fixed = mates.length ? null : handValue([...mine, ...v.middle]);
  let wins = 0;
  for (let n = 0; n < samples; n++) {
    const me = fixed ?? handValue([...mine, ...mates.flatMap((id) => guess(k(id), r)), ...v.middle]);
    let ok = 1;
    for (const g of groups) {
      const cs = g.flatMap((id) => guess(k(id), r));
      if (!cs.length) continue;
      const d = compare(me, handValue([...cs, ...v.middle]));
      if (d < 0) { ok = 0; break; }
      if (d === 0) ok *= 0.5;
    }
    wins += ok;
  }
  return wins / samples;
}

/** Every distinct way to lay 0 to 3 cards from a hand (blanks are all alike). */
function choices(hand: Card[], most: number): Card[][] {
  const out: Card[][] = [[]], seen = new Set<string>(['']);
  const key = (cs: Card[]) => cs.map((c) => (c.rank === null ? 'b' : c.id)).sort().join(',');
  const rec = (start: number, cur: Card[]) => {
    if (cur.length === most) return;
    for (let i = start; i < hand.length; i++) {
      const next = [...cur, hand[i]], k = key(next);
      if (!seen.has(k)) { seen.add(k); out.push(next); }
      rec(i + 1, next);
    }
  };
  rec(0, []);
  return out;
}

export function botAct(v: View, bot: Bot, r: () => number): Action {
  const me = v.me;
  if (v.phase === 'PLAY') {
    if (v.players.find((x) => x.id === me)!.points < CONFIG.entry) return { type: 'play', player: me, cards: [] };
    const prize = points(v.middle) + v.pot + CONFIG.entry * 1.5;
    const roundsLeft = Math.max(1, v.rounds - v.round + 1);
    // a card is worth more to keep when there are many rounds ahead and few cards left
    const scarce = roundsLeft / Math.max(1, v.hand.length);
    let best = { cards: [] as Card[], score: 0 };
    for (const c of choices(v.hand, CONFIG.perStep)) {
      if (!c.length) continue;
      const all = [...v.played, ...c];
      const p = winChance(v, all, r, 1, 24);
      const cost = CONFIG.entry + c.reduce((t, x) => t + scarce * (x.rank === null ? BLANK_COST : CARD_COST + x.rank * RANK_COST), 0);
      // losing a showdown hands the winner my numbered cards
      const risk = (1 - p) * atRisk(c) * 0.35;
      const score = p * prize * bot.nerve - cost - risk + r() * 1.5;
      if (score > best.score) best = { cards: c, score };
    }
    if (!best.cards.length && !v.played.length && r() < bot.bluff) {
      const b = v.hand.filter((c) => c.rank === null).slice(0, 1 + Math.floor(r() * 2));
      if (b.length) best.cards = b;
    }
    return { type: 'play', player: me, cards: best.cards.map((c) => c.id) };
  }
  const p = winChance(v, v.played, r, 0, 120);
  const total = points(v.middle) + v.pot;
  const ins = v.players.filter((x) => x.laid > 0 && !x.backedDown).length;
  const potShare = Math.floor(v.pot / Math.max(1, ins));
  const rivals = v.players.filter((x) => x.id !== me && x.laid > 0 && !x.backedDown).sort((a, b) => b.laid - a.laid);
  const free = v.players.filter((x) => x.id !== me && x.laid > 0 && !x.backedDown && !v.alliances.some((a) => a.members.includes(x.id)));
  /** Keep the middle cards closest to `want` points; give the rest to partners. */
  const split = (partners: string[], want: number) => {
    const cards = [...v.middle].sort((a, b) => b.rank! - a.rank!);
    let mine: Card[] = [], bestGap = Infinity;
    for (let mask = 0; mask < 1 << cards.length; mask++) {
      const sub = cards.filter((_, i) => mask & (1 << i));
      if (sub.length === cards.length && cards.length) continue;
      const gap = Math.abs(points(sub) - want);
      if (gap < bestGap) { bestGap = gap; mine = sub; }
    }
    const give: Record<string, string> = {};
    let i = 0;
    for (const c of cards) give[c.id] = mine.includes(c) ? me : partners[i++ % partners.length];
    return give;
  };
  if (v.phase === 'PROPOSE') {
    if (!free.length || p > 0.7 * bot.nerve + 0.15) return { type: 'pass', player: me };
    const cardsTotal = points(v.middle);
    // everyone left: a plain split, nobody shows
    const everyone = !v.alliances.length;
    // or team up with the one partner that helps my odds most
    let ally = { id: '', p: 0 };
    if (free.length > 1 || !everyone) for (const f of free) { const q = winChance(v, v.played, r, 0, 40, [f.id]); if (q > ally.p) ally = { id: f.id, p: q }; }
    if (ally.id && ally.p > p + 0.08 && (!everyone || r() < 0.7)) {
      // a fair-ish split, leaning to whoever brings the stronger cards
      const want = cardsTotal * Math.min(0.7, Math.max(0.4, p / Math.max(ally.p, 0.01) + 0.1));
      return { type: 'propose', player: me, with: [ally.id], give: split([ally.id], want) };
    }
    if (!everyone) return { type: 'pass', player: me };
    const share = Math.floor(v.pot / (free.length + 1));
    const ids = free.map((f) => f.id);
    return { type: 'propose', player: me, with: ids, give: split(ids, p * total * 1.1 - share) };
  }
  if (v.phase === 'STAND' && v.alliances.some((x) => x.members.includes(me))) {
    // in an alliance: stay unless our combined hand looks hopeless
    return { type: 'stand', player: me, show: !(p < 0.18 && r() > bot.bluff) };
  }
  if (v.phase === 'STAND') {
    const spoils = rivals.reduce((t, x) => t + x.laid * 2, 0);
    const show = p * (total + spoils) - (1 - p) * atRisk(v.played) * 1.5;
    if (p > 0.45) return { type: 'stand', player: me, show: true };
    if (p < 0.2 && r() > bot.bluff) return { type: 'stand', player: me, show: false };
    return { type: 'stand', player: me, show: show * bot.nerve > 3 };
  }
  if (v.phase === 'RESPOND') {
    const o = v.offer!;
    const members = [o.by, ...o.with];
    const cut = points(v.middle.filter((c) => o.give[c.id] === me)) + Math.floor(v.pot / members.length);
    const all = !v.alliances.length && members.length === ins;
    // a deal with everyone is certain; a smaller alliance still has to win a fight
    const value = all ? cut : winChance(v, v.played, r, 0, 60, members.filter((id) => id !== me)) * cut;
    return { type: 'answer', player: me, accept: value + (all ? 1 : 2.5) >= p * total * bot.nerve * (all ? 1 : 0.75) };
  }
  throw new Error('nothing to do');
}
