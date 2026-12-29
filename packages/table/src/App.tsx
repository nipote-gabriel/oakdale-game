import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CONFIG, handValue, points, type Card, type Ev, type View } from './engine';
import { LocalGame, ME, type Moment } from './local';

let current: LocalGame | null = null;
export const currentGame = () => current;

export function App({ initial }: { initial?: unknown }) {
  const [game, setGame] = useState<LocalGame | null>(() => (current = LocalGame.load(initial ?? undefined)));
  if (!game) return <Start onStart={(n) => setGame((current = LocalGame.start(n)))} />;
  return <Game key={game.state.rng ^ game.n} game={game} onNew={() => { LocalGame.clear(); current = null; setGame(null); }} />;
}

function Start({ onStart }: { onStart: (bots: number) => void }) {
  const [n, setN] = useState(2);
  return (
    <main className="start">
      <section className="start-card">
        <p className="kicker">A bluffing card game</p>
        <h1>Under the Table</h1>
        <p>Two cards flip in the middle. Pay 5 points to lay up to four of yours face down and win them. Bluff with blanks, cut a deal, or back down.</p>
        <p className="label">Bots to play against</p>
        <div className="seg">{[1, 2, 3, 4].map((k) => <button key={k} className={k === n ? 'on' : ''} onClick={() => setN(k)}>{k}</button>)}</div>
        <button className="btn hot big" onClick={() => onStart(n)}>Deal me in</button>
      </section>
      <section className="panel"><Rules /></section>
    </main>
  );
}

export function Rules() {
  return (
    <div className="rules">
      <h2>How to play</h2>
      <p>You hold <b>18 cards</b>: 10 numbered cards (2 to 11, in green, blue, red and yellow) and 8 blanks. The middle deck has 40 cards. Each card in the middle is worth its number in points. You start with <b>25 points</b>.</p>
      <h3>A round</h3>
      <ol>
        <li><b>Two middle cards flip.</b></li>
        <li><b>Lay 0 to 4 cards face down,</b> everyone at once. Laying cards <b>costs 5 points</b>, which go into the pot. Laying none is free. You see how many the others laid, not which.</li>
        <li><b>Deals.</b> In turn, each player who laid cards and isn't in a deal yet may offer one to <b>any players they pick</b>: who takes which middle card. Only those players have to accept, so nobody else can veto it. There can be several alliances.
          <ul><li>A deal with everyone still in: the middle is split, the pot is shared, and nobody shows.</li>
          <li>Alliance members can still back out before the fight (see below).</li>
          <li>Otherwise it's an <b>alliance</b>: its members play <b>one hand from all their laid cards</b> (plus the middle), and split the middle as agreed if it wins.</li></ul></li>
        <li><b>Fight or back down.</b> Everyone still in chooses at once, alliance members too. Backing down loses your cards. If you back out of an alliance, your partners carry on without you and take the cards you were promised; if they all back out, the alliance is gone. Fighting risks your cards: the best hand takes the middle and the pot.</li>
        <li><b>Battle.</b> The winner attacks every numbered card the losers laid. Roll two dice: <b>at or above the card's number kills it</b>, and the winner scores it. A card that survives is just discarded.</li>
      </ol>
      <p>Best to worst: win a showdown, take a deal, back down, lose a showdown.</p>
      <p>If only one player is left in, they take the middle and the pot. If nobody is, or the best hands tie, the middle and the pot stay for the next round. Laid cards are used up whatever happens.</p>
      <h3>Best hand</h3>
      <p>Your hand is the cards you laid <b>plus the middle cards</b>, which everyone shares.</p>
      <ol>
        <li><b>3 of a kind</b>: three cards of the same number (four beats three).</li>
        <li><b>3 of a color</b>: three cards of the same color (more beats fewer).</li>
        <li><b>3 in a row</b>: three numbers in a row (a longer run beats a shorter one).</li>
        <li><b>Pair</b>: two of the same number.</li>
        <li><b>High card.</b></li>
      </ol>
      <p>Same kind of hand? The higher number wins, then compare the rest of your cards, highest first. Still tied: nobody wins and the middle stays.</p>
      <p>Blanks count for nothing. They bluff: the others only see how many cards you laid.</p>
      <h3>Winning</h3>
      <p>When the middle deck runs out, the most points wins. If you have fewer than 5 points, you can't lay cards. The game also ends when fewer than two players can.</p>
    </div>
  );
}

