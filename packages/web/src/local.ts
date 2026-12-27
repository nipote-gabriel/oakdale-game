/**
 * A solo game in the browser: one human (p1) against bots.
 * The interface only ever sees `viewFor(state, ME)`, the human's legal actions,
 * events (which hold no hidden information) and public card data.
 */
import {
  applyActionInPlace, botAct, buildCatalog, createGame, legalActions, playersToAct, randomTraits, viewFor,
  IllegalAction, type Action, type BotMemory, type BotTraits, type Catalog, type GameEvent, type GameState, type PlayerView,
} from '@olj/engine';

export const ME = 'p1';
export const BOT_NAMES = ['Vex', 'Moss', 'Dutch', 'Kit'];
const SAVE_KEY = 'olj-solo-1';

export interface LogLine { id: number; hunt: number; ev?: GameEvent; chat?: { who: string; text: string } }

export type Moment =
  | { id: number; kind: 'reveal'; ev: GameEvent; traits: string[] }
  | { id: number; kind: 'roll'; roll: number; events: GameEvent[] }
  | { id: number; kind: 'hunt'; start: GameEvent | null; end: GameEvent; events: GameEvent[] };

interface Saved { state: GameState; traits: Record<string, BotTraits>; mem: Record<string, BotMemory>; log: LogLine[]; huntEvents: GameEvent[]; n: number }

export interface Snapshot {
  view: PlayerView;
  legal: Action[];
  log: LogLine[];
  moment: Moment | null;
  clock: { endsAt: number; seconds: number } | null;
  error: string | null;
  over: boolean;
}

export class LocalGame {
  readonly cards: Catalog;
  state: GameState;
  private traits: Record<string, BotTraits>;
  private mem: Record<string, BotMemory>;
  private log: LogLine[] = [];
  private huntEvents: GameEvent[] = [];
  private moments: Moment[] = [];
  private n = 1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private clock: { key: string; endsAt: number; seconds: number } | null = null;
  private settled: Record<string, string> = {};
  private error: string | null = null;
  private listeners = new Set<() => void>();
  private snap: Snapshot | null = null;
  speed = 1;

  constructor(saved: Saved) {
    this.state = saved.state;
    this.traits = saved.traits;
    this.mem = saved.mem;
    this.log = saved.log;
    this.huntEvents = saved.huntEvents;
    this.n = saved.n;
    this.cards = buildCatalog(this.state.sets);
  }

  static start(name: string, bots: number): LocalGame {
    const players = [{ id: ME, name: name.trim() || 'You' }, ...BOT_NAMES.slice(0, bots).map((n, i) => ({ id: `p${i + 2}`, name: n }))];
    const state = createGame({ players, seed: Math.floor(Math.random() * 2 ** 31), sets: ['one'] });
    const traits: Record<string, BotTraits> = {};
    const mem: Record<string, BotMemory> = {};
    for (const p of players.slice(1)) { traits[p.id] = randomTraits(Math.random); mem[p.id] = {}; }
    const g = new LocalGame({ state, traits, mem, log: [], huntEvents: [], n: 1 });
    g.save();
    return g;
  }

  static load(data?: unknown): LocalGame | null {
    try {
      const raw = data ?? JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
      const d = raw as Saved | null;
      if (!d?.state || d.state.v !== 1) return null;
      return new LocalGame(d);
    } catch { return null; }
  }

