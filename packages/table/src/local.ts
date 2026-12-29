import { apply, createGame, Illegal, rand, toAct, view, type Action, type Ev, type State, type View } from './engine';
import { botAct, makeBot, type Bot } from './bots';

export const ME = 'me';
const BOT_NAMES = ['Vex', 'Moss', 'Dutch', 'Kit'];
const SAVE_KEY = 'under-the-table-5'; // scores, entry fee, shared board

export interface Line { id: number; round: number; ev: Ev }
/** A moment to stop and look at: a showdown, a deal, or a lone taker. */
export interface Moment { id: number; ev: Ev; extra?: Ev[] }
interface Saved { state: State; bots: Record<string, Bot>; log: Line[]; n: number }
export interface Snap { v: View; log: Line[]; moment: Moment | null; error: string | null }

export class LocalGame {
  state: State; bots: Record<string, Bot>; log: Line[]; n: number;
  private moments: Moment[] = [];
  private error: string | null = null;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private listeners = new Set<() => void>();
  private snap!: Snap;

  private constructor(d: Saved) { this.state = d.state; this.bots = d.bots; this.log = d.log; this.n = d.n; this.refresh(); }

  static start(bots: number): LocalGame {
    const seed = (Math.random() * 2 ** 31) | 0;
    const names = [{ id: ME, name: 'You' }, ...BOT_NAMES.slice(0, bots).map((name, i) => ({ id: `bot${i + 1}`, name }))];
    const { state, events } = createGame(seed, names);
    const r = () => rand(state);
    const g = new LocalGame({ state, bots: Object.fromEntries(names.slice(1).map((p) => [p.id, makeBot(r)])), log: [], n: 0 });
    g.record(events); g.save(); return g;
  }
  saved(): Saved { return { state: this.state, bots: this.bots, log: this.log, n: this.n }; }
  static load(data?: unknown): LocalGame | null {
    try {
      const d = (data ?? JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')) as Saved | null;
      return d?.state?.players ? new LocalGame(d) : null;
    } catch { return null; }
  }
  static clear() { try { localStorage.removeItem(SAVE_KEY); } catch { /* no storage */ } }
  private save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.saved())); } catch { /* blocked */ } }

  subscribe(fn: () => void) { this.listeners.add(fn); this.schedule(); return () => { this.listeners.delete(fn); }; }
  get = () => this.snap;
  private refresh() { this.snap = { v: view(this.state, ME), log: this.log, moment: this.moments[0] ?? null, error: this.error }; }
  private emit() { this.refresh(); this.save(); for (const f of this.listeners) f(); }

  private record(ev: Ev[]) {
    for (const e of ev) this.log.push({ id: ++this.n, round: this.state.round, ev: e });
    if (this.log.length > 400) this.log = this.log.slice(-400);
    // group what happened at the end of a round into one moment
    const end = ev.findIndex((e) => e.type === 'reveal' || e.type === 'deal' || (e.type === 'take' && (e.why === 'alone' || e.why === 'folds' || e.why === 'unopposed')) || (e.type === 'carry' && (e.why === 'nobody' || e.why === 'folds')));
    if (end >= 0) this.moments.push({ id: this.n, ev: ev[end], extra: ev.slice(end + 1) });
  }

  act(a: Action extends infer A ? (A extends Action ? Omit<A, 'player'> : never) : never) {
    try { this.record(apply(this.state, { ...a, player: ME } as Action)); this.error = null; }
    catch (e) { if (e instanceof Illegal) this.error = e.message; else throw e; }
    this.emit(); this.schedule();
  }
  dismiss() { this.moments.shift(); this.emit(); this.schedule(); }
  clearError() { this.error = null; this.emit(); }

  /** Bots take a moment to think. Everything waits while a moment is on screen. */
  private schedule() {
    if (!this.listeners.size || this.moments.length || this.state.phase === 'OVER') return;
    for (const id of toAct(this.state)) {
      if (id === ME || this.timers.has(id)) continue;
      const t = setTimeout(() => {
        this.timers.delete(id);
        if (this.moments.length || !toAct(this.state).includes(id)) return this.schedule();
        this.record(apply(this.state, botAct(view(this.state, id), this.bots[id], () => rand(this.state))));
        this.emit(); this.schedule();
      }, 500 + Math.random() * 1200);
      this.timers.set(id, t);
    }
  }
}