// ---------- cards ----------
const COLOR_NAME: Record<string, string> = { green: 'green', blue: 'blue', red: 'red', yellow: 'yellow' };
const cardName = (c: Card) => (c.rank === null ? 'blank' : `${COLOR_NAME[c.color!]} ${c.rank}`);
const cardsName = (cs: Card[]) => cs.map(cardName).join(', ');

function CardFace({ c, size = 'md', on, onClick, disabled, tag }: { c: Card; size?: 'sm' | 'md' | 'lg'; on?: boolean; onClick?: () => void; disabled?: boolean; tag?: string }) {
  const cls = `card ${size} ${c.color ?? 'blank'}${on ? ' on' : ''}`;
  const body = c.rank === null
    ? <span className="blank-mark">blank</span>
    : <><span className="corner">{c.rank}</span><span className="big">{c.rank}</span><span className="pip" /></>;
  if (onClick) return <button className={cls} onClick={onClick} disabled={disabled} aria-pressed={on} aria-label={cardName(c)}>{body}{tag && <i className="tag">{tag}</i>}</button>;
  return <div className={cls} aria-label={cardName(c)}>{body}{tag && <i className="tag">{tag}</i>}</div>;
}
function Die({ n }: { n: number }) {
  const spots: Record<number, [number, number][]> = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] };
  return <svg className="die" viewBox="0 0 4 4" aria-hidden="true"><rect x="0.2" y="0.2" width="3.6" height="3.6" rx="0.7" />{spots[n].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="0.36" />)}</svg>;
}
const Back = ({ size = 'sm' }: { size?: 'sm' | 'xs' }) => <div className={`card back ${size}`} aria-hidden="true" />;

// ---------- the game ----------
function Game({ game, onNew }: { game: LocalGame; onNew: () => void }) {
  const snap = useSyncExternalStore((f) => game.subscribe(f), game.get);
  const { v, moment } = snap;
  const [panel, setPanel] = useState<null | 'rules' | 'log'>(null);
  useEffect(() => { if (snap.error) { const t = setTimeout(() => game.clearError(), 2600); return () => clearTimeout(t); } }, [snap.error, game]);
  const name = (id: string) => v.players.find((p) => p.id === id)?.name ?? id;
  const me = v.players.find((p) => p.id === ME)!;
  const others = v.players.filter((p) => p.id !== ME);
  const last = [...snap.log].reverse().map((l) => say(l.ev, name)).find(Boolean) ?? '';
  return (
    <div className="app">
      <header className="top">
        <b className="logo">Under the Table</b>
        <span className="pill">{v.phase === 'OVER' ? 'Game over' : `Round ${v.round} of ${v.rounds}`}</span>
        <span className="pill hot">You {me.points} pts</span>
        <span className="grow" />
        <button className="btn sm" onClick={() => setPanel('log')}>Log</button>
        <button className="btn sm" onClick={() => setPanel('rules')}>Rules</button>
      </header>
      <main className="table">
        <div className="seats">{others.map((p) => <Seat key={p.id} p={p} v={v} />)}</div>
        <Middle v={v} />
        <p className="caption" aria-live="polite">{last}</p>
        <Mine v={v} />
        <Actions v={v} game={game} name={name} />
      </main>
      {moment ? <MomentSheet m={moment} v={v} name={name} onDone={() => game.dismiss()} />
        : v.phase === 'OVER' ? <Over v={v} onNew={onNew} /> : null}
      {panel && (
        <div className="drawer" role="dialog" aria-label={panel}>
          <div className="drawer-head"><h2>{panel === 'log' ? 'Game log' : 'Rules'}</h2><button className="btn sm dark" onClick={() => setPanel(null)}>Close</button></div>
          <div className="drawer-body">
            {panel === 'log'
              ? [...snap.log].reverse().map((l) => ({ l, t: say(l.ev, name) })).filter((x) => x.t).map(({ l, t }) => <p key={l.id} className="log-line"><small>R{l.round}</small> {t}</p>)
              : <><Rules /><Quit onNew={onNew} /></>}
          </div>
        </div>
      )}
      {snap.error && <div className="toast" role="alert">{snap.error}</div>}
    </div>
  );
}

