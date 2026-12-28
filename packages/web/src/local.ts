/**
 * A solo game in the browser: one human (p1) against bots.
 * The interface only ever sees `viewFor(state, ME)`, the human's legal actions,
 * events (which hold no hidden information) and public card data.
 */
import {
  applyActionInPlace, botAct, buildCatalog, createGame, legalActions, playersToAct, randomTraits, viewFor,
  IllegalAction, type Action, type BotTraits, type Catalog, type GameEvent, type GameState, type PlayerView,
} from '@olj/engine';

export const ME = 'p1';
export const BOT_NAMES = ['Vex', 'Moss', 'Dutch', 'Kit'];
const SAVE_KEY = 'olj-solo-3h'; // hunters changed the saved state

export interface LogLine { id: number; hunt: number; ev: GameEvent }
/** A hand's result, shown until the player taps Continue. */
export interface Moment { id: number; ev: GameEvent }

interface Saved { state: GameState; traits: Record<string, BotTraits>; log: LogLine[]; n: number }

export interface Snapshot { view: PlayerView; legal: Action[]; log: LogLine[]; moment: Moment | null; error: string | null; over: boolean }

export class LocalGame {
  readonly cards: Catalog;
  state: GameState;
  private traits: Record<string, BotTraits>;
  private log: LogLine[];
  private moments: Moment[] = [];
  private n: number;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private error: string | null = null;
  private listeners = new Set<() => void>();
  private snap: Snapshot | null = null;
  private holdUntil = 0;

  constructor(saved: Saved) {
    this.state = saved.state; this.traits = saved.traits; this.log = saved.log; this.n = saved.n;
    this.cards = buildCatalog(['one']);
  }

  static start(name: string, bots: number): LocalGame {
    const players = [{ id: ME, name: name.trim() || 'You' }, ...BOT_NAMES.slice(0, bots).map((n, i) => ({ id: `p${i + 2}`, name: n }))];
    const { state, events } = createGame({ players, seed: Math.floor(Math.random() * 2 ** 31) });
    const traits: Record<string, BotTraits> = {};
    for (const p of players.slice(1)) traits[p.id] = randomTraits(Math.random);
    const g = new LocalGame({ state, traits, log: [], n: 1 });
    g.record(events);
    g.save();
    return g;
  }

  static load(data?: unknown): LocalGame | null {
    try {
      const d = (data ?? JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')) as Saved | null;
      if (!d?.state || d.state.v !== 3) return null;
      return new LocalGame(d);
    } catch { return null; }
  }

  static clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* no storage */ } }
  saved(): Saved { return { state: this.state, traits: this.traits, log: this.log.slice(-300), n: this.n }; }
  private save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.saved())); } catch { /* full or blocked */ } }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    if (this.listeners.size === 1) this.schedule();
    return () => { this.listeners.delete(fn); if (!this.listeners.size) this.clearTimers(); };
  };
  getSnapshot = (): Snapshot => {
    this.snap ??= {
      view: viewFor(this.state, ME), legal: legalActions(this.state, ME), log: this.log,
      moment: this.moments[0] ?? null, error: this.error,
      over: this.state.phase === 'GAME_OVER' || !!this.state.players.find((p) => p.id === ME)?.out,
    };
    return this.snap;
  };
  private changed() { this.snap = null; for (const fn of this.listeners) fn(); }

  act(a: Action): boolean {
    try { this.apply(a); this.error = null; return true; }
    catch (e) { if (e instanceof IllegalAction) { this.error = e.message; this.changed(); return false; } throw e; }
  }
  clearError() { if (this.error) { this.error = null; this.changed(); } }
  dismissMoment() { this.moments.shift(); this.changed(); this.schedule(); }

  private apply(a: Action) {
    const events = applyActionInPlace(this.state, a);
    this.record(events);
    this.save();
    this.changed();
    this.schedule();
  }

  private record(events: GameEvent[]) {
    for (const e of events) {
      if (e.type === 'bidsRevealed' || e.type === 'choicesRevealed' || e.type === 'huntersRevealed') this.holdUntil = Date.now() + 1400; // let the reveal land
      if (e.type === 'showdown' || e.type === 'lastOneIn') this.moments.push({ id: this.n++, ev: e });
    }
    this.log = [...this.log, ...events.map((ev) => ({ id: this.n++, hunt: this.state.huntNo, ev }))].slice(-500);
  }

  private clearTimers() { for (const t of this.timers) clearTimeout(t); this.timers = []; }

  /** Every bot that has to act locks in after its own short think. */
  private schedule() {
    this.clearTimers();
    const s = this.state;
    if (!this.listeners.size || s.phase === 'GAME_OVER' || this.moments.length) return;
    const wait = Math.max(0, this.holdUntil - Date.now());
    for (const p of playersToAct(s).filter((id) => id !== ME)) {
      this.timers.push(setTimeout(() => this.botTurn(p), wait + 500 + Math.random() * 1300));
    }
  }

  private botTurn(p: string) {
    const legal = legalActions(this.state, p);
    if (!legal.length) return;
    const a = botAct(viewFor(this.state, p), legal, this.cards, Math.random, this.traits[p]);
    const events = applyActionInPlace(this.state, a);
    this.record(events);
    this.save();
    this.changed();
    // a reveal starts a new phase: plan the next bot turns
    if (events.some((e) => e.type !== 'bidLocked' && e.type !== 'choiceLocked')) this.schedule();
  }
}
