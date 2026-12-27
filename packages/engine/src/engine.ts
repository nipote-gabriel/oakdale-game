/**
 * The rules engine. Pure: `applyAction` copies the state, applies one action,
 * and returns the new state plus events. No I/O, timers or Math.random.
 * The engine never mentions a card by name: everything a card does comes from
 * its effects (see registry.ts).
 */
import type { Effect } from '@olj/cards';
import { config as defaultConfig, type Config } from './config.js';
import { buildCatalog } from './catalog.js';
import { dealerOrder, effectiveConfig, forbidden, hitNumbers, hunterEffects, protectedFrom, seatsFrom, sources } from './effects.js';
import { randInt, shuffle } from './rng.js';
import { bounty, scoreHunt, type HuntScore } from './scoring.js';
import {
  IllegalAction, type Action, type CreateOptions, type GameEvent, type GameState, type HuntState,
  type PlayerId, type PlayerState, type ResourceInstance, type ShootoutState,
} from './types.js';

// ---------------------------------------------------------------- creation

export function createGame(opts: CreateOptions): GameState {
  const baseConfig: Config = { ...defaultConfig, ...(opts.config ?? {}) };
  const cards = buildCatalog(opts.sets, opts.extraSets ?? [], opts.exclude ?? []);
  const list = typeof opts.players === 'number'
    ? Array.from({ length: opts.players }, (_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}` }))
    : opts.players;
  if (list.length < 3 || list.length > 5) throw new Error('One Last Job is for 3–5 players');
  const s: GameState = {
    v: 1, seed: opts.seed, rng: opts.seed | 0, sets: [...opts.sets], baseConfig, cards,
    players: list.map((p, i): PlayerState => ({ id: p.id, name: p.name ?? p.id, seat: i, cash: 0, crew: [], resources: [], blame: 0, busts: 0 })),
    bank: 0, pot: 0, dealer: 0, huntNo: 0, huntsCompleted: 0, phase: 'SETUP',
    setupDealt: {}, pendingSetup: {}, hunt: null,
    decks: { monsters: [], caught: [], hunters: [], traits: [], gear: [], resources: [], resourceDiscard: [], market: [] },
    loose: [], escapes: 0, between: null, winners: [], endReason: null, nextUid: 1,
  };
  const r = new Run(s, []);
  for (const p of s.players) r.move('bank', p.id, baseConfig.startingCash);
  s.decks.hunters = shuffle(s, Object.keys(cards.hunters));
  s.decks.traits = shuffle(s, Object.keys(cards.traits));
  s.decks.gear = Object.keys(cards.gear);
  s.decks.monsters = buildMonsterDeck(s);
  for (const c of Object.values(cards.resources)) {
    for (let i = 0; i < c.copies; i++) s.decks.resources.push({ uid: `r${s.nextUid++}`, card: c.id, uses: c.uses, acquiredHunt: 0 });
  }
  shuffle(s, s.decks.resources);
  for (let i = 0; i < baseConfig.marketSize; i++) r.refillMarket();
  s.dealer = randInt(s, s.players.length);
  const sc = opts.scenario;
  if (sc) applyScenario(r, sc);
  if (sc?.crews) {
    for (const p of s.players) if (!sc.crews[p.id]?.length) throw new Error(`Scenario crews must give every player a hunter (${p.id})`);
    r.startHunt();
    return s;
  }
  for (const p of s.players) s.setupDealt[p.id] = s.decks.hunters.splice(0, baseConfig.huntersDealt);
  return s;
}

function applyScenario(r: Run, sc: NonNullable<CreateOptions['scenario']>) {
  const s = r.s;
  const known = (id: string, table: Record<string, unknown>) => { if (!table[id]) throw new Error(`Scenario names an unknown card: ${id}`); return id; };
  if (sc.dealer !== undefined) s.dealer = sc.dealer;
  if (sc.loose) {
    for (const id of sc.loose) { known(id, s.cards.monsters); s.loose.push({ id, hunt: 0 }); s.escapes += 1; }
    s.decks.monsters = s.decks.monsters.filter((m) => !sc.loose!.includes(m));
  }
  if (sc.escapes !== undefined) s.escapes = sc.escapes;
  if (sc.monsters) s.decks.monsters = [...sc.monsters.map((m) => known(m, s.cards.monsters)), ...s.decks.monsters.filter((m) => !sc.monsters!.includes(m))];
  if (sc.traits) s.decks.traits = [...sc.traits.map((t) => known(t, s.cards.traits)), ...s.decks.traits.filter((t) => !sc.traits!.includes(t))];
  if (sc.crews) {
    const all = Object.values(sc.crews).flat();
    for (const id of all) known(id, s.cards.hunters);
    s.decks.hunters = s.decks.hunters.filter((h) => !all.includes(h));
    for (const p of s.players) p.crew = [...(sc.crews[p.id] ?? [])];
  }
  for (const [pid, cash] of Object.entries(sc.cash ?? {})) { const p = r.p(pid); s.bank -= cash - p.cash; p.cash = cash; }
  for (const [pid, list] of Object.entries(sc.resources ?? {})) {
    for (const id of list) {
      const c = s.cards.resources[known(id, s.cards.resources)];
      r.p(pid).resources.push({ uid: `r${s.nextUid++}`, card: c.id, uses: c.uses, acquiredHunt: 0 });
    }
  }
}

function buildMonsterDeck(s: GameState): string[] {
  const cfg = s.baseConfig;
  const bySize: Record<string, string[]> = { small: [], standard: [], big: [], boss: [] };
  for (const m of Object.values(s.cards.monsters)) bySize[m.size].push(m.id);
  for (const k of Object.keys(bySize)) shuffle(s, bySize[k]);
  const noBosses = s.players.length < cfg.bossesMinPlayers;
  const deck: string[] = [];
  for (const act of cfg.acts) {
    const part: string[] = [];
    for (const size of ['small', 'standard', 'big', 'boss'] as const) {
      if (size === 'boss' && noBosses) continue;
      part.push(...bySize[size].splice(0, act[size]));
    }
    deck.push(...shuffle(s, part));
  }
  return deck; // index 0 is the top (Act 1)
}

// ---------------------------------------------------------------- applying actions

export function applyAction(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const s = structuredClone(state);
  const events = applyActionInPlace(s, action);
  return { state: s, events };
}

/** Same as applyAction but changes `s` directly (used by the simulator for speed). */
export function applyActionInPlace(s: GameState, action: Action): GameEvent[] {
  const events: GameEvent[] = [];
  new Run(s, events).act(action);
  return events;
}

type Endpoint = 'bank' | 'pot' | PlayerId;
type PA = Exclude<Action, { type: 'timeout' }>;

class Run {
  constructor(readonly s: GameState, readonly ev: GameEvent[]) {}

  get h(): HuntState { return this.s.hunt!; }
  cfg() { return effectiveConfig(this.s); }
  p(id: PlayerId) { const p = this.s.players.find((x) => x.id === id); if (!p) throw new IllegalAction(`No player ${id}`); return p; }
  emit(type: string, data: Record<string, unknown> = {}) { this.ev.push({ type, ...data }); }
  roll2() { return [1 + randInt(this.s, 6), 1 + randInt(this.s, 6)]; }

  /** Move money. Players never go below $0; the bank may go negative. Returns the amount moved. */
  move(from: Endpoint, to: Endpoint, amount: number): number {
    if (amount <= 0) return 0;
    let amt = amount;
    if (from !== 'bank' && from !== 'pot') amt = Math.min(amt, this.p(from).cash);
    if (from === 'pot') amt = Math.min(amt, this.s.pot);
    if (amt <= 0) return 0;
    const take = (e: Endpoint, d: number) => { if (e === 'bank') this.s.bank += d; else if (e === 'pot') this.s.pot += d; else this.p(e).cash += d; };
    take(from, -amt); take(to, amt);
    return amt;
  }

  /** A hunt payment. If the player can't cover it, they put in everything and are all in. */
  payIn(p: PlayerId, amount: number, countAsBet = false): number {
    const paid = this.move(p, 'pot', amount);
    if (countAsBet) this.h.roundBets[p] = (this.h.roundBets[p] ?? 0) + paid;
    if (paid < amount || this.p(p).cash === 0) this.goAllIn(p);
    return paid;
  }
  goAllIn(p: PlayerId) {
    const h = this.h;
    if (h.inIds.includes(p) && !h.allIn.includes(p)) { h.allIn.push(p); this.emit('allIn', { player: p }); }
  }

  // ------------------------------------------------------------ dispatch
  act(a: Action) {
    const s = this.s;
    if (s.phase === 'GAME_OVER') throw new IllegalAction('The game is over.');
    if (a.type === 'timeout') return this.timeout(a.player);
    if (a.type === 'useResource' && this.isAnytimeResource(a)) return this.useAnytime(a.player, a.resource);
    switch (s.phase) {
      case 'SETUP': return this.onSetup(a);
      case 'CHOOSE_HUNTER': return this.onPick(a);
      case 'BET': return this.onBet(a);
      case 'PLAY_GEAR': case 'SOLO_PLAY': return this.onPlayGear(a);
      case 'DEAL': case 'LAST_SECOND_DEAL': return this.onDeal(a);
      case 'SHOOTOUT_CHOICE': return this.onShootoutChoice(a);
      case 'SHOOTOUT_DICE': return this.onDice(a);
      case 'SHOOTOUT_DEFEND': return this.onDefend(a);
      case 'TAKE_THINGS': return this.onTake(a);
      case 'BLAME': return this.onVote(a);
      case 'BLAME_REACT': return this.onBlameReact(a);
      case 'HOARD_SWAP': return this.onHoardSwap(a);
      case 'BETWEEN_HUNTS': return this.onBetween(a);
      default: throw new IllegalAction(`No player actions in ${s.phase}`);
    }
  }

  /** The server's clock ran out: for one player, or for the whole deal. */
  timeout(player?: PlayerId) {
    const s = this.s;
    if (!player) {
      if (s.phase === 'DEAL') return this.dealFailed(null);
      if (s.phase === 'LAST_SECOND_DEAL') return this.lastSecondFailed();
      throw new IllegalAction('Only the deal steps time out as a whole.');
    }
    const legal = legalActions(s, player).filter((x) => x.type !== 'useResource' || s.phase === 'BLAME_REACT');
    if (!legal.length) throw new IllegalAction(`${player} has nothing to do`);
    const pick = (t: string) => legal.find((x) => x.type === t);
    const random = (t: string) => { const l = legal.filter((x) => x.type === t); return l.length ? l[randInt(s, l.length)] : undefined; };
    let choice: Action | undefined;
    switch (s.phase) {
      case 'BET': choice = pick('check') ?? pick('bail') ?? pick('call'); break;
      case 'PLAY_GEAR': case 'SOLO_PLAY': choice = random('playGear'); break;
      case 'SHOOTOUT_CHOICE': {
        const stays = legal.filter((x) => x.type === 'shootoutChoice' && x.stay);
        choice = stays.length ? stays[randInt(s, stays.length)] : random('shootoutChoice');
        break;
      }
      case 'SETUP': case 'CHOOSE_HUNTER': case 'TAKE_THINGS': case 'BLAME': choice = legal[randInt(s, legal.length)]; break;
      default: choice = pick('pass') ?? legal[0];
    }
    this.emit('timedOut', { player });
    this.act(choice!);
  }

  // ------------------------------------------------------------ setup
  onSetup(a: PA) {
    const s = this.s;
    if (a.type !== 'keepHunters') throw new IllegalAction('Choose which hunters to keep.');
    const dealt = s.setupDealt[a.player];
    if (!dealt || a.player in s.pendingSetup) throw new IllegalAction('Already chosen.');
    const kept = a.hunters;
    if (kept.length !== s.baseConfig.huntersKept || new Set(kept).size !== kept.length || !kept.every((h) => dealt.includes(h))) {
      throw new IllegalAction(`Keep ${s.baseConfig.huntersKept} of the hunters you were dealt.`);
    }
    s.pendingSetup[a.player] = kept;
    if (Object.keys(s.pendingSetup).length < s.players.length) return;
    for (const p of s.players) {
      p.crew = s.pendingSetup[p.id];
      s.decks.hunters.push(...s.setupDealt[p.id].filter((h) => !p.crew.includes(h)));
    }
    this.emit('crewsChosen', { crews: Object.fromEntries(s.players.map((p) => [p.id, p.crew])) });
    s.setupDealt = {}; s.pendingSetup = {};
    this.startHunt();
  }

  // ------------------------------------------------------------ hunt start
  startHunt() {
    const s = this.s;
    s.huntNo += 1;
    const ids = s.players.map((p) => p.id);
    s.hunt = {
      no: s.huntNo, monster: '', traits: [], players: ids, inIds: [...ids], bailed: [], allIn: [], picks: {}, hands: {}, played: {},
      pending: {}, round: 0, roundBets: {}, currentBet: 0, raisesThisRound: 0, raisesThisHunt: 0, toAct: null, needToAct: [],
      peeks: {}, deal: null, agreed: null, shootout: null, blame: null, hoard: [], outcome: null, lastSecond: false,
    };
    s.phase = 'PAY_IN';
    this.emit('huntStart', { hunt: s.huntNo, dealer: s.players[s.dealer].id, loose: s.loose.map((l) => l.id), cash: Object.fromEntries(s.players.map((p) => [p.id, p.cash])) });
    for (const p of s.players) if (!p.crew.length) this.drawHunters(p, 1); // safety: nobody plays without a hunter
    this.runTrigger('huntStart', {});

    // Pay in: antes, then blinds.
    const cfg = this.cfg();
    const order = seatsFrom(s, s.dealer);
    for (const pid of order) {
      const waived = this.s.players.find((x) => x.id === pid)!.crew.some((hid) => s.cards.hunters[hid].ability.some((e) => e.do === 'waive' && e.what === 'ante'));
      if (waived) { this.emit('anteWaived', { player: pid }); continue; }
      this.payIn(pid, cfg.ante);
    }
    const [sb, bb] = [order[0], order[1]];
    this.h.roundBets = {};
    this.payIn(sb, cfg.smallBlind, true);
    this.payIn(bb, cfg.bigBlind, true);
    this.emit('paidIn', { ante: cfg.ante, smallBlind: { player: sb, amount: cfg.smallBlind }, bigBlind: { player: bb, amount: cfg.bigBlind }, pot: s.pot });

    // Flip the monster.
    if (!s.decks.monsters.length) {
      s.decks.monsters = shuffle(s, s.decks.caught.splice(0));
      if (s.decks.monsters.length) this.emit('monsterDeckReshuffled', {});
    }
    if (!s.decks.monsters.length) return this.endGame('exhausted');
    this.h.monster = s.decks.monsters.shift()!;
    this.emit('monsterFlipped', { monster: this.h.monster, nextSize: this.nextSize() });

    // Deal gear, one card at a time around the table.
    s.decks.gear = shuffle(s, Object.keys(s.cards.gear));
    for (const pid of ids) this.h.hands[pid] = [];
    for (let i = 0; i < cfg.handSize; i++) {
      for (const pid of order) if (s.decks.gear.length) this.h.hands[pid].push(s.decks.gear.pop()!);
    }
    for (const pid of ids) this.h.played[pid] = [];
    s.phase = 'CHOOSE_HUNTER';
  }

  nextSize() { const n = this.s.decks.monsters[0] ?? this.s.decks.caught[0]; return n ? this.s.cards.monsters[n].size : null; }

  onPick(a: PA) {
    const h = this.h;
    if (a.type !== 'pickHunter') throw new IllegalAction('Pick a hunter.');
    if (a.player in h.pending) throw new IllegalAction('Already picked.');
    if (!this.p(a.player).crew.includes(a.hunter)) throw new IllegalAction('Pick a hunter from your crew.');
    h.pending[a.player] = a.hunter;
    if (Object.keys(h.pending).length < h.players.length) return;
    h.picks = h.pending as Record<string, string>;
    h.pending = {};
    this.emit('huntersRevealed', { picks: { ...h.picks } });
    this.startRound(1);
  }

  // ------------------------------------------------------------ rounds and betting
  startRound(r: number) {
    const s = this.s, h = this.h, cfg = this.cfg();
    h.round = r;
    s.phase = 'TRAIT';
    this.dealTrait(r <= Math.min(2, cfg.faceUpTraits));
    if (r > 1) { h.roundBets = {}; h.currentBet = 0; }
    else h.currentBet = cfg.bigBlind;
    h.raisesThisRound = 0;
    s.phase = 'BET';
    const active = this.activeBettors();
    h.needToAct = r === 1
      ? [...seatsFrom(s, (s.dealer + 2) % s.players.length)].filter((p) => active.includes(p))
      : seatsFrom(s, s.dealer).filter((p) => active.includes(p));
    this.emit('bettingStart', { round: r, currentBet: h.currentBet });
    this.nextBettor(null);
  }

  dealTrait(faceUp: boolean) {
    const s = this.s;
    if (!s.decks.traits.length) s.decks.traits = shuffle(s, Object.keys(s.cards.traits).filter((t) => !this.h.traits.some((x) => x.id === t)));
    const id = s.decks.traits.shift()!;
    this.h.traits.push({ id, faceUp });
    this.emit('traitDealt', { index: this.h.traits.length, trait: faceUp ? id : null, faceUp });
  }

  activeBettors() { const h = this.h; return h.inIds.filter((p) => !h.allIn.includes(p)); }
  owe(p: PlayerId) { return this.h.currentBet - (this.h.roundBets[p] ?? 0); }

  /** Choose who acts next, or end the round. `after` is the player who just acted. */
  nextBettor(after: PlayerId | null) {
    const s = this.s, h = this.h;
    const active = this.activeBettors();
    h.needToAct = h.needToAct.filter((p) => active.includes(p));
    if (h.inIds.length === 1) return this.startSolo();
    // Nobody left who can bet against anyone: finish the round.
    if (!h.needToAct.length || (active.length <= 1 && h.needToAct.every((p) => this.owe(p) <= 0))) return this.endBetting();
    const order = after ? seatsFrom(s, s.players.findIndex((x) => x.id === after)) : h.needToAct;
    h.toAct = order.find((p) => h.needToAct.includes(p)) ?? h.needToAct[0];
  }

  onBet(a: PA) {
    const h = this.h, cfg = this.cfg();
    if (a.player !== h.toAct) throw new IllegalAction('Not your turn.');
    const p = a.player;
    const owe = this.owe(p);
    switch (a.type) {
      case 'check':
        if (owe > 0) throw new IllegalAction('You must call, raise or bail.');
        this.emit('check', { player: p });
        break;
      case 'call': {
        if (owe <= 0) throw new IllegalAction('Nothing to call.');
        const paid = this.payIn(p, owe, true);
        this.emit('call', { player: p, amount: paid, allIn: h.allIn.includes(p) });
        break;
      }
      case 'raise': {
        if (h.raisesThisRound >= cfg.maxRaisesPerRound) throw new IllegalAction('No more raises this round.');
        if (!Number.isInteger(a.amount) || a.amount < cfg.bigBlind) throw new IllegalAction(`The minimum raise is $${cfg.bigBlind}.`);
        if (this.p(p).cash < owe + a.amount) throw new IllegalAction("You can't cover that raise.");
        this.payIn(p, owe + a.amount, true);
        h.currentBet += a.amount;
        h.raisesThisRound += 1; h.raisesThisHunt += 1;
        h.needToAct = this.activeBettors().filter((q) => q !== p);
        this.emit('raise', { player: p, amount: a.amount, to: h.currentBet, allIn: h.allIn.includes(p) });
        this.runTrigger('raise', { self: p });
        return this.nextBettor(p);
      }
      case 'bail': {
        if (forbidden(this.s, 'bail', { round: h.round })) throw new IllegalAction("Nobody can bail now.");
        this.emit('bail', { player: p, lost: (h.roundBets[p] ?? 0) });
        this.runTrigger('bail', { self: p });
        h.inIds = h.inIds.filter((q) => q !== p);
        h.bailed.push(p);
        h.hands[p] = []; h.played[p] = [];
        break;
      }
      default: throw new IllegalAction('Check, call, raise or bail.');
    }
    h.needToAct = h.needToAct.filter((q) => q !== p);
    this.nextBettor(p);
  }

  endBetting() {
    const h = this.h, s = this.s;
    h.toAct = null; h.needToAct = [];
    this.emit('bettingEnd', { round: h.round, pot: s.pot });
    this.runTrigger('bettingRoundEnd', {});
    if (h.inIds.length === 1) return this.startSolo();
    s.phase = 'PLAY_GEAR';
    h.pending = {};
  }

  onPlayGear(a: PA) {
    const s = this.s, h = this.h;
    if (a.type !== 'playGear') throw new IllegalAction('Play a gear card.');
    const p = a.player;
    if (!h.inIds.includes(p)) throw new IllegalAction("You're not in this hunt.");
    if (!h.hands[p].includes(a.gear)) throw new IllegalAction('Play a card from your hand.');
    if (s.phase === 'SOLO_PLAY') {
      h.hands[p] = h.hands[p].filter((g) => g !== a.gear);
      h.played[p].push(a.gear);
      this.emit('gearPlayed', { player: p, count: h.played[p].length });
      if (h.played[p].length >= 3 || !h.hands[p].length) this.soloReveal();
      return;
    }
    if (p in h.pending) throw new IllegalAction('Already played this round.');
    h.pending[p] = a.gear;
    if (h.inIds.some((q) => !(q in h.pending))) return;
    for (const q of h.inIds) {
      const g = h.pending[q] as string;
      h.hands[q] = h.hands[q].filter((x) => x !== g);
      h.played[q].push(g);
    }
    h.pending = {};
    this.emit('gearPlayed', { round: h.round, players: [...h.inIds] });
    if (h.round < 3) return this.startRound(h.round + 1);
    this.startDeal();
  }

  // ------------------------------------------------------------ solo
  startSolo() {
    const s = this.s, h = this.h;
    const p = h.inIds[0];
    h.toAct = null; h.needToAct = []; h.pending = {};
    this.emit('lastOneIn', { player: p });
    if (h.played[p].length >= 3 || !h.hands[p].length) return this.soloReveal();
    s.phase = 'SOLO_PLAY';
  }

  soloReveal() {
    const s = this.s, h = this.h;
    s.phase = 'SOLO_REVEAL';
    const p = h.inIds[0];
    while (h.traits.length < 3) this.dealTrait(false);
    const score = this.flipAndScore([p]);
    if (score.caught) {
      const purse = s.pot + score.bounty;
      this.move('pot', p, s.pot);
      this.move('bank', p, score.bounty);
      h.outcome = 'soloCatch';
      this.catchMonster({ [p]: purse }, [p], score);
    } else {
      h.outcome = 'soloEscape';
      this.emit('escaped', { monster: h.monster, reason: 'solo', potRollsOver: s.pot });
      this.escape();
    }
    this.afterReveal();
  }

  // ------------------------------------------------------------ the deal
  purse() { return this.s.pot + bounty(this.s); }

  startDeal() {
    const s = this.s, h = this.h, cfg = this.cfg();
    s.phase = 'DEAL';
    const limit = sources(s, 'always').filter((x) => x.e.do === 'limitProposals').reduce((m, x) => Math.min(m, x.e.count as number), Infinity);
    h.deal = { kind: 'deal', players: [...h.inIds], proposal: null, proposer: null, accepted: [], declined: [], proposals: 0, limit };
    this.runTrigger('dealStart', {});
    this.emit('dealStart', { players: [...h.inIds], purse: this.purse(), seconds: cfg.dealSeconds, proposalLimit: Number.isFinite(limit) ? limit : null });
  }

  onDeal(a: PA) {
    const h = this.h, d = h.deal!;
    if (!d.players.includes(a.player)) throw new IllegalAction("You're not in this deal.");
    switch (a.type) {
      case 'proposeSplit': {
        if (d.proposals >= d.limit) throw new IllegalAction('No more splits may be proposed.');
        const purse = this.purse();
        const keys = Object.keys(a.shares);
        if (keys.length !== d.players.length || !d.players.every((p) => p in a.shares)) throw new IllegalAction('Give a share to every player in the deal.');
        if (!keys.every((k) => Number.isInteger(a.shares[k]) && a.shares[k] >= 0)) throw new IllegalAction('Shares are whole dollars, $0 or more.');
        if (keys.reduce((t, k) => t + a.shares[k], 0) !== purse) throw new IllegalAction(`Shares must add up to the purse ($${purse}).`);
        d.proposal = { ...a.shares }; d.proposer = a.player; d.accepted = [a.player]; d.declined = []; d.proposals += 1;
        this.emit('splitProposed', { player: a.player, shares: { ...a.shares }, number: d.proposals });
        break;
      }
      case 'acceptSplit':
        if (!d.proposal) throw new IllegalAction('Nothing to accept.');
        if (d.accepted.includes(a.player)) throw new IllegalAction('Already accepted.');
        d.accepted.push(a.player);
        this.emit('splitAccepted', { player: a.player });
        break;
      case 'callOffDeal':
        if (d.kind !== 'deal') throw new IllegalAction('Pass to keep shooting.');
        this.emit('dealCalledOff', { player: a.player });
        return this.dealFailed(a.player);
      case 'pass':
        if (!d.declined.includes(a.player)) d.declined.push(a.player);
        // With a proposal limit, once the last allowed split is declined, time is up.
        if (d.proposals >= d.limit && d.proposal && !d.accepted.includes(a.player)) {
          this.emit('dealDeclined', { player: a.player });
          return d.kind === 'deal' ? this.dealFailed(null) : this.lastSecondFailed();
        }
        return;
      default: throw new IllegalAction('Propose, accept, call it off or pass.');
    }
    if (d.proposal && d.players.every((p) => d.accepted.includes(p))) this.dealAgreed();
  }

  dealAgreed() {
    const s = this.s, h = this.h, d = h.deal!;
    h.agreed = { shares: { ...d.proposal! }, bounty: bounty(s), players: [...d.players] };
    this.emit('dealAgreed', { shares: { ...d.proposal! }, lastSecond: d.kind === 'lastSecond' });
    h.deal = null;
    this.dealReveal();
  }

  dealFailed(calledOffBy: PlayerId | null) {
    const h = this.h;
    const players = h.deal!.players;
    h.deal = null;
    this.emit('dealFailed', { calledOffBy, reason: calledOffBy ? 'calledOff' : 'time' });
    this.startShootout(players, calledOffBy);
  }

  /** Flip face-down traits, run reveal triggers (extra traits) and score. */
  flipAndScore(participants: PlayerId[]): HuntScore {
    const s = this.s, h = this.h;
    for (const t of h.traits) if (!t.faceUp) { t.faceUp = true; this.emit('traitFlipped', { trait: t.id }); }
    for (const { e } of sources(s, 'reveal')) if (e.do === 'drawTrait') for (let i = 0; i < (e.count as number); i++) this.dealTrait(true);
    const score = scoreHunt(s, participants);
    this.emit('reveal', { participants, totals: score.totals, sum: score.sum, threat: score.threat, bounty: score.bounty, caught: score.caught });
    return score;
  }

  dealReveal() {
    const s = this.s, h = this.h;
    s.phase = 'REVEAL';
    const ag = h.agreed!;
    const score = this.flipAndScore(ag.players);
    const shares = { ...ag.shares };
    // A bounty change at the reveal goes to (or comes from) the largest share.
    const diff = score.bounty - ag.bounty;
    if (diff !== 0) {
      const max = Math.max(...ag.players.map((p) => shares[p]));
      const who = dealerOrder(s, ag.players.filter((p) => shares[p] === max))[0];
      shares[who] = Math.max(0, shares[who] + diff);
      this.emit('bountyChangedAtReveal', { player: who, by: diff });
    }
    if (score.caught) {
      h.outcome = 'catch';
      this.move('pot', 'bank', s.pot);
      for (const p of ag.players) this.move('bank', p, shares[p]);
      this.catchMonster(shares, ag.players, score);
    } else {
      h.outcome = 'fellShort';
      this.emit('escaped', { monster: h.monster, reason: 'fellShort', potRollsOver: s.pot });
      this.runTrigger('fellShort', { score, participants: ag.players });
      this.escape();
    }
    this.afterReveal();
  }

  catchMonster(shares: Record<PlayerId, number>, participants: PlayerId[], score: HuntScore) {
    const s = this.s, h = this.h;
    const paid = participants.filter((p) => shares[p] > 0);
    this.emit('caught', { monster: h.monster, shares });
    s.decks.caught.push(h.monster);
    this.runTrigger('caught', { paid, participants, score });
  }

  afterReveal() {
    if (this.h.hoard.length) { this.s.phase = 'HOARD_SWAP'; return; }
    this.settle();
  }

  escape() {
    const s = this.s, h = this.h;
    s.loose.push({ id: h.monster, hunt: h.no });
    let count = 1;
    for (const { e } of sources(s, 'escaped')) if (e.do === 'countEscape') count += e.by as number;
    s.escapes += count;
    this.emit('onTheLoose', { monster: h.monster, escapes: s.escapes, counted: count });
  }

  // ------------------------------------------------------------ shootout
  startShootout(players: PlayerId[], calledOffBy: PlayerId | null) {
    const s = this.s, h = this.h;
    h.shootout = {
      roll: 1, dealPlayers: [...players], standing: [...players], calledOffBy,
      startCash: Object.fromEntries(players.map((p) => [p, this.p(p).cash])),
      left: {}, dead: [], choices: {}, revealed: Object.fromEntries(players.map((p) => [p, []])), weapon: [],
      dice: {}, totals: {}, passed: [], hits: {}, blocks: {}, onceUsed: [], winner: null, takeFrom: [],
    };
    this.emit('shootoutStart', { players });
    this.beginRoll(1);
  }

  get so(): ShootoutState { return this.h.shootout!; }

  beginRoll(r: number) {
    const s = this.s, so = this.so;
    so.roll = r;
    so.choices = {}; so.dice = {}; so.totals = {}; so.passed = []; so.hits = {}; so.blocks = {};
    if (r >= 2 && so.standing.length >= 2) {
      s.phase = 'LAST_SECOND_DEAL';
      const limit = sources(s, 'always').filter((x) => x.e.do === 'limitProposals').reduce((m, x) => Math.min(m, x.e.count as number), Infinity);
      this.h.deal = { kind: 'lastSecond', players: [...so.standing], proposal: null, proposer: null, accepted: [], declined: [], proposals: 0, limit };
      this.emit('lastSecondDeal', { roll: r, players: [...so.standing], purse: this.purse(), seconds: this.cfg().lastSecondDealSeconds });
      return;
    }
    s.phase = 'SHOOTOUT_CHOICE';
    this.emit('shootoutRollStart', { roll: r, standing: [...so.standing] });
  }

  lastSecondFailed() {
    this.h.deal = null;
    this.emit('lastSecondDealFailed', { roll: this.so.roll });
    this.s.phase = 'SHOOTOUT_CHOICE';
    this.emit('shootoutRollStart', { roll: this.so.roll, standing: [...this.so.standing] });
  }

  /** Legal targets for a player on this roll. */
  targets(p: PlayerId): PlayerId[] {
    const so = this.so;
    return so.standing.filter((q) => q !== p && !protectedFrom(this.s, q, 'target', so.roll));
  }

  usable(p: PlayerId, uid: string, action: string): ResourceInstance | null {
    const r = this.p(p).resources.find((x) => x.uid === uid);
    if (!r || r.uses <= 0 || r.acquiredHunt >= this.s.huntNo) return null;
    return this.s.cards.resources[r.card].effects.some((e) => e.do === action) ? r : null;
  }
  spend(p: PlayerId, r: ResourceInstance) {
    r.uses -= 1;
    this.emit('resourceUsed', { player: p, resource: r.card });
    if (r.uses <= 0) {
      const pl = this.p(p);
      pl.resources = pl.resources.filter((x) => x.uid !== r.uid);
      this.s.decks.resourceDiscard.push({ ...r, uses: this.s.cards.resources[r.card].uses });
    }
  }

  playedShootoutGear(p: PlayerId, kind: string): string[] {
    const h = this.h, so = this.so;
    return (h.played[p] ?? []).filter((g) => this.s.cards.gear[g].shootout === kind && !so.revealed[p].includes(g));
  }

  onShootoutChoice(a: PA) {
    const so = this.so, s = this.s;
    const p = a.player;
    if (!so.standing.includes(p)) throw new IllegalAction("You're not standing.");
    if (a.type === 'revealGear') {
      if (p in so.choices) throw new IllegalAction('Reveal a Weapon before you choose.');
      if (!this.playedShootoutGear(p, 'weapon').includes(a.gear)) throw new IllegalAction('Reveal a Weapon you played.');
      so.revealed[p].push(a.gear);
      so.weapon.push(p);
      this.emit('gearRevealed', { player: p, gear: a.gear, effect: 'weapon' });
      return;
    }
    if (a.type !== 'shootoutChoice') throw new IllegalAction('Stay or leave.');
    if (p in so.choices) throw new IllegalAction('Already chosen.');
    if (a.stay) {
      const legal = this.targets(p);
      const target = a.target ?? null;
      if (target === null ? legal.length > 0 : !legal.includes(target)) throw new IllegalAction(legal.length ? 'Pick a legal target.' : 'No legal target: stay without shooting.');
      so.choices[p] = { stay: true, target };
    } else {
      if (forbidden(s, 'leave', { roll: so.roll })) throw new IllegalAction("You can't leave now.");
      if (a.use) {
        const r = this.p(p).resources.find((x) => x.uid === a.use);
        if (!r || !(this.usable(p, a.use, 'freeLeave') || this.usable(p, a.use, 'changeLeaveCash'))) throw new IllegalAction('That resource does not help you leave.');
      }
      so.choices[p] = { stay: false, target: null };
      (so.choices[p] as { use?: string }).use = a.use;
    }
    if (so.standing.some((q) => !(q in so.choices))) return;
    this.resolveChoices();
  }

  resolveChoices() {
    const s = this.s, so = this.so, cfg = this.cfg();
    const r = so.roll;
    for (const p of [...so.standing]) {
      const c = so.choices[p] as { stay: boolean; target: PlayerId | null; use?: string };
      if (c.stay) continue;
      let free = hunterEffects(s, p, 'leave').some((e) => e.do === 'freeLeave' && (e.upToRoll === undefined || r <= (e.upToRoll as number)));
      let cashMul = 1;
      if (c.use) {
        const res = this.p(p).resources.find((x) => x.uid === c.use)!;
        const fx = s.cards.resources[res.card].effects;
        if (fx.some((e) => e.do === 'freeLeave')) free = true;
        for (const e of fx) if (e.do === 'changeLeaveCash') cashMul *= e.mul as number;
        this.spend(p, res);
      }
      const loss = free ? 0 : leaveLoss(this.p(p).cash, r, cfg.leaveCost, cashMul);
      so.left[p] = { roll: r, cashLoss: loss, owesThing: !free };
      so.standing = so.standing.filter((q) => q !== p);
      this.emit('leave', { player: p, roll: r, cashLoss: loss, owesThing: !free });
    }
    this.emit('choicesRevealed', { roll: r, choices: Object.fromEntries(Object.entries(so.choices).map(([k, v]) => [k, { stay: v.stay, target: v.target }])) });
    if (so.standing.length <= 1) return this.endShootout();
    for (const p of so.standing) { so.dice[p] = this.roll2(); so.totals[p] = so.dice[p][0] + so.dice[p][1]; }
    this.emit('rolled', { roll: r, dice: { ...so.dice }, totals: { ...so.totals } });
    s.phase = 'SHOOTOUT_DICE';
    this.autoPass('dice');
  }

  /** Players with nothing they could do in a reaction step pass automatically. */
  autoPass(step: 'dice' | 'defend') {
    const so = this.so;
    const who = step === 'dice' ? so.standing : so.standing.filter((p) => (so.hits[p]?.length ?? 0) > (so.blocks[p] ?? 0));
    for (const p of so.standing) if (!who.includes(p) || !this.reactionOptions(p, step)) if (!so.passed.includes(p)) so.passed.push(p);
    if (so.standing.every((p) => so.passed.includes(p))) return step === 'dice' ? this.resolveHits() : this.resolveDeaths();
  }

  reactionOptions(p: PlayerId, step: 'dice' | 'defend'): boolean {
    const pl = this.p(p);
    if (step === 'dice') {
      return this.playedShootoutGear(p, 'scope').length > 0 || pl.resources.some((r) => this.usable(p, r.uid, 'reroll'));
    }
    const armor = !forbidden(this.s, 'armor') && this.playedShootoutGear(p, 'armor').length > 0;
    return armor || pl.resources.some((r) => this.usable(p, r.uid, 'preventKill'));
  }

  onDice(a: PA) {
    const so = this.so;
    const p = a.player;
    if (!so.standing.includes(p) || so.passed.includes(p)) throw new IllegalAction('Nothing to do.');
    if (a.type === 'pass') { so.passed.push(p); return this.autoPass('dice'); }
    if (a.type === 'revealGear') {
      if (!this.playedShootoutGear(p, 'scope').includes(a.gear) || (a.delta !== 1 && a.delta !== -1)) throw new IllegalAction('Reveal a Scope you played, for +1 or −1.');
      so.revealed[p].push(a.gear);
      so.totals[p] += a.delta;
      this.emit('gearRevealed', { player: p, gear: a.gear, effect: 'scope', delta: a.delta, total: so.totals[p] });
    } else if (a.type === 'useResource') {
      const r = this.usable(p, a.resource, 'reroll');
      if (!r) throw new IllegalAction('That resource can not change your roll.');
      this.spend(p, r);
      so.dice[p] = this.roll2(); so.totals[p] = so.dice[p][0] + so.dice[p][1];
      this.emit('rerolled', { player: p, dice: so.dice[p], total: so.totals[p] });
    } else throw new IllegalAction('Use a Scope or a resource that changes your roll, or pass.');
    if (!this.reactionOptions(p, 'dice')) { so.passed.push(p); this.autoPass('dice'); }
  }

  resolveHits() {
    const s = this.s, so = this.so;
    so.passed = [];
    const shooters: Record<PlayerId, PlayerId[]> = {};
    for (const p of so.standing) {
      const c = so.choices[p];
      if (!c?.stay || !c.target) continue;
      if (!hitNumbers(s, p, so.roll).includes(so.totals[p])) continue;
      const allOthers = hunterEffects(s, p, 'scoredHit').some((e) => e.do === 'killHunter' && e.who === 'allOthers');
      const victims = allOthers ? so.standing.filter((q) => q !== p) : [c.target];
      for (const v of victims) (so.hits[v] ??= []).push(p);
      shooters[p] = victims;
      this.emit('hit', { shooter: p, victims, total: so.totals[p] });
    }
    // Abilities that may save a hunter (rolled automatically).
    for (const v of Object.keys(so.hits)) {
      for (const e of hunterEffects(s, v, 'hit')) {
        if (e.do !== 'preventKill') continue;
        const key = `${v}:${this.h.picks[v]}`;
        if (e.oncePerShootout && so.onceUsed.includes(key)) continue;
        if (e.oncePerShootout) so.onceUsed.push(key);
        const dice = this.roll2();
        const lives = typeof e.ifRollAtLeast !== 'number' || dice[0] + dice[1] >= (e.ifRollAtLeast as number);
        this.emit('saveRoll', { player: v, dice, lives });
        if (lives) so.blocks[v] = so.hits[v].length;
      }
    }
    s.phase = 'SHOOTOUT_DEFEND';
    this.autoPass('defend');
  }

  onDefend(a: PA) {
    const so = this.so;
    const p = a.player;
    if (!so.standing.includes(p) || so.passed.includes(p)) throw new IllegalAction('Nothing to do.');
    if (a.type === 'pass') { so.passed.push(p); return this.autoPass('defend'); }
    if (a.type === 'revealGear') {
      if (forbidden(this.s, 'armor') || !this.playedShootoutGear(p, 'armor').includes(a.gear)) throw new IllegalAction('Reveal Armor you played.');
      so.revealed[p].push(a.gear);
      this.emit('gearRevealed', { player: p, gear: a.gear, effect: 'armor' });
    } else if (a.type === 'useResource') {
      const r = this.usable(p, a.resource, 'preventKill');
      if (!r) throw new IllegalAction('That resource can not save you.');
      this.spend(p, r);
    } else throw new IllegalAction('Use Armor or a resource that saves you, or pass.');
    so.blocks[p] = (so.blocks[p] ?? 0) + 1;
    if ((so.hits[p]?.length ?? 0) <= so.blocks[p] || !this.reactionOptions(p, 'defend')) { so.passed.push(p); this.autoPass('defend'); }
  }

  resolveDeaths() {
    const s = this.s, so = this.so;
    const killed = new Set(so.standing.filter((p) => (so.hits[p]?.length ?? 0) > (so.blocks[p] ?? 0)));
    // "If he's shot dead, everyone who hit him dies too."
    let grew = true;
    while (grew) {
      grew = false;
      for (const v of [...killed]) {
        for (const e of hunterEffects(s, v, 'killed')) {
          if (e.do !== 'killHunter' || e.who !== 'hitters') continue;
          for (const q of so.hits[v] ?? []) if (!killed.has(q)) { killed.add(q); grew = true; this.emit('switchKill', { by: v, player: q }); }
        }
      }
    }
    for (const p of killed) this.killHunter(p, 'shot');
    so.standing = so.standing.filter((p) => !killed.has(p));
    if (so.standing.length <= 1) return this.endShootout();
    if (so.roll >= this.cfg().shootoutRolls) {
      this.emit('monsterWakes', { players: [...so.standing] });
      for (const p of [...so.standing]) this.killHunter(p, 'monster');
      so.standing = [];
      return this.endShootout();
    }
    this.beginRoll(so.roll + 1);
  }

  /** A hunter dies: off the crew, and (at settlement) the player loses all their cash. */
  killHunter(p: PlayerId, how: string) {
    const h = this.h, pl = this.p(p);
    const hid = h.picks[p];
    pl.crew = pl.crew.filter((x) => x !== hid);
    this.s.decks.hunters.push(hid);
    if (h.shootout && !h.shootout.dead.includes(p)) h.shootout.dead.push(p);
    this.emit('hunterKilled', { player: p, hunter: hid, how });
    if (!h.shootout) this.move(p, 'bank', pl.cash); // outside a shootout the loss is immediate
  }

  endShootout() {
    const s = this.s, so = this.so;
    so.winner = so.standing.length === 1 ? so.standing[0] : null;
    this.emit('shootoutEnd', { winner: so.winner });
    if (so.winner) {
      so.takeFrom = so.dealPlayers.filter((p) => p !== so.winner && (so.dead.includes(p) || so.left[p]?.owesThing));
      this.h.outcome = 'shootoutWinner';
      s.phase = 'TAKE_THINGS';
      return this.nextTake();
    }
    this.h.outcome = 'shootoutNoWinner';
    this.finishShootout();
  }

  thingOptions(from: PlayerId): Action[] {
    const so = this.so, s = this.s, cfg = this.cfg();
    const w = so.winner!;
    const loser = this.p(from), winner = this.p(w);
    const out: Action[] = [];
    for (const r of loser.resources) out.push({ type: 'takeThing', player: w, from, kind: 'resource', id: r.uid });
    if (winner.crew.length < cfg.maxCrew) for (const hid of loser.crew) if (hid !== this.h.picks[from]) out.push({ type: 'takeThing', player: w, from, kind: 'hunter', id: hid });
    if (loser.cash > 0) out.push({ type: 'takeThing', player: w, from, kind: 'cash' });
    void s;
    return out;
  }

  nextTake() {
    const so = this.so;
    while (so.takeFrom.length && !this.thingOptions(so.takeFrom[0]).length) {
      this.emit('nothingToTake', { from: so.takeFrom.shift() });
    }
    if (!so.takeFrom.length) this.finishShootout();
  }

  onTake(a: PA) {
    const so = this.so, cfg = this.cfg();
    if (a.type !== 'takeThing' || a.player !== so.winner) throw new IllegalAction('The winner takes one thing.');
    if (a.from !== so.takeFrom[0]) throw new IllegalAction(`Take from ${so.takeFrom[0]} next.`);
    const loser = this.p(a.from), winner = this.p(a.player);
    if (a.kind === 'cash') {
      if (loser.cash <= 0) throw new IllegalAction('They have no cash.');
      const amt = this.move(a.from, a.player, cfg.thingCashValue);
      this.emit('thingTaken', { from: a.from, by: a.player, kind: 'cash', amount: amt });
    } else if (a.kind === 'resource') {
      const r = loser.resources.find((x) => x.uid === a.id);
      if (!r) throw new IllegalAction('They do not hold that resource.');
      loser.resources = loser.resources.filter((x) => x.uid !== r.uid);
      r.acquiredHunt = this.s.huntNo;
      winner.resources.push(r);
      this.emit('thingTaken', { from: a.from, by: a.player, kind: 'resource', resource: r.card });
    } else if (a.kind === 'hunter') {
      if (!a.id || !loser.crew.includes(a.id) || a.id === this.h.picks[a.from]) throw new IllegalAction('Take a hunter who was not in this hunt.');
      if (winner.crew.length >= cfg.maxCrew) throw new IllegalAction('Your crew is full.');
      loser.crew = loser.crew.filter((x) => x !== a.id);
      winner.crew.push(a.id);
      this.emit('thingTaken', { from: a.from, by: a.player, kind: 'hunter', hunter: a.id });
    } else throw new IllegalAction('Take a resource, a hunter or cash.');
    so.takeFrom.shift();
    this.nextTake();
  }

  /** Losses go to the bank, the monster escapes, then blame. */
  finishShootout() {
    const s = this.s, so = this.so, h = this.h;
    for (const [p, l] of Object.entries(so.left)) if (l.cashLoss > 0) this.move(p, 'bank', l.cashLoss);
    for (const p of so.dead) this.move(p, 'bank', this.p(p).cash);
    this.emit('escaped', { monster: h.monster, reason: 'shootout', potToBank: s.pot });
    this.move('pot', 'bank', s.pot);
    this.escape();
    this.startBlame();
  }

  // ------------------------------------------------------------ blame
  startBlame() {
    const s = this.s, h = this.h, so = this.so;
    h.blame = { candidate: so.calledOffBy, votes: {}, voters: [...so.dealPlayers] };
    if (so.calledOffBy) return this.blameCandidate(so.calledOffBy);
    s.phase = 'BLAME';
  }

  onVote(a: PA) {
    const b = this.h.blame!;
    if (a.type !== 'voteBlame') throw new IllegalAction('Vote for who to blame.');
    if (!b.voters.includes(a.player) || a.player in b.votes) throw new IllegalAction('You can not vote now.');
    if (!b.voters.includes(a.target) || a.target === a.player) throw new IllegalAction('Vote for another player who was in the deal.');
    b.votes[a.player] = a.target;
    if (b.voters.some((p) => !(p in b.votes))) return;
    const tally: Record<PlayerId, number> = {};
    for (const t of Object.values(b.votes)) tally[t] = (tally[t] ?? 0) + 1;
    const max = Math.max(...Object.values(tally));
    let tied = Object.keys(tally).filter((p) => tally[p] === max);
    if (tied.length > 1) {
      const cash = this.so.startCash;
      const top = Math.max(...tied.map((p) => cash[p]));
      tied = dealerOrder(this.s, tied.filter((p) => cash[p] === top));
    }
    this.emit('blameVotes', { votes: { ...b.votes }, tally });
    this.blameCandidate(tied[0]);
  }

  cantBeBlamed(p: PlayerId) {
    return hunterEffects(this.s, p, 'blamed').some((e) => e.do === 'redirectBlame' && e.to === 'nobody');
  }

  blameCandidate(p: PlayerId) {
    const b = this.h.blame!;
    b.candidate = p;
    if (this.cantBeBlamed(p)) { this.emit('blameAvoided', { player: p }); return this.applyBlame(null); }
    if (this.p(p).resources.some((r) => this.usable(p, r.uid, 'redirectBlame'))) { this.s.phase = 'BLAME_REACT'; return; }
    this.applyBlame(p);
  }

  onBlameReact(a: PA) {
    const b = this.h.blame!;
    if (a.player !== b.candidate) throw new IllegalAction('Not your choice.');
    if (a.type === 'pass') return this.applyBlame(a.player);
    if (a.type !== 'useResource') throw new IllegalAction('Use a Scapegoat or pass.');
    const r = this.usable(a.player, a.resource, 'redirectBlame');
    if (!r || !a.target || a.target === a.player || !b.voters.includes(a.target)) throw new IllegalAction('Choose another player who was in the deal step.');
    this.spend(a.player, r);
    this.emit('blameRedirected', { from: a.player, to: a.target });
    if (this.cantBeBlamed(a.target)) { this.emit('blameAvoided', { player: a.target }); return this.applyBlame(null); }
    this.applyBlame(a.target);
  }

  applyBlame(p: PlayerId | null) {
    if (p) { this.p(p).blame += 1; this.emit('blamed', { player: p, tokens: this.p(p).blame }); }
    else this.emit('blamed', { player: null });
    this.h.blame!.candidate = p;
    this.settle();
  }

  // ------------------------------------------------------------ hoard swap
  onHoardSwap(a: PA) {
    const h = this.h;
    const item = h.hoard[0];
    if (a.player !== item.player) throw new IllegalAction('Not your choice.');
    const pl = this.p(a.player);
    if (a.type === 'swapResource') {
      const old = pl.resources.find((r) => r.uid === a.discard);
      if (!old) throw new IllegalAction('Swap one of your resources.');
      pl.resources = pl.resources.filter((r) => r.uid !== old.uid);
      this.s.decks.resourceDiscard.push(old);
      pl.resources.push(item.drawn);
      this.emit('resourceSwapped', { player: a.player, gained: item.drawn.card, discarded: old.card });
    } else if (a.type === 'pass') {
      this.s.decks.resourceDiscard.push(item.drawn);
      this.emit('resourceDeclined', { player: a.player, resource: item.drawn.card });
    } else throw new IllegalAction('Swap or pass.');
    h.hoard.shift();
    if (!h.hoard.length) this.settle();
  }

  // ------------------------------------------------------------ settle and between hunts
  settle() {
    const s = this.s, h = this.h;
    s.phase = 'SETTLE';
    const cfg = this.cfg();
    for (const p of s.players) {
      if (p.cash > 0) continue;
      const extra = hunterEffects(s, p.id, 'bust').filter((e) => e.do === 'drawHunter').reduce((t, e) => t + (e.count as number), 0);
      s.decks.hunters.push(...p.crew);
      p.crew = [];
      for (const r of p.resources) s.decks.resourceDiscard.push(r);
      p.resources = [];
      p.busts += 1;
      this.drawHunters(p, 1 + extra);
      this.move('bank', p.id, cfg.restartCash);
      this.emit('bust', { player: p.id, hunters: [...p.crew], cash: p.cash });
    }
    this.emit('huntEnd', { hunt: h.no, outcome: h.outcome, monster: h.monster, pot: s.pot, escapes: s.escapes, cash: Object.fromEntries(s.players.map((p) => [p.id, p.cash])) });
    s.huntsCompleted += 1;
    s.hunt = null;
    s.decks.traits = shuffle(s, Object.keys(s.cards.traits)); // all traits go back into their deck
    this.enforceLimits();
    if (this.checkEnd()) return;
    s.phase = 'BETWEEN_HUNTS';
    s.between = { order: seatsFrom(s, s.dealer), index: 0, recruited: false, bought: false };
    this.skipIdleBetween();
  }

  drawHunters(p: PlayerState, n: number) {
    const s = this.s;
    for (let i = 0; i < n && s.decks.hunters.length; i++) p.crew.push(s.decks.hunters.shift()!);
  }

  /** Loose effects that say "now": discard down to the resource limit, return extra hunters. */
  enforceLimits() {
    const s = this.s, cfg = this.cfg();
    for (const p of s.players) {
      while (p.resources.length > cfg.maxResources) { const r = p.resources.pop()!; s.decks.resourceDiscard.push(r); this.emit('resourceDiscarded', { player: p.id, resource: r.card }); }
      while (p.crew.length > cfg.maxCrew) { const hid = p.crew.pop()!; s.decks.hunters.push(hid); this.emit('hunterReturned', { player: p.id, hunter: hid }); }
    }
  }

  standing(p: PlayerState) { return p.cash - this.cfg().blameCost * p.blame; }

  checkEnd(): boolean {
    const s = this.s, cfg = this.cfg();
    const rich = s.players.filter((p) => p.cash >= cfg.retireAt);
    if (rich.length) { this.endGame('retire', this.rank(rich, (p) => p.cash)); return true; }
    if (s.escapes >= cfg.collapseAt) { this.endGame('collapse', this.rank(s.players, (p) => this.standing(p))); return true; }
    return false;
  }

  /** Best by score, then fewest blame tokens, then most hunters; still tied players share the win. */
  rank(list: PlayerState[], score: (p: PlayerState) => number): PlayerId[] {
    const key = (p: PlayerState) => [score(p), -p.blame, p.crew.length];
    const best = list.reduce((a, b) => {
      const ka = key(a), kb = key(b);
      for (let i = 0; i < 3; i++) if (kb[i] !== ka[i]) return kb[i] > ka[i] ? b : a;
      return a;
    });
    const kb = key(best);
    return list.filter((p) => key(p).every((v, i) => v === kb[i])).map((p) => p.id);
  }

  endGame(reason: 'retire' | 'collapse' | 'exhausted', winners?: PlayerId[]) {
    const s = this.s;
    s.hunt = null;
    s.winners = winners ?? this.rank(s.players, (p) => this.standing(p));
    s.endReason = reason;
    s.phase = 'GAME_OVER';
    this.emit('gameOver', { reason, winners: s.winners, standings: Object.fromEntries(s.players.map((p) => [p.id, this.standing(p)])) });
  }

  betweenCan(p: PlayerState) {
    const b = this.s.between!, cfg = this.cfg();
    return {
      recruit: !b.recruited && p.crew.length < cfg.maxCrew && p.cash >= cfg.recruitCost && this.s.decks.hunters.length > 0,
      buy: !b.bought && p.resources.length < cfg.maxResources && p.cash >= cfg.resourceCost && this.s.decks.market.length > 0,
    };
  }

  skipIdleBetween() {
    const s = this.s, b = s.between!;
    while (b.index < b.order.length) {
      const c = this.betweenCan(this.p(b.order[b.index]));
      if (c.recruit || c.buy) return;
      b.index += 1; b.recruited = false; b.bought = false;
    }
    s.between = null;
    s.dealer = (s.dealer + 1) % s.players.length;
    this.startHunt();
  }

  onBetween(a: PA) {
    const s = this.s, b = s.between!, cfg = this.cfg();
    if (a.player !== b.order[b.index]) throw new IllegalAction('Not your turn.');
    const p = this.p(a.player);
    const can = this.betweenCan(p);
    if (a.type === 'recruit') {
      if (!can.recruit) throw new IllegalAction("You can't recruit now.");
      this.move(p.id, 'bank', cfg.recruitCost);
      this.drawHunters(p, 1);
      b.recruited = true;
      this.emit('recruited', { player: p.id, hunter: p.crew[p.crew.length - 1], cost: cfg.recruitCost });
    } else if (a.type === 'buyResource') {
      if (!can.buy || !s.decks.market[a.index]) throw new IllegalAction("You can't buy that.");
      this.move(p.id, 'bank', cfg.resourceCost);
      const [r] = s.decks.market.splice(a.index, 1);
      r.acquiredHunt = s.huntNo; // bought after this hunt: usable from the next one
      p.resources.push(r);
      b.bought = true;
      this.refillMarket();
      this.emit('bought', { player: p.id, resource: r.card, cost: cfg.resourceCost });
    } else if (a.type === 'pass') {
      b.recruited = true; b.bought = true;
    } else throw new IllegalAction('Recruit, buy or pass.');
    const again = this.betweenCan(p);
    if (!again.recruit && !again.buy) { b.index += 1; b.recruited = false; b.bought = false; }
    this.skipIdleBetween();
  }

  refillMarket() {
    const s = this.s;
    if (!s.decks.resources.length && s.decks.resourceDiscard.length) {
      s.decks.resources = shuffle(s, s.decks.resourceDiscard.splice(0).map((r) => ({ ...r, uses: s.cards.resources[r.card].uses })));
    }
    if (s.decks.resources.length) s.decks.market.push(s.decks.resources.shift()!);
  }

  drawResource(): ResourceInstance | null {
    const s = this.s;
    if (!s.decks.resources.length && s.decks.resourceDiscard.length) {
      s.decks.resources = shuffle(s, s.decks.resourceDiscard.splice(0).map((r) => ({ ...r, uses: s.cards.resources[r.card].uses })));
    }
    const r = s.decks.resources.shift();
    if (!r) return null;
    return { ...r, acquiredHunt: s.huntNo };
  }

  // ------------------------------------------------------------ anytime resources (peeking)
  isAnytimeResource(a: Extract<Action, { type: 'useResource' }>) {
    const pl = this.s.players.find((x) => x.id === a.player);
    const r = pl?.resources.find((x) => x.uid === a.resource);
    return !!r && this.s.cards.resources[r.card].effects.some((e) => e.on === 'manual');
  }

  useAnytime(p: PlayerId, uid: string) {
    const s = this.s, h = s.hunt;
    const r = this.p(p).resources.find((x) => x.uid === uid)!;
    if (!h || h.agreed || !canPeekNow(s)) throw new IllegalAction("You can't use that now.");
    if (!this.usable(p, uid, 'peekTrait')) throw new IllegalAction("You can't use that yet.");
    for (const e of s.cards.resources[r.card].effects) if (e.do === 'peekTrait') this.peek(p, e.index as number);
    this.spend(p, r);
  }

  peek(p: PlayerId, index: number) {
    const h = this.h;
    if (!h.traits[index - 1]) return;
    const list = (h.peeks[p] ??= []);
    if (!list.includes(index)) list.push(index);
    this.emit('traitPeeked', { player: p, index }); // the trait itself is only in that player's view
  }

  // ------------------------------------------------------------ triggers
  runTrigger(trigger: string, ctx: { self?: PlayerId; paid?: PlayerId[]; participants?: PlayerId[]; score?: HuntScore }) {
    const s = this.s;
    for (const src of sources(s, trigger, { traits: 'none' })) {
      const e = src.e as Effect & Record<string, unknown>;
      const self = src.kind === 'hunter' ? src.owner! : ctx.self;
      const pick = (who: unknown): PlayerId[] => {
        const inHunt = s.hunt ? s.hunt.inIds : s.players.map((p) => p.id);
        switch (who) {
          case 'self': return self ? [self] : [];
          case 'all': return s.players.map((p) => p.id);
          case 'active': return [...inHunt];
          case 'paid': return ctx.paid ?? [];
          case 'richest': case 'poorest': {
            const cash = s.players.map((p) => p.cash);
            const target = who === 'richest' ? Math.max(...cash) : Math.min(...cash);
            return [dealerOrder(s, s.players.filter((p) => p.cash === target).map((p) => p.id))[0]];
          }
          default: return [];
        }
      };
      switch (e.do) {
        case 'payToPot':
          for (const p of pick(e.who)) { const paid = s.hunt?.inIds.includes(p) ? this.payIn(p, e.amount as number) : this.move(p, 'pot', e.amount as number); this.emit('paidToPot', { player: p, amount: paid, card: src.card }); }
          break;
        case 'payToBank':
          for (const p of pick(e.who)) this.emit('paidToBank', { player: p, amount: this.move(p, 'bank', e.amount as number), card: src.card });
          break;
        case 'gainCash':
          for (const p of pick(e.who)) {
            if (e.ifPaid && !(ctx.paid ?? []).includes(p)) continue;
            this.emit('gainedCash', { player: p, amount: this.move('bank', p, e.amount as number), card: src.card });
          }
          break;
        case 'gainResource':
          for (const p of pick(e.who)) {
            for (let i = 0; i < ((e.count as number) ?? 1); i++) {
              const r = this.drawResource();
              if (!r) continue;
              const pl = this.p(p);
              if (pl.resources.length < this.cfg().maxResources) { pl.resources.push(r); this.emit('gainedResource', { player: p, resource: r.card, card: src.card }); }
              else s.hunt!.hoard.push({ player: p, drawn: r });
            }
          }
          break;
        case 'killHunter':
          if (e.who === 'leastContributor' && ctx.score && ctx.participants) {
            const min = Math.min(...ctx.score.totals.map((t) => t.total));
            for (const t of ctx.score.totals) if (t.total === min) this.killHunter(t.player, 'bite');
          }
          break;
        case 'peekTrait':
          if (self) this.peek(self, e.index as number);
          break;
        default: break; // other actions are read where they apply (scoring, legality, config)
      }
    }
  }
}

/**
 * Cash lost by leaving a shootout before roll `roll`: roll 1 free, roll 2 half
 * (rounded down to $5), roll 3 all but $10; plus `extra`; times `mul` (rounded down to $5).
 */
export function leaveLoss(cash: number, roll: number, extra = 0, mul = 1): number {
  let loss = roll === 1 ? 0 : roll === 2 ? Math.floor(cash / 2 / 5) * 5 : Math.max(0, cash - 10);
  loss += extra;
  if (mul !== 1) loss = Math.floor((loss * mul) / 5) * 5;
  return Math.min(loss, cash);
}

/** The third trait exists, is still face down, no deal has been accepted and no shootout has begun. */
export function canPeekNow(s: GameState): boolean {
  const h = s.hunt;
  if (!h || h.agreed || h.shootout || h.outcome) return false;
  return !!h.traits[2] && !h.traits[2].faceUp;
}


// ---------------------------------------------------------------- legal actions

/**
 * Every action `player` may take now. Where an action takes a free amount
 * (a raise, a split), a few representative concrete actions are listed; any
 * amount the rules allow is accepted by applyAction.
 */
export function legalActions(s: GameState, player: PlayerId): Action[] {
  if (s.phase === 'GAME_OVER') return [];
  const r = new Run(s, []);
  const out: Action[] = [];
  const pl = s.players.find((x) => x.id === player);
  if (!pl) return [];
  const h = s.hunt;
  // Resources usable at any time (peeking at the third trait).
  if (h && canPeekNow(s)) {
    for (const res of pl.resources) if (r.usable(player, res.uid, 'peekTrait') && s.cards.resources[res.card].effects.some((e) => e.on === 'manual') && !(h.peeks[player] ?? []).includes(3)) {
      out.push({ type: 'useResource', player, resource: res.uid });
    }
  }
  switch (s.phase) {
    case 'SETUP': {
      const dealt = s.setupDealt[player];
      if (!dealt || player in s.pendingSetup) break;
      for (const combo of combos(dealt, s.baseConfig.huntersKept)) out.push({ type: 'keepHunters', player, hunters: combo });
      break;
    }
    case 'CHOOSE_HUNTER':
      if (!(player in h!.pending)) for (const hid of pl.crew) out.push({ type: 'pickHunter', player, hunter: hid });
      break;
    case 'BET': {
      if (h!.toAct !== player) break;
      const cfg = r.cfg();
      const owe = r.owe(player);
      if (owe <= 0) out.push({ type: 'check', player }); else out.push({ type: 'call', player });
      if (h!.raisesThisRound < cfg.maxRaisesPerRound) {
        const room = pl.cash - owe;
        for (const amt of new Set([cfg.bigBlind, cfg.bigBlind * 2, room])) if (amt >= cfg.bigBlind && amt <= room) out.push({ type: 'raise', player, amount: amt });
      }
      if (!forbidden(s, 'bail', { round: h!.round })) out.push({ type: 'bail', player });
      break;
    }
    case 'PLAY_GEAR':
      if (h!.inIds.includes(player) && !(player in h!.pending)) for (const g of h!.hands[player]) out.push({ type: 'playGear', player, gear: g });
      break;
    case 'SOLO_PLAY':
      if (h!.inIds[0] === player) for (const g of h!.hands[player]) out.push({ type: 'playGear', player, gear: g });
      break;
    case 'DEAL': case 'LAST_SECOND_DEAL': {
      const d = h!.deal!;
      if (!d.players.includes(player)) break;
      if (d.proposals < d.limit) out.push({ type: 'proposeSplit', player, shares: evenSplit(r.purse(), dealerOrder(s, d.players)) });
      if (d.proposal && !d.accepted.includes(player)) out.push({ type: 'acceptSplit', player });
      if (d.kind === 'deal') out.push({ type: 'callOffDeal', player });
      out.push({ type: 'pass', player });
      break;
    }
    case 'SHOOTOUT_CHOICE': {
      const so = h!.shootout!;
      if (!so.standing.includes(player) || player in so.choices) break;
      const targets = r.targets(player);
      if (targets.length) for (const t of targets) out.push({ type: 'shootoutChoice', player, stay: true, target: t });
      else out.push({ type: 'shootoutChoice', player, stay: true, target: null });
      if (!forbidden(s, 'leave', { roll: so.roll })) {
        out.push({ type: 'shootoutChoice', player, stay: false });
        for (const res of pl.resources) if (r.usable(player, res.uid, 'freeLeave') || r.usable(player, res.uid, 'changeLeaveCash')) out.push({ type: 'shootoutChoice', player, stay: false, use: res.uid });
      }
      for (const g of r.playedShootoutGear(player, 'weapon')) out.push({ type: 'revealGear', player, gear: g });
      break;
    }
    case 'SHOOTOUT_DICE': {
      const so = h!.shootout!;
      if (!so.standing.includes(player) || so.passed.includes(player)) break;
      for (const g of r.playedShootoutGear(player, 'scope')) { out.push({ type: 'revealGear', player, gear: g, delta: 1 }); out.push({ type: 'revealGear', player, gear: g, delta: -1 }); }
      for (const res of pl.resources) if (r.usable(player, res.uid, 'reroll')) out.push({ type: 'useResource', player, resource: res.uid });
      out.push({ type: 'pass', player });
      break;
    }
    case 'SHOOTOUT_DEFEND': {
      const so = h!.shootout!;
      if (!so.standing.includes(player) || so.passed.includes(player)) break;
      if (!forbidden(s, 'armor')) for (const g of r.playedShootoutGear(player, 'armor')) out.push({ type: 'revealGear', player, gear: g });
      for (const res of pl.resources) if (r.usable(player, res.uid, 'preventKill')) out.push({ type: 'useResource', player, resource: res.uid });
      out.push({ type: 'pass', player });
      break;
    }
    case 'TAKE_THINGS': {
      const so = h!.shootout!;
      if (so.winner === player && so.takeFrom.length) out.push(...r.thingOptions(so.takeFrom[0]));
      break;
    }
    case 'BLAME': {
      const b = h!.blame!;
      if (b.voters.includes(player) && !(player in b.votes)) for (const t of b.voters) if (t !== player) out.push({ type: 'voteBlame', player, target: t });
      break;
    }
    case 'BLAME_REACT': {
      const b = h!.blame!;
      if (b.candidate !== player) break;
      for (const res of pl.resources) if (r.usable(player, res.uid, 'redirectBlame')) for (const t of b.voters) if (t !== player) out.push({ type: 'useResource', player, resource: res.uid, target: t });
      out.push({ type: 'pass', player });
      break;
    }
    case 'HOARD_SWAP':
      if (h!.hoard[0]?.player === player) { for (const res of pl.resources) out.push({ type: 'swapResource', player, discard: res.uid }); out.push({ type: 'pass', player }); }
      break;
    case 'BETWEEN_HUNTS': {
      const b = s.between!;
      if (b.order[b.index] !== player) break;
      const can = r.betweenCan(pl);
      if (can.recruit) out.push({ type: 'recruit', player });
      if (can.buy) s.decks.market.forEach((_, i) => out.push({ type: 'buyResource', player, index: i }));
      out.push({ type: 'pass', player });
      break;
    }
    default: break;
  }
  return out;
}

/** Who has something to do right now. */
export function playersToAct(s: GameState): PlayerId[] {
  return s.players.map((p) => p.id).filter((p) => legalActions(s, p).some((a) => a.type !== 'useResource' || s.phase === 'BLAME_REACT' || s.phase === 'SHOOTOUT_DICE' || s.phase === 'SHOOTOUT_DEFEND'));
}

export function evenSplit(purse: number, players: PlayerId[]): Record<PlayerId, number> {
  const base = Math.floor(purse / players.length);
  let rest = purse - base * players.length;
  return Object.fromEntries(players.map((p) => [p, base + (rest-- > 0 ? 1 : 0)]));
}

function combos<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [first, ...rest] = arr;
  return [...combos(rest, k - 1).map((c) => [first, ...c]), ...combos(rest, k)];
}

/** Read-only helpers for other modules (views, bots). */
export function effective(s: GameState) { return effectiveConfig(s); }
export function currentPurse(s: GameState) { return s.hunt ? s.pot + bounty(s) : s.pot; }
export function currentHitNumbers(s: GameState, p: PlayerId, roll: number) { return hitNumbers(s, p, roll); }