function Seat({ p, v }: { p: View['players'][number]; v: View }) {
  let status = '';
  const al = v.alliances.find((a) => a.members.includes(p.id));
  if (v.phase === 'PLAY') status = p.waiting ? 'thinking…' : p.handSize || p.laid ? 'locked in' : 'out of cards';
  if (v.phase === 'PROPOSE') status = p.waiting ? 'thinking about a deal…' : '';
  if (v.phase === 'STAND') status = p.waiting ? 'fight or back down?' : p.laid ? 'decided' : '';
  if (p.backedDown) status = 'backed down';
  if (v.phase === 'RESPOND') status = v.offer?.by === p.id ? 'offered a deal' : p.waiting ? 'deciding…' : v.offer?.with.includes(p.id) ? 'answered' : al ? 'in a deal' : '';
  return (
    <div className={`seat${p.waiting ? ' turn' : ''}`}>
      <span className="avatar">{p.name[0]}</span>
      <b>{p.name}</b>
      <span className="pts">{p.points} pts</span>
      <span className="small">{p.handSize} in hand</span>
      {al && <span className="ally-tag">🤝 with {al.members.filter((m) => m !== p.id).map((m) => v.players.find((x) => x.id === m)!.name).join(', ')}</span>}
      <div className="laid">{p.laid ? Array.from({ length: p.laid }, (_, i) => <Back key={i} size="xs" />) : <span className="small">no cards down</span>}</div>
      {status && <span className={`status${p.waiting ? ' now' : ''}`}>{status}</span>}
    </div>
  );
}

function Middle({ v }: { v: View }) {
  const n = Math.min(v.middle.length, v.step * CONFIG.flips);
  const fresh = v.middle.slice(v.middle.length - n);
  const carried = v.middle.slice(0, v.middle.length - n);
  const slots = Array.from({ length: CONFIG.steps * CONFIG.flips }, (_, i) => fresh[i] ?? null);
  return (
    <section className="middle" aria-label="The middle">
      <div className="mid-cards">
        {carried.map((c) => <CardFace key={c.id} c={c} size="md" tag="carried" />)}
        {slots.map((c, i) => c ? <CardFace key={c.id} c={c} size="lg" /> : <div key={i} className="card lg slot"><span>Card {i + 1}</span></div>)}
      </div>
      <p className="mid-sum">Up for grabs: <b>{points(v.middle) + v.pot} points</b> ({points(v.middle)} in cards{v.pot ? ` + ${v.pot} pot` : ''}) · {v.deckLeft} cards left in the deck</p>
    </section>
  );
}

function Mine({ v }: { v: View }) {
  if (!v.played.length) return null;
  const h = handValue([...v.played, ...v.middle]);
  return (
    <section className="mine">
      <span className="small">Your face-down cards</span>
      <div className="row">{v.played.map((c) => <CardFace key={c.id} c={c} size="sm" />)}</div>
      <b className="hand-name">{h.name}</b>
    </section>
  );
}