  static clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* no storage */ } }

  saved(): Saved { return { state: this.state, traits: this.traits, mem: this.mem, log: this.log.slice(-400), huntEvents: this.huntEvents, n: this.n }; }
  private save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.saved())); } catch { /* full or blocked */ } }

  // ---------------------------------------------------------- subscription
  subscribe = (fn: () => void) => { this.listeners.add(fn); if (this.listeners.size === 1) this.schedule(); return () => { this.listeners.delete(fn); if (!this.listeners.size) clearTimeout(this.timer); }; };
  getSnapshot = (): Snapshot => {
    if (!this.snap) {
      this.snap = {
        view: viewFor(this.state, ME),
        legal: legalActions(this.state, ME),
        log: this.log,
        moment: this.moments[0] ?? null,
        clock: this.clock && { endsAt: this.clock.endsAt, seconds: this.clock.seconds },
        error: this.error,
        over: this.state.phase === 'GAME_OVER',
      };
    }
    return this.snap;
  };
  private changed() { this.snap = null; for (const fn of this.listeners) fn(); }

  // ---------------------------------------------------------- acting
  /** The human acts. Returns false (and shows why) if the action is not allowed. */
  act(a: Action): boolean {
    try { this.apply(a); this.error = null; return true; }
    catch (e) { if (e instanceof IllegalAction) { this.error = e.message; this.changed(); return false; } throw e; }
  }

  clearError() { if (this.error) { this.error = null; this.changed(); } }

  /** The human lets the deal clock run out now. */
  endClock() { if (this.clock) { this.clock.endsAt = Date.now(); this.schedule(); } }

  say(text: string) {
    this.log = [...this.log, { id: this.n++, hunt: this.state.huntNo, chat: { who: ME, text } }];
    this.changed();
    const d = this.state.hunt?.deal;
    const bots = (d?.players ?? this.state.players.map((p) => p.id)).filter((p) => p !== ME);
    if (!bots.length || Math.random() < 0.35) return;
    const who = bots[Math.floor(Math.random() * bots.length)];
    const t = this.traits[who];
    const lines = t.honesty < 0.4
      ? ['Trust me.', 'I would never.', 'Sure. Totally fair.', 'My Weapon is just for show.']
      : t.greed > 0.6 ? ['I carried this hunt.', 'I want more than that.', 'Talk is cheap. Make an offer.']
      : ['Fair enough.', "Let's not make this ugly.", 'Deal. Probably.', 'Nobody needs to get hurt.'];
    setTimeout(() => { this.log = [...this.log, { id: this.n++, hunt: this.state.huntNo, chat: { who, text: lines[Math.floor(Math.random() * lines.length)] } }]; this.changed(); }, 900);
  }

  dismissMoment() { this.moments.shift(); this.changed(); this.schedule(); }

  private apply(a: Action) {
    const events = applyActionInPlace(this.state, a);
    this.record(events);
    this.save();
    this.changed();
    this.schedule();
  }

  private record(events: GameEvent[]) {
    const lines: LogLine[] = [];
    let roll: { roll: number; events: GameEvent[] } | null = null;
    const flushRoll = () => { if (roll && roll.events.some((e) => e.type === 'rolled' || e.type === 'leave')) this.moments.push({ id: this.n++, kind: 'roll', ...roll }); roll = null; };
    for (const e of events) {
      if (e.type === 'huntStart') this.huntEvents = [];
      this.huntEvents.push(e);
      lines.push({ id: this.n++, hunt: this.state.huntNo, ev: e });
      if (e.type === 'choicesRevealed') { flushRoll(); roll = { roll: e.roll as number, events: [e] }; continue; }
      if (roll) {
        if (['shootoutRollStart', 'lastSecondDeal', 'shootoutEnd'].includes(e.type)) { if (e.type === 'shootoutEnd') roll.events.push(e); flushRoll(); }
        else roll.events.push(e);
      }
      if (e.type === 'reveal') {
        const traits = this.huntEvents.flatMap((x) => (x.type === 'traitDealt' && x.trait ? [x.trait as string] : x.type === 'traitFlipped' ? [x.trait as string] : []));
        this.moments.push({ id: this.n++, kind: 'reveal', ev: e, traits });
      }
      if (e.type === 'huntEnd') {
        flushRoll();
        this.moments.push({ id: this.n++, kind: 'hunt', start: this.huntEvents.find((x) => x.type === 'huntStart') ?? null, end: e, events: [...this.huntEvents] });
      }
    }
    flushRoll();
    this.log = [...this.log, ...lines].slice(-600);
  }

  // ---------------------------------------------------------- bots and clocks
  private delay() { return (550 + Math.random() * 450) / this.speed; }

  private schedule() {
    clearTimeout(this.timer);
    const s = this.state;
    if (!this.listeners.size || s.phase === 'GAME_OVER' || this.moments.length) return;
    if (s.phase === 'DEAL' || s.phase === 'LAST_SECOND_DEAL') {
      const d = s.hunt!.deal!;
      const key = `${s.huntNo}:${d.kind}:${s.hunt!.shootout?.roll ?? 0}`;
      if (this.clock?.key !== key) {
        const seconds = s.phase === 'DEAL' ? viewFor(s, ME).config.dealSeconds : viewFor(s, ME).config.lastSecondDealSeconds;
        this.clock = { key, endsAt: Date.now() + seconds * 1000, seconds };
        this.settled = {};
        this.changed();
      }
      const left = this.clock.endsAt - Date.now();
      if (left <= 0) { this.apply({ type: 'timeout' }); return; }
      const version = `${d.proposals}|${d.proposer}|${d.accepted.join(',')}`;
      const bot = d.players.find((p) => p !== ME && this.settled[p] !== version);
      if (bot) this.timer = setTimeout(() => this.dealBot(bot, version), Math.min(left, 900 + Math.random() * 900));
      else this.timer = setTimeout(() => this.schedule(), Math.min(left, 1000));
      return;
    }
    if (this.clock) { this.clock = null; this.changed(); }
    const bots = playersToAct(s).filter((p) => p !== ME);
    if (bots.length) this.timer = setTimeout(() => this.botTurn(bots[0]), this.delay());
  }

  private botTurn(p: string) {
    const s = this.state;
    const reacting = ['SHOOTOUT_DICE', 'SHOOTOUT_DEFEND', 'BLAME_REACT'].includes(s.phase);
    const legal = legalActions(s, p).filter((a) => a.type !== 'useResource' || reacting);
    if (!legal.length) return this.schedule();
    const peek = legalActions(s, p).find((a) => a.type === 'useResource' && s.phase === 'BET');
    const a = peek && Math.random() < 0.5 ? peek : botAct(viewFor(s, p), legal, this.cards, this.traits[p], Math.random, this.mem[p]);
    this.apply(a);
  }

  private dealBot(p: string, version: string) {
    const s = this.state;
    const d = s.hunt?.deal;
    if (!d || !d.players.includes(p)) return this.schedule();
    const legal = legalActions(s, p).filter((a) => a.type !== 'useResource');
    const a = botAct(viewFor(s, p), legal, this.cards, this.traits[p], Math.random, this.mem[p]);
    if (a.type === 'pass') this.settled[p] = version;
    this.apply(a);
  }
}
