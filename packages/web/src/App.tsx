import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { config as baseConfig, gearValues, previewScore, previewThreat, type Action, type Catalog, type PlayerView } from '@olj/engine';
import { LocalGame, ME, type Snapshot } from './local';
import { makeText, money, type Text } from './text';
import { GearCard, HunterCard, MonsterPoster, ResourceCard, TraitCard } from './cards';
import { SuitIcon } from './art';
import { Rules } from './rules';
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

  return (
    <div className="app">
      <TopBar ctx={ctx} onPanel={setPanel} onNew={onNew} />
      <LooseStrip ctx={ctx} />
      <main className="table">
        <section className="board">
          {h ? <Board ctx={ctx} /> : <Standings ctx={ctx} />}
        </section>
        <section className="side">
          <Prompt ctx={ctx} />
          <Players ctx={ctx} />
          <Ticker ctx={ctx} onMore={() => setPanel('log')} />
        </section>
      </main>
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
      <span className="pill">Pot {money(v.pot)}</span>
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

function Board({ ctx }: { ctx: Ctx }) {
  const { v, cards } = ctx;
  const h = v.hunt!;
  const hunters = v.players.filter((p) => p.inHunt).length;
  const adjusted = previewThreat(cards, baseConfig, known(v), hunters);
  return (
    <>
      <MonsterPoster cards={cards} id={h.monster.id} threat={h.monster.threat} adjusted={h.monster.threat === null ? null : adjusted} bounty={h.monster.bounty} hidden={h.monster.threat === null} />
      <div className="traits">
        {[0, 1, 2].map((i) => {
          const t = h.traits[i];
          return t ? <TraitCard key={i} cards={cards} id={t.id} index={i + 1} faceUp={t.faceUp} /> : <div key={i} className="trait empty"><small>Trait {i + 1}</small><span>Dealt in round {i + 1}</span></div>;
        })}
      </div>
      <MyArea ctx={ctx} />
    </>
  );
}

function MyArea({ ctx }: { ctx: Ctx }) {
  const { v, cards, act, snap } = ctx;
  const h = v.hunt!;
  const me = v.players.find((p) => p.id === ME)!;
  const [sel, setSel] = useState<string | null>(null);
  const hunter = h.myPick;
  const k = known(v);
  const values = hunter ? gearValues(cards, baseConfig, { ...k, hunter }, h.myHand) : {};
  const playable = new Set(snap.legal.filter((a) => a.type === 'playGear').map((a) => (a as { gear: string }).gear));
  const suit = hunter ? cards.hunters[hunter].suit : null;
  const flushAlive = !!suit && h.myPlayed.every((g) => cards.gear[g].suit === suit) && h.myHand.filter((g) => cards.gear[g].suit === suit).length >= 3 - h.myPlayed.length && h.myPlayed.length < 3;
  const total = hunter ? previewScore(cards, baseConfig, { ...k, hunter, gear: h.myPlayed }).total : null;
  const play = (g: string) => { if (act({ type: 'playGear', player: ME, gear: g })) setSel(null); };
  return (
    <div className="mine">
      <div className="mine-head">
        <h3>Your hand</h3>
        {total !== null && <span className="muted">Your total so far: <b>{total}</b>{h.myPlayed.length < 3 && ' (with Power)'}</span>}
      </div>
      {hunter && <HunterCard cards={cards} id={hunter} />}
      <div className="hand">
        {h.myHand.map((g) => (
          <GearCard key={g} cards={cards} id={g} value={hunter ? values[g] : undefined} flush={flushAlive && cards.gear[g].suit === suit}
            selected={sel === g} onClick={playable.has(g) ? () => (sel === g ? play(g) : setSel(g)) : undefined} />
        ))}
        {h.myHand.length === 0 && <p className="muted">{me.bailed ? 'You bailed this hunt.' : 'No cards in hand.'}</p>}
      </div>
      {playable.size > 0 && <p className="hint">{sel ? <>Tap again, or <button className="btn hot" onClick={() => play(sel)}>Play {cards.gear[sel].name}</button></> : 'Tap a card to play it face down.'}{flushAlive && ' Highlighted cards keep a flush (+6) alive.'}</p>}
      {h.myPlayed.length > 0 && (
        <>
          <h3>Played face down</h3>
          <div className="hand played">{h.myPlayed.map((g) => <GearCard key={g} cards={cards} id={g} value={hunter ? values[g] ?? gearValues(cards, baseConfig, { ...k, hunter }, [g])[g] : undefined} />)}</div>
        </>
      )}
      {me.resources.length > 0 && (
        <>
          <h3>Your resources</h3>
          <div className="resources">{me.resources.map((r) => {
            const use = snap.legal.find((a) => a.type === 'useResource' && a.resource === r.uid && v.phase !== 'BLAME_REACT');
            return <ResourceCard key={r.uid} cards={cards} id={r.card} uses={r.uses} onClick={use ? () => act(use) : undefined} label="Use now" />;
          })}</div>
        </>
      )}
    </div>
  );
}

function Players({ ctx }: { ctx: Ctx }) {
  const { v, cards, T } = ctx;
  const h = v.hunt;
  return (
    <div className="players">
      {v.players.map((p) => {
        const hunter = p.hunter ? cards.hunters[p.hunter] : null;
        const status = !h ? '' : p.bailed ? 'bailed' : p.allIn ? 'all in' : h.toAct === p.id ? 'to act' : p.hasActed ? 'ready' : '';
        return (
          <div key={p.id} className={`player${p.id === ME ? ' me' : ''}${h?.toAct === p.id ? ' turn' : ''}${p.bailed ? ' out' : ''}`}>
            <div className="prow">
              <b>{T.name(p.id)}</b>
              {v.dealer === p.id && <span className="badge" title="Dealer">D</span>}
              {status && <span className="status">{status}</span>}
              <span className="grow" />
              <b className="cash">{money(p.cash)}</b>
            </div>
            <div className="prow small">
              {hunter ? <><SuitIcon suit={hunter.suit} size={16} /><span>{hunter.name} · Power {hunter.power}</span></> : null}
              {p.roundBet > 0 && <span className="bet">bet {money(p.roundBet)}</span>}
            </div>
            <div className="prow small muted">
              <span>{p.crew.length} hunter{p.crew.length === 1 ? '' : 's'}</span>
              {p.resources.length > 0 && <span>· {p.resources.map((r) => cards.resources[r.card].name).join(', ')}</span>}
              {p.blame > 0 && <span className="blame">· blame {p.blame}</span>}
              {h && p.inHunt && p.playedCount > 0 && <span>· {p.playedCount} gear down</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Prompt({ ctx }: { ctx: Ctx }) {
  const { v, snap, T, act, cards } = ctx;
  const legal = snap.legal.filter((a) => a.type !== 'useResource' || v.phase === 'BLAME_REACT');
  const h = v.hunt;
  const me = v.players.find((p) => p.id === ME)!;
  const waitingOn = (ids: string[]) => ids.length ? `Waiting for ${ids.map((p) => T.name(p)).join(', ')}…` : 'Working it out…';
  const others = v.players.filter((p) => p.id !== ME);

  switch (v.phase) {
    case 'CHOOSE_HUNTER': {
      const picks = legal.filter((a): a is Extract<Action, { type: 'pickHunter' }> => a.type === 'pickHunter');
      if (!picks.length) return <div className="prompt"><h3>Hunter picked</h3><p>{waitingOn(others.filter((p) => !p.hasActed).map((p) => p.id))}</p></div>;
      return (
        <div className="prompt hot">
          <h3>Pick your hunter</h3>
          <p>Secretly choose who goes on this hunt. Check the monster's class against your hand.</p>
          <div className="choices">{picks.map((a) => <HunterCard key={a.hunter} cards={cards} id={a.hunter} onClick={() => act(a)} />)}</div>
        </div>
      );
    }
    case 'BET': return <BetPrompt ctx={ctx} legal={legal} />;
    case 'PLAY_GEAR': case 'SOLO_PLAY':
      if (legal.some((a) => a.type === 'playGear')) return <div className="prompt hot"><h3>{v.phase === 'SOLO_PLAY' ? 'You hunt alone' : `Round ${h!.round}: play a gear card`}</h3><p>Choose a card from your hand below. It goes face down.</p></div>;
      return <div className="prompt"><h3>Round {h!.round}</h3><p>{waitingOn(v.players.filter((p) => p.inHunt && !p.hasActed && p.id !== ME).map((p) => p.id))}</p></div>;
    case 'DEAL': case 'LAST_SECOND_DEAL':
      return <div className="prompt"><h3>{v.phase === 'DEAL' ? 'The others are making a deal' : 'A last-second deal'}</h3><p>You're out of this one. Watch the log.</p></div>;
    case 'SHOOTOUT_CHOICE': case 'SHOOTOUT_DICE': case 'SHOOTOUT_DEFEND': case 'TAKE_THINGS':
      return <div className="prompt"><h3>Shootout</h3><p>You're not in it. Shots are being fired.</p></div>;
    case 'BLAME': case 'BLAME_REACT': case 'HOARD_SWAP':
      if (legal.length) return <div className="prompt hot"><h3>{v.phase === 'BLAME' ? 'Who gets the blame?' : v.phase === 'HOARD_SWAP' ? 'Your resources are full' : 'You are being blamed'}</h3>
        {v.phase === 'HOARD_SWAP' && <p>Swap one of yours for the new resource, or pass on it.</p>}
        <div className="row">{legal.map((a, i) => <button key={i} className="btn" onClick={() => act(a)}>{T.action(a)}</button>)}</div></div>;
      return <div className="prompt"><p>{waitingOn([])}</p></div>;
    case 'BETWEEN_HUNTS': {
      const mine = v.between?.current === ME;
      if (!mine) return <div className="prompt"><h3>Between hunts</h3><p>{v.between?.current ? `${T.name(v.between.current)} is shopping…` : 'Next hunt coming up.'}</p></div>;
      const buys = legal.filter((a): a is Extract<Action, { type: 'buyResource' }> => a.type === 'buyResource');
      const recruit = legal.find((a) => a.type === 'recruit');
      return (
        <div className="prompt hot">
          <h3>Between hunts</h3>
          <p>You have {money(me.cash)}. You may recruit once and buy once.</p>
          <div className="market">
            {v.market.map((r, i) => {
              const a = buys.find((b) => b.index === i);
              return <ResourceCard key={r.uid} cards={cards} id={r.card} onClick={a ? () => act(a) : undefined} label={`Buy ${money(v.config.resourceCost)}`} />;
            })}
          </div>
          <div className="row">
            {recruit && <button className="btn" onClick={() => act(recruit)}>Recruit a hunter ({money(v.config.recruitCost)})</button>}
            <button className="btn hot" onClick={() => act({ type: 'pass', player: ME })}>Done</button>
          </div>
        </div>
      );
    }
    default: return null;
  }
}

function BetPrompt({ ctx, legal }: { ctx: Ctx; legal: Action[] }) {
  const { v, T, act } = ctx;
  const h = v.hunt!;
  const me = v.players.find((p) => p.id === ME)!;
  const owe = h.currentBet - me.roundBet;
  const raises = legal.filter((a): a is Extract<Action, { type: 'raise' }> => a.type === 'raise');
  const min = v.config.bigBlind, max = me.cash - Math.max(0, owe);
  const [amount, setAmount] = useState(min);
  if (h.toAct !== ME) return <div className="prompt"><h3>Round {h.round} betting</h3><p>{h.toAct ? `${T.name(h.toAct)} is deciding…` : '…'}</p></div>;
  const check = legal.find((a) => a.type === 'check'), call = legal.find((a) => a.type === 'call'), bail = legal.find((a) => a.type === 'bail');
  const amt = Math.max(min, Math.min(max, amount));
  return (
    <div className="prompt hot">
      <h3>Your bet — round {h.round}</h3>
      <p>{owe > 0 ? <>It's {money(owe)} to call. </> : 'Nothing to call. '}Pot {money(v.pot)}, purse if caught {money(v.purse)}.</p>
      <div className="row">
        {check && <button className="btn hot" onClick={() => act(check)}>Check</button>}
        {call && <button className="btn hot" onClick={() => act(call)}>{owe >= me.cash ? `Call all in (${money(me.cash)})` : `Call ${money(owe)}`}</button>}
        {bail && <button className="btn" onClick={() => act(bail)}>Bail</button>}
      </div>
      {raises.length > 0 && max >= min && (
        <div className="raise">
          <label htmlFor="raise">Raise by {money(amt)}</label>
          <input id="raise" type="range" min={min} max={max} step={5} value={amt} onChange={(e) => setAmount(Number(e.target.value))} />
          <button className="btn" onClick={() => act({ type: 'raise', player: ME, amount: amt })}>Raise {money(amt)}</button>
        </div>
      )}
    </div>
  );
}

function Ticker({ ctx, onMore }: { ctx: Ctx; onMore: () => void }) {
  const lines = ctx.snap.log.slice(-40).map((l) => ({ l, text: l.chat ? `${ctx.T.name(l.chat.who)}: “${l.chat.text}”` : l.ev ? ctx.T.event(l.ev) : null })).filter((x) => x.text).slice(-6);
  return (
    <div className="ticker">
      <div className="ticker-head"><h3>What just happened</h3><button className="btn small" onClick={onMore}>Full log</button></div>
      {lines.map(({ l, text }) => <p key={l.id} className={l.chat ? 'chat' : ''}>{text}</p>)}
    </div>
  );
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