function Actions({ v, game, name }: { v: View; game: LocalGame; name: (id: string) => string }) {
  const [sel, setSel] = useState<string[]>([]);
  useEffect(() => setSel([]), [v.round, v.step, v.phase]);
  const waiting = v.players.filter((p) => p.waiting && p.id !== ME).map((p) => p.name);
  const wait = (t: string) => <div className="actions wait">{t}</div>;
  const hand = (
    <div className="hand" aria-label="Your hand">
      {v.hand.map((c) => {
        const on = sel.includes(c.id);
        const playing = v.phase === 'PLAY' && v.myTurn;
        return <CardFace key={c.id} c={c} on={on} disabled={!playing || (!on && sel.length >= CONFIG.perStep)} onClick={playing ? () => setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id]) : undefined} />;
      })}
      {!v.hand.length && <p className="small">Your hand is empty.</p>}
    </div>
  );
  let bar: React.ReactNode;
  if (v.phase === 'PLAY') {
    if (!v.myTurn) bar = wait(waiting.length ? `Waiting for ${waiting.join(', ')}…` : 'Flipping…');
    else {
      const chosen = v.hand.filter((c) => sel.includes(c.id));
      const preview = chosen.length ? handValue([...chosen, ...v.middle]).name : '';
      const broke = v.players.find((p) => p.id === ME)!.points < CONFIG.entry;
      bar = (
        <div className="actions">
          <p className="note">{broke ? <>You need {CONFIG.entry} points to lay cards. Sit this one out.</> : <>Lay up to {CONFIG.perStep} cards face down for {CONFIG.entry} points, or none for free.{preview && <> With the middle: <b>{preview}</b>.</>}</>}</p>
          <div className="btn-row">
            <button className="btn ghost" onClick={() => game.act({ type: 'play', cards: [] })}>Lay nothing</button>
            <button className="btn hot" disabled={!sel.length} onClick={() => game.act({ type: 'play', cards: sel })}>{sel.length ? `Pay ${CONFIG.entry}, lay ${sel.length}` : 'Tap cards to lay'}</button>
          </div>
        </div>
      );
    }
  } else if (v.phase === 'PROPOSE') {
    bar = v.myTurn ? <DealMaker v={v} game={game} name={name} /> : wait(`${waiting[0] ?? 'Someone'} may offer a deal…`);
  } else if (v.phase === 'RESPOND') {
    if (v.myTurn && v.offer) {
      const mine = v.middle.filter((c) => v.offer!.give[c.id] === ME);
      const members = [v.offer.by, ...v.offer.with];
      const rest = members.filter((id) => id !== ME).map((id) => ({ id, cs: v.middle.filter((c) => v.offer!.give[c.id] === id) }));
      const everyone = !v.alliances.length && members.length === v.players.filter((p) => p.laid > 0 && !p.backedDown).length;
      const others = members.filter((id) => id !== ME && id !== v.offer!.by);
      bar = (
        <div className="actions">
          <p className="note"><b>{name(v.offer.by)} offers {everyone ? 'a deal' : `you an alliance${others.length ? ` (with ${list(others.map(name))})` : ''}`}.</b> You get {mine.length ? `${cardsName(mine)} (${points(mine)} pts)` : 'no cards'} and a share of the pot. {rest.map(({ id, cs }) => `${name(id)} gets ${cs.length ? `${cardsName(cs)} (${points(cs)} pts)` : 'no cards'}.`).join(' ')} {everyone ? 'Nobody shows their cards.' : 'You play one hand from all your cards together. Anyone left out can fight you for it.'}</p>
          <div className="btn-row">
            <button className="btn ghost" onClick={() => game.act({ type: 'answer', accept: false })}>Turn down</button>
            <button className="btn hot" onClick={() => game.act({ type: 'answer', accept: true })}>Accept</button>
          </div>
        </div>
      );
    } else bar = wait(waiting.length ? `${waiting.join(', ')} ${waiting.length > 1 ? 'are' : 'is'} deciding on the deal…` : '…');
  } else if (v.phase === 'STAND') {
    if (v.myTurn) {
      const risk = points(v.played);
      const myAl = v.alliances.find((a) => a.members.includes(ME));
      const deals = v.alliances.filter((a) => a !== myAl).map((a) => list(a.members.map(name)));
      const partners = myAl ? list(myAl.members.filter((m) => m !== ME).map(name)) : '';
      bar = (
        <div className="actions">
          <p className="note">{myAl
            ? <><b>You're in a deal with {partners}.</b> {deals.length ? `${deals.join('; ')} also made a deal. ` : ''}Fight together, or back out and lose your cards; anyone who stays carries on without you.</>
            : <><b>{deals.length ? `${deals.join('; ')} made a deal.` : 'No deal.'}</b> {deals.length ? 'Fight on your own, or back down and lose your cards.' : 'Show your cards, or back down and lose them.'}</>} If you lose, the winner battles your numbered cards ({risk} pts).</p>
          <div className="btn-row">
            <button className="btn ghost" onClick={() => game.act({ type: 'stand', show: false })}>{myAl ? 'Back out' : 'Back down'}</button>
            <button className="btn hot" onClick={() => game.act({ type: 'stand', show: true })}>{myAl || deals.length ? 'Fight' : 'Show my cards'}</button>
          </div>
        </div>
      );
    } else bar = wait(waiting.length ? `${waiting.join(', ')} ${waiting.length > 1 ? 'are' : 'is'} choosing to fight or back down…` : '…');
  } else bar = wait('Game over.');
  return <section className="dock">{bar}{hand}</section>;
}

