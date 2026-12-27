import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Action, Catalog, PlayerView } from '@olj/engine';
import { LocalGame, ME, type Snapshot } from './local';
import { makeText, money, type Text } from './text';
import { Rules } from './rules';
import { PokerTable, TurnSheet } from './table';
import { DealScreen, GameOver, MomentView, SetupScreen, ShootoutScreen } from './overlays';

let current: LocalGame | null = null;
export const currentGame = () => current;

export function App({ initial }: { initial?: unknown }) {
  const [game, setGame] = useState<LocalGame | null>(() => LocalGame.load(initial));
  current = game;
  if (!game) return <Start onStart={(name, bots) => setGame(LocalGame.start(name, bots))} />;
  return <Game key={game.state.seed} game={game} onNew={() => { LocalGame.clearSave(); setGame(null); }} />;
}

function Start({ onStart }: { onStart: (name: string, bots: number) => void }) {
  const [name, setName] = useState('');
  const [bots, setBots] = useState(3);
  return (
    <div className="start">
      <div className="start-card">
        <p className="kicker">A bluffing and dealmaking card game</p>
        <h1>One Last Job</h1>
        <p>Hunt monsters with a crew you can't trust. Bet like poker, split the purse before anyone sees the cards, and settle the rest with dice.</p>
        <form onSubmit={(e) => { e.preventDefault(); onStart(name, bots); }}>
          <label htmlFor="name">Your name</label>
          <input id="name" value={name} maxLength={16} placeholder="You" onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <label htmlFor="bots">Bots at the table</label>
          <div className="seg" id="bots" role="radiogroup">
            {[2, 3, 4].map((n) => <button type="button" key={n} role="radio" aria-checked={bots === n} className={bots === n ? 'on' : ''} onClick={() => setBots(n)}>{n} bots</button>)}
          </div>
          <button className="btn hot big" type="submit">Deal me in</button>
        </form>
      </div>
      <div className="start-rules"><Rules /></div>
    </div>
  );
}

export interface Ctx { game: LocalGame; snap: Snapshot; v: PlayerView; T: Text; cards: Catalog; act: (a: Action) => boolean }

function Game({ game, onNew }: { game: LocalGame; onNew: () => void }) {
  const snap = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const v = snap.view;
  const T = useMemo(() => makeText(game.cards, v), [game, v]);
  const [panel, setPanel] = useState<null | 'log' | 'rules'>(null);
  const ctx: Ctx = { game, snap, v, T, cards: game.cards, act: (a) => game.act(a) };
  const h = v.hunt;
  const so = h?.shootout;
  const inDeal = !!h?.deal?.players.includes(ME);
  const inShootout = !!so?.dealPlayers.includes(ME) && ['SHOOTOUT_CHOICE', 'SHOOTOUT_DICE', 'SHOOTOUT_DEFEND', 'TAKE_THINGS', 'LAST_SECOND_DEAL', 'BLAME', 'BLAME_REACT'].includes(v.phase);
  useEffect(() => { if (snap.error) { const t = setTimeout(() => game.clearError(), 3500); return () => clearTimeout(t); } }, [snap.error, game]);

  let overlay = null;
  if (snap.moment) overlay = <MomentView ctx={ctx} m={snap.moment} />;
  else if (snap.over) overlay = <GameOver ctx={ctx} onNew={onNew} />;
  else if (v.phase === 'SETUP') overlay = <SetupScreen ctx={ctx} />;
  else if (inDeal) overlay = <DealScreen ctx={ctx} />;
  else if (inShootout) overlay = <ShootoutScreen ctx={ctx} />;
  else overlay = <TurnSheet ctx={ctx} />;

  return (
    <div className="app">
      <TopBar ctx={ctx} onPanel={setPanel} onNew={onNew} />
      <LooseStrip ctx={ctx} />
      <PokerTable ctx={ctx} />
      {overlay}
      {panel && (
        <div className="drawer" role="dialog" aria-label={panel === 'log' ? 'Game log' : 'Rules'}>
          <div className="drawer-head"><h2>{panel === 'log' ? 'Game log' : 'Rules'}</h2><button className="btn" onClick={() => setPanel(null)}>Close</button></div>
          <div className="drawer-body">{panel === 'log' ? <Log ctx={ctx} /> : <><Rules /><QuitButton onNew={onNew} /></>}</div>
        </div>
      )}
      {snap.error && <div className="toast" role="alert">{snap.error}</div>}
    </div>
  );
}

