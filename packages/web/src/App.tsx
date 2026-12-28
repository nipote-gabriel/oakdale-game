import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Action, Catalog, PlayerView } from '@olj/engine';
import { LocalGame, ME, type Snapshot } from './local';
import { makeText, money, type Text } from './text';
import { Rules } from './rules';
import { PokerTable } from './table';
import { GameOver, PickHunter, ResultScreen } from './overlays';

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
        <p className="kicker">A two-card bluffing game</p>
        <h1>One Last Job</h1>
        <p>Two cards each. A monster worth a bounty. Traits flip and change every hand. Bid in secret, show at once, and match the top bid or fold.</p>
        <form onSubmit={(e) => { e.preventDefault(); onStart(name, bots); }}>
          <label htmlFor="name">Your name</label>
          <input id="name" value={name} maxLength={16} placeholder="You" onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <label htmlFor="bots">Bots at the table</label>
          <div className="seg" id="bots" role="radiogroup">
            {[1, 2, 3, 4].map((n) => <button type="button" key={n} role="radio" aria-checked={bots === n} className={bots === n ? 'on' : ''} onClick={() => setBots(n)}>{n}</button>)}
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
  useEffect(() => { if (snap.error) { const t = setTimeout(() => game.clearError(), 3500); return () => clearTimeout(t); } }, [snap.error, game]);

  const overlay = snap.moment ? <ResultScreen ctx={ctx} m={snap.moment} /> : snap.over ? <GameOver ctx={ctx} onNew={onNew} /> : v.phase === 'PICK' && snap.legal.length ? <PickHunter ctx={ctx} /> : null;
  const me = v.players.find((p) => p.id === ME)!;
  return (
    <div className="app">
      <header className="topbar">
        <b className="logo">One Last Job</b>
        <span className="pill">Hunt {v.huntNo} of {v.hunts}</span>
        <span className="pill hot">You {money(me.cash)}</span>
        <span className="grow" />
        <button className="btn" onClick={() => setPanel('log')}>Log</button>
        <button className="btn" onClick={() => setPanel('rules')}>Rules</button>
      </header>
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

function Log({ ctx }: { ctx: Ctx }) {
  const lines = ctx.snap.log.map((l) => ({ l, text: ctx.T.event(l.ev) })).filter((x) => x.text);
  return <div className="log">{[...lines].reverse().map(({ l, text }) => <p key={l.id}>{text}</p>)}</div>;
}

export function Standings({ ctx }: { ctx: Ctx }) {
  const { v, T } = ctx;
  const rows = [...v.players].sort((a, b) => b.cash - a.cash);
  const top = Math.max(1, ...rows.map((p) => p.cash));
  return (
    <div className="standings">
      <div className="bar-list">{rows.map((p) => (
        <div key={p.id} className={`bar-row${p.id === ME ? ' me' : ''}`}>
          <span>{T.name(p.id)}</span>
          <div className="bar"><i style={{ width: `${(100 * p.cash) / top}%` }} /></div>
          <b>{p.out ? 'out' : money(p.cash)}</b>
        </div>
      ))}</div>
    </div>
  );
}

function QuitButton({ onNew }: { onNew: () => void }) {
  const [sure, setSure] = useState(false);
  return <div className="row"><button className="btn danger" onClick={() => (sure ? onNew() : setSure(true))}>{sure ? 'Tap again to quit this game' : 'Quit and start a new game'}</button></div>;
}