function DealMaker({ v, game, name }: { v: View; game: LocalGame; name: (id: string) => string }) {
  const free = v.players.filter((p) => p.id !== ME && p.laid > 0 && !p.backedDown && !v.alliances.some((a) => a.members.includes(p.id))).map((p) => p.id);
  const [partners, setPartners] = useState<string[]>(() => (v.alliances.length ? free.slice(0, 1) : free));
  const [give, setGive] = useState<Record<string, string>>(() => Object.fromEntries(v.middle.map((c, i) => [c.id, i === 0 ? ME : free[0]])));
  const members = [ME, ...partners];
  const fixed = Object.fromEntries(v.middle.map((c) => [c.id, members.includes(give[c.id]) ? give[c.id] : ME]));
  const everyone = !v.alliances.length && partners.length === free.length;
  const mine = useMemo(() => points(v.middle.filter((c) => fixed[c.id] === ME)), [fixed, v.middle]);
  const toggle = (id: string) => setPartners(partners.includes(id) ? partners.filter((x) => x !== id) : [...partners, id]);
  return (
    <div className="actions">
      <p className="note"><b>Your turn to offer a deal.</b> Pick your partners, then who takes each middle card. Only your partners have to accept.</p>
      <div className="deal">
        <div className="deal-row"><span className="small-label">With</span><div className="chips">{free.map((id) => <button key={id} className={`chip${partners.includes(id) ? ' on' : ''}`} onClick={() => toggle(id)}>{name(id)}</button>)}</div></div>
        {v.middle.map((c) => (
          <div key={c.id} className="deal-row">
            <CardFace c={c} size="sm" />
            <div className="chips">{members.map((id) => <button key={id} className={`chip${fixed[c.id] === id ? ' on' : ''}`} onClick={() => setGive({ ...give, [c.id]: id })}>{id === ME ? 'Me' : name(id)}</button>)}</div>
          </div>
        ))}
      </div>
      <p className="note small">{!partners.length ? 'Pick at least one partner.' : everyone ? 'Everyone still in is in the deal: if they accept, the middle is split and nobody shows.' : `An alliance: you play one hand from all your cards together, and split the middle this way if it wins. ${list(free.filter((id) => !partners.includes(id)).map(name))} can fight you or back down.`} The pot is shared evenly.</p>
      <div className="btn-row">
        <button className="btn ghost" onClick={() => game.act({ type: 'pass' })}>No deal</button>
        <button className="btn hot" disabled={!partners.length} onClick={() => game.act({ type: 'propose', with: partners, give: fixed })}>{partners.length ? `Offer: I take ${mine} pts` : 'Pick a partner'}</button>
      </div>
    </div>
  );
}