function TopBar({ ctx, onPanel, onNew }: { ctx: Ctx; onPanel: (p: 'log' | 'rules') => void; onNew: () => void }) {
  const { v } = ctx;
  const me = v.players.find((p) => p.id === ME)!;
  void onNew;
  return (
    <header className="topbar">
      <b className="logo">One Last Job</b>
      <span className="pill">Hunt {Math.max(1, v.huntNo)}</span>
      <span className="pill hot">You {money(me.cash)}</span>
      <span className="grow" />
      <button className="btn" onClick={() => onPanel('log')}>Log</button>
      <button className="btn" onClick={() => onPanel('rules')}>Rules</button>
    </header>
  );
}

function LooseStrip({ ctx }: { ctx: Ctx }) {
  const { v, cards } = ctx;
  return (
    <div className="loose">
      <b>{v.escapes} of {v.config.collapseAt} escaped</b>
      {v.loose.length === 0 ? <span className="muted">Nothing on the loose yet.</span> : v.loose.map((l) => <span key={l.id} className="loose-item"><b>{l.name}:</b> {l.text}</span>)}
      {v.nextMonsterSize && <span className="next">Next monster: {v.nextMonsterSize}</span>}
      {void cards}
    </div>
  );
}

/** What this player can see, as input to the score previews. */
export function known(v: PlayerView) {
  const h = v.hunt!;
  return { monster: h.monster.id, traits: h.traits.flatMap((t) => (t.id ? [t.id] : [])), loose: v.loose.map((l) => l.id), raisesThisHunt: h.raisesThisHunt, huntsCompleted: 0 };
}

function Log({ ctx }: { ctx: Ctx }) {
  const lines = ctx.snap.log.map((l) => ({ l, text: l.chat ? `${ctx.T.name(l.chat.who)}: “${l.chat.text}”` : l.ev ? ctx.T.event(l.ev) : null })).filter((x) => x.text);
  let last = -1;
  return (
    <div className="log">
      {lines.map(({ l, text }) => {
        const head = l.hunt !== last ? <h4 key={`h${l.id}`}>Hunt {l.hunt || 1}</h4> : null;
        last = l.hunt;
        return <div key={l.id}>{head}<p className={l.chat ? 'chat' : ''}>{text}</p></div>;
      }).reverse()}
    </div>
  );
}

export function Standings({ ctx }: { ctx: Ctx }) {
  const { v, T } = ctx;
  const rows = [...v.players].map((p) => ({ p, standing: p.cash - v.config.blameCost * p.blame })).sort((a, b) => b.standing - a.standing);
  return (
    <div className="standings">
      <h2>Standings</h2>
      <p className="muted">Retire at {money(v.config.retireAt)}. Standing is cash minus {money(v.config.blameCost)} per blame.</p>
      <table>
        <thead><tr><th>Player</th><th>Cash</th><th>Blame</th><th>Standing</th></tr></thead>
        <tbody>{rows.map(({ p, standing }) => <tr key={p.id} className={p.id === ME ? 'me' : ''}><td>{T.name(p.id)}</td><td>{money(p.cash)}</td><td>{p.blame}</td><td><b>{money(standing)}</b></td></tr>)}</tbody>
      </table>
      <div className="bar-list">{rows.map(({ p }) => <div key={p.id} className="bar-row"><span>{T.name(p.id)}</span><div className="bar"><i style={{ width: `${Math.min(100, (100 * p.cash) / v.config.retireAt)}%` }} /></div></div>)}</div>
    </div>
  );
}

function QuitButton({ onNew }: { onNew: () => void }) {
  const [sure, setSure] = useState(false);
  return <div className="row"><button className="btn danger" onClick={() => (sure ? onNew() : setSure(true))}>{sure ? 'Tap again to quit this game' : 'Quit and start a new game'}</button></div>;
}