function MomentSheet({ m, v, name, onDone }: { m: Moment; v: View; name: (id: string) => string; onDone: () => void }) {
  const e = m.ev;
  let body: React.ReactNode = null;
  const takes = [e, ...(m.extra ?? [])].filter((x): x is Extract<Ev, { type: 'take' }> => x.type === 'take');
  const gain = (t: Extract<Ev, { type: 'take' }>) => points(t.cards) + points(t.spoils ?? []) + t.pot;
  const split = takes.length > 1 && <div className="reveal">{takes.map((t) => <div key={t.player} className="rev-row"><b>{name(t.player)}</b><div className="row">{[...t.cards, ...(t.spoils ?? [])].map((c) => <CardFace key={c.id} c={c} size="sm" />)}</div><span className="hand-name">+{gain(t)} pts{t.pot ? ` (pot ${t.pot})` : ''}</span></div>)}</div>;
  if (e.type === 'reveal') {
    const side = (id: string) => list(e.sides[id].map(name));
    const order = Object.keys(e.sides).sort((a, b) => (e.winners.includes(b) ? 1 : 0) - (e.winners.includes(a) ? 1 : 0));
    body = (
      <>
        <p className="kicker">Showdown · middle cards count for everyone</p>
        <div className="row board">{e.cards.map((c) => <CardFace key={c.id} c={c} size="sm" />)}</div>
        <h2>{e.winners.length > 1 ? `Tie between ${e.winners.map(side).join(' and ')}. The middle stays.` : `${side(e.winners[0])} ${e.winners[0] === ME || e.sides[e.winners[0]].length > 1 ? 'take' : 'takes'} it.`}</h2>
        {takes.length === 1 && <p className="big-num sm">+{gain(takes[0])} pts <small>cards {points(takes[0].cards)}{takes[0].pot ? ` + pot ${takes[0].pot}` : ''}{takes[0].spoils?.length ? ` + killed ${points(takes[0].spoils)}` : ''}</small></p>}
        <div className="reveal">{order.map((id) => (
          <div key={id} className={`rev-row${e.winners.includes(id) ? ' win' : ''}`}>
            <b>{e.sides[id].length > 1 ? `🤝 ${side(id)}` : side(id)}</b>
            <div className="row">{e.sides[id].flatMap((m) => e.played[m]).map((c) => <CardFace key={c.id} c={c} size="sm" />)}</div>
            <span className="hand-name">{e.hands[id].name}</span>
          </div>
        ))}</div>
        {(() => {
          const b = (m.extra ?? []).find((x): x is Extract<Ev, { type: 'battle' }> => x.type === 'battle');
          if (!b) return null;
          return (
            <div className="battle">
              <p className="small-ink"><b>Battle.</b> {list(b.members.map(name))} {b.members.length > 1 || b.winner === ME ? 'attack' : 'attacks'} each numbered card the losers laid. Two dice at or above its number kill it.</p>
              {b.attacks.map((a) => (
                <div key={a.card.id} className={`atk${a.killed ? ' killed' : ''}`}>
                  <CardFace c={a.card} size="sm" />
                  <span className="dice" aria-label={`rolled ${a.dice[0] + a.dice[1]}`}><Die n={a.dice[0]} /><Die n={a.dice[1]} /></span>
                  <span>{a.dice[0] + a.dice[1]} vs {a.card.rank}: <b>{a.killed ? `killed, +${a.card.rank}` : 'survives'}</b> <span className="small-ink">({name(a.owner)})</span></span>
                </div>
              ))}
            </div>
          );
        })()}
        {split && <><p className="small-ink">The alliance splits it as agreed:</p>{split}</>}
      </>
    );
  } else if (e.type === 'take' && e.why === 'unopposed') {
    body = <><p className="kicker">Nobody fought the deal</p><h2>The alliance splits the middle as agreed.</h2>{split}</>;
  } else if (e.type === 'deal') {
    const all = (m.extra ?? []).filter((x): x is Extract<Ev, { type: 'take' }> => x.type === 'take');
    body = (
      <>
        <p className="kicker">Deal accepted</p>
        <h2>The middle is split. Nobody shows.</h2>
        <div className="reveal">{all.map((t) => <div key={t.player} className="rev-row"><b>{name(t.player)}</b><div className="row">{t.cards.map((c) => <CardFace key={c.id} c={c} size="sm" />)}</div><span className="hand-name">+{points(t.cards) + t.pot} pts{t.pot ? ` (pot ${t.pot})` : ''}</span></div>)}</div>
      </>
    );
  } else if (e.type === 'take') {
    const folds = e.why === 'folds';
    body = <><p className="kicker">{folds ? 'Backed down' : 'Uncontested'}</p><h2>{folds ? (e.player === ME ? 'Everyone else backed down. You take it.' : `${name(e.player)} takes it: everyone else backed down.`) : e.player === ME ? 'Only you laid cards. You take it.' : `Only ${name(e.player)} laid cards and takes it.`}</h2><p className="big-num">+{points(e.cards) + e.pot} pts</p></>;
  } else if (e.type === 'carry') {
    body = <><p className="kicker">{e.why === 'folds' ? 'Everyone backed down' : 'Nobody laid cards'}</p><h2>The middle stays for the next round.</h2><p>{points(e.cards)} points will be up for grabs, plus the next two cards.</p></>;
  }
  return (
    <div className="overlay" role="dialog">
      <div className="sheet">
        {body}
        <div className="btn-row end"><button className="btn hot" onClick={onDone}>{v.phase === 'OVER' ? 'See the result' : 'Next round'}</button></div>
      </div>
    </div>
  );
}

function Over({ v, onNew }: { v: View; onNew: () => void }) {
  const rows = [...v.players].sort((a, b) => b.points - a.points);
  const top = Math.max(1, rows[0].points);
  const w = v.winners;
  return (
    <div className="overlay" role="dialog">
      <div className="sheet">
        <p className="kicker">Game over</p>
        <h2>{w.includes(ME) ? (w.length > 1 ? 'You tie for the win!' : 'You win!') : `${w.map((id) => v.players.find((p) => p.id === id)!.name).join(' and ')} ${w.length > 1 ? 'win' : 'wins'}.`}</h2>
        <div className="bars">{rows.map((p) => <div key={p.id} className={`bar-row${p.id === ME ? ' me' : ''}`}><span>{p.name}</span><div className="bar"><i style={{ width: `${(100 * p.points) / top}%` }} /></div><b>{p.points}</b></div>)}</div>
        <div className="btn-row end"><button className="btn hot" onClick={onNew}>New game</button></div>
      </div>
    </div>
  );
}

function Quit({ onNew }: { onNew: () => void }) {
  const [sure, setSure] = useState(false);
  return <button className="btn danger" onClick={() => (sure ? onNew() : setSure(true))}>{sure ? 'Tap again to quit' : 'Quit and start over'}</button>;
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function say(e: Ev, name: (id: string) => string): string | null {
  const you = (id: string, a: string, b: string) => (id === ME ? a : b);
  switch (e.type) {
    case 'flip': return `Round ${e.round}: ${cardName(e.card)} flips in the middle.`;
    case 'laid': {
      const xs = Object.entries(e.counts).filter(([, n]) => n > 0);
      return xs.length ? `Face down: ${xs.map(([id, n]) => `${name(id)} ${n}`).join(', ')}. Pot ${e.pot}.` : 'Nobody laid cards.';
    }
    case 'offer': return `${name(e.offer.by)} ${you(e.offer.by, 'offer', 'offers')} a deal to ${list(e.offer.with.map((id) => (id === ME ? 'you' : name(id))))}.`;
    case 'ally': return `Alliance: ${list(e.members.map(name))} will play one hand together.`;
    case 'answers': return e.accepted ? 'The deal is accepted.' : `The deal is turned down by ${list(Object.entries(e.answers).filter(([, a]) => !a).map(([id]) => (id === ME ? 'you' : name(id))))}.`;
    case 'passed': return `${name(e.player)} ${you(e.player, 'offer', 'offers')} no deal.`;
    case 'stands': {
      const f = Object.entries(e.choices).filter(([, c]) => c === 'fold').map(([id]) => name(id));
      return f.length ? `${f.join(' and ')} ${f.length === 1 && f[0] !== 'You' ? 'backs' : 'back'} down.` : 'Everyone fights.';
    }
    case 'battle': {
      const k = e.attacks.filter((a) => a.killed);
      return `Battle: ${list(e.members.map(name))} ${e.members.length > 1 || e.winner === ME ? 'kill' : 'kills'} ${k.length} of ${e.attacks.length} card${e.attacks.length === 1 ? '' : 's'}${k.length ? ` (${cardsName(k.map((a) => a.card))})` : ''}.`;
    }
    case 'reveal': return `Showdown: ${Object.entries(e.hands).map(([id, h]) => `${list(e.sides[id].map(name))} ${h.name}`).join('; ')}.`;
    case 'take': return `${name(e.player)} ${you(e.player, 'take', 'takes')} ${cardsName(e.cards)} (${points(e.cards)} pts)${e.pot ? ` and ${e.pot} from the pot` : ''}${e.why === 'deal' || e.why === 'unopposed' ? ' in the deal' : ''}${e.spoils?.length ? `, plus killed cards (${points(e.spoils)} pts)` : ''}.`;
    case 'carry': return e.why === 'tie' ? 'A tie: the middle stays.' : e.why === 'folds' ? 'Everyone backed down: the middle stays.' : 'Nobody laid cards: the middle stays.';
    case 'over': return 'Game over.';
    default: return null;
  }
}
