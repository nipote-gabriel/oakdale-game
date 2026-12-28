import { useEffect, useState } from 'react';
import type { GameEvent } from '@olj/engine';
import { ME, type LogLine } from './local';
import { money } from './text';
import { SuitIcon, SUIT_COLOR } from './art';
import { CardBack, GearCard, HunterCard, MonsterCard, MonsterDetail, TraitCard } from './cards';
import type { Ctx } from './App';

/** What was revealed in the current bidding round: the bids, then any match or fold. */
function revealed(log: LogLine[]) {
  let bids: Record<string, number> | null = null, choices: Record<string, string> = {}, key = 0;
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i].ev;
    if (e.type === 'choicesRevealed') choices = { ...(e.choices as Record<string, string>), ...choices };
    if (e.type === 'bidsRevealed') { bids = e.bids as Record<string, number>; key = log[i].id; break; }
    if (e.type === 'bidStart' || e.type === 'handStart') break;
  }
  return { bids, choices, key };
}

export function PokerTable({ ctx }: { ctx: Ctx }) {
  const { v, cards, snap, T } = ctx;
  const [detail, setDetail] = useState(false);
  const r = revealed(snap.log);
  const at = v.players.findIndex((p) => p.id === ME);
  const others = [...v.players.slice(at + 1), ...v.players.slice(0, at)];
  const drop = others.length === 4 ? [30, 0, 0, 30] : others.length === 3 ? [24, 0, 24] : others.map(() => 0);
  const last = [...snap.log].reverse().map((l) => T.event(l.ev)).find(Boolean);
  const stage = v.phase === 'GAME_OVER' ? 'Game over' : v.phase === 'PICK' ? 'Picking hunters' : v.phase === 'MATCH' ? `Bid ${v.round} of 3 · match or fold` : `Bid ${v.round} of 3`;
  return (
    <div className="room">
      <div className="felt">
        <div className="seats">{others.map((p, i) => <Seat key={p.id} ctx={ctx} id={p.id} r={r} drop={drop[i]} />)}</div>
        <div className="center">
          <p className="caption" aria-live="polite">{last ?? ''}</p>
          {v.monster && (
            <div className="community">
              <MonsterCard cards={cards} id={v.monster} threat={v.threat!} bounty={v.bounty!} onClick={() => setDetail(true)} />
              {[0, 1].map((i) => <TraitCard key={`${v.huntNo}-${i}-${v.traits[i] ?? ''}`} cards={cards} id={v.traits[i] ?? null} index={i + 1} peek={i === 1 ? v.peek : null} />)}
            </div>
          )}
          <div className="pot"><Chips n={v.pot} /><div><b>Pot {money(v.pot)}</b><small>{stage}</small></div></div>
        </div>
        <Seat ctx={ctx} id={ME} r={r} drop={0} mine />
      </div>
      <div className="dock">
        <Hand ctx={ctx} />
        <ActionBar ctx={ctx} />
      </div>
      {detail && v.monster && (
        <div className="overlay" onClick={() => setDetail(false)}>
          <div className="sheet info" onClick={(e) => e.stopPropagation()} role="dialog">
            <MonsterDetail cards={cards} id={v.monster} />
            <div className="row end"><button className="btn hot" onClick={() => setDetail(false)}>Close</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

function Chips({ n }: { n: number }) {
  const stacks = n <= 0 ? 0 : n < 40 ? 1 : n < 120 ? 2 : 3;
  return (
    <svg viewBox="0 0 54 34" className="chips" aria-hidden="true">
      {Array.from({ length: stacks }, (_, s) => Array.from({ length: 3 + s }, (_, k) => (
        <g key={`${s}-${k}`} transform={`translate(${6 + s * 15} ${26 - k * 4})`}>
          <ellipse cx="8" cy="2" rx="8" ry="3.4" fill={['#ff4f12', '#f3eee2', '#141414'][s]} stroke="#141414" strokeWidth="0.8" />
          <ellipse cx="8" cy="2" rx="4" ry="1.6" fill="none" stroke={s === 2 ? '#f3eee2' : '#141414'} strokeWidth="0.7" strokeDasharray="1.5 1.5" />
        </g>
      )))}
    </svg>
  );
}

const Fist = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="fist">
    <path d="M6 9.5c0-1.4 1-2.5 2.3-2.5h8c1.5 0 2.7 1.2 2.7 2.7V14c0 3.6-2.9 6.5-6.5 6.5h-1C8.3 20.5 6 18.2 6 15.3Z" fill="#f3eee2" stroke="#141414" strokeWidth="1.4" />
    <path d="M9 7v4M12 7v4M15 7v4M6 12.5h4" stroke="#141414" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

function Seat({ ctx, id, r, drop, mine }: { ctx: Ctx; id: string; r: ReturnType<typeof revealed>; drop: number; mine?: boolean }) {
  const { v, T } = ctx;
  const p = v.players.find((x) => x.id === id)!;
  let status: React.ReactNode = null, cls = '';
  if (p.out) { status = 'Out'; cls = ' out'; }
  else if (p.folded) { status = 'Folded'; cls = ' out'; }
  else if (v.phase === 'BID') status = p.pending ? <><span className="dots" aria-hidden="true"><i /><i /><i /></span> {mine ? 'your bid' : 'thinking'}</> : <><Fist /> {mine && v.myBid !== null ? `locked ${money(v.myBid)}` : 'locked in'}</>;
  else if (v.phase === 'PICK') status = p.pending ? <><span className="dots" aria-hidden="true"><i /><i /><i /></span> {mine ? 'pick a hunter' : 'picking'}</> : <><Fist /> picked</>;
  else if (v.phase === 'MATCH' && p.pending) status = <><span className="dots" aria-hidden="true"><i /><i /><i /></span> {mine ? 'match or fold?' : 'deciding'}</>;
  const bid = r.bids?.[id];
  const choice = r.choices[id];
  return (
    <div className={`seat${mine ? ' mine' : ''}${p.pending ? ' turn' : ''}${cls}`} style={{ marginTop: drop }}>
      <div className="seat-box">
        <span className="avatar">{T.name(id).slice(0, 1)}</span>
        <span className="who"><b>{T.name(id)}</b><span className="cash">{money(p.cash)}</span></span>
        {!mine && p.hunter && <span className="seat-hunter" style={{ ['--suit' as string]: SUIT_COLOR[ctx.cards.hunters[p.hunter].suit] }}><SuitIcon suit={ctx.cards.hunters[p.hunter].suit} size={12} /> {ctx.cards.hunters[p.hunter].name} +{ctx.cards.hunters[p.hunter].power}</span>}
        {status && <span className={`move${p.pending ? ' now' : ''}`}>{status}</span>}
      </div>
      {!mine && !p.out && <div className="down">{p.folded ? null : <><CardBack size="tiny" /><CardBack size="tiny" /></>}</div>}
      {bid !== undefined && !p.out && (
        <span key={r.key} className={`bet-chip pop${choice === 'fold' ? ' folded' : ''}`}><i />{money(bid)}{choice === 'match' ? ` → ${money(v.topBid)}` : choice === 'fold' ? ' · fold' : ''}</span>
      )}
    </div>
  );
}

function Hand({ ctx }: { ctx: Ctx }) {
  const { v, cards } = ctx;
  const sc = v.myScore;
  const me = v.players.find((p) => p.id === ME)!;
  if (!sc || me.out) return <div className="tray"><p className="muted">{v.phase === 'PICK' ? 'Pick your hunter to start.' : 'No cards.'}</p></div>;
  const parts = sc.cards.map((c) => `${c.value}`).join(' + ') + sc.bonuses.map((b) => ` + ${b.by} ${b.label}`).join('');
  const notes = sc.cards.flatMap((c) => c.notes).concat(sc.bonuses.map((b) => `${b.label} +${b.by}`));
  const enough = v.threat !== null && sc.total >= v.threat;
  return (
    <div className={`tray${me.folded ? ' folded' : ''}`}>
      {v.myHunter && <HunterCard cards={cards} id={v.myHunter} size="tab" />}
      <div className="hole">
        {v.myHand.map((g, i) => <GearCard key={g} cards={cards} id={g} value={sc.cards[i]?.value} note={sc.cards[i]?.notes.join(', ')} />)}
      </div>
      <div className="score">
        <small>Your score</small>
        <b className={enough ? 'ok' : ''}>{sc.total}</b>
        <span className="vs">{enough ? `beats Threat ${v.threat}` : `Threat ${v.threat}: ${v.threat! - sc.total} short`}</span>
        <span className="calc">{parts}{notes.length ? '' : ''}</span>
        {me.folded && <span className="vs">You folded this hand.</span>}
      </div>
    </div>
  );
}

function ActionBar({ ctx }: { ctx: Ctx }) {
  const { v, snap, act, T } = ctx;
  const [amount, setAmount] = useState(0);
  useEffect(() => { setAmount(0); }, [v.huntNo, v.round]);
  const me = v.players.find((p) => p.id === ME)!;
  const waitingOn = v.players.filter((p) => p.pending && p.id !== ME).map((p) => T.name(p.id));
  const wait = (text: string) => <div className="actions waiting">{text}</div>;
  if (v.phase === 'BID') {
    if (!snap.legal.length) return wait(me.folded ? 'You folded. Watching the rest of the hand…' : `Bid locked in at ${money(v.myBid ?? 0)}. ${waitingOn.length ? `Waiting for ${waitingOn.join(', ')}…` : 'Revealing…'}`);
    const step = v.config.bidStep, max = v.limit;
    const amt = Math.min(max, amount);
    const half = Math.round(v.pot / 2 / step) * step;
    const presets = [{ l: '$0', n: 0 }, { l: money(step), n: step }, { l: `½ pot`, n: half }, { l: `Max ${money(max)}`, n: max }].filter((x, i, a) => x.n <= max && a.findIndex((y) => y.n === x.n) === i);
    return (
      <div className="actions">
        <p className="act-note">Secret bid. All bids show at once; the top bid sets the price to stay in.</p>
        <div className="presets">{presets.map((x) => <button key={x.l} className={`chip${amt === x.n ? ' on' : ''}`} onClick={() => setAmount(x.n)}>{x.l}</button>)}</div>
        <div className="bid-row">
          <button className="btn step" aria-label="Bid less" disabled={amt <= 0} onClick={() => setAmount(Math.max(0, amt - step))}>−</button>
          <output className="amt" htmlFor="bid" aria-live="polite">{money(amt)}</output>
          <button className="btn step" aria-label="Bid more" disabled={amt >= max} onClick={() => setAmount(Math.min(max, amt + step))}>+</button>
          <button className="btn act hot" onClick={() => act({ type: 'bid', player: ME, amount: amt })}>{amt === 0 ? 'Lock in $0' : `Lock in ${money(amt)}`}</button>
        </div>
      </div>
    );
  }
  if (v.phase === 'MATCH') {
    if (!snap.legal.length) return wait(me.folded ? 'You folded.' : `${waitingOn.length ? `${waitingOn.join(', ')} ${waitingOn.length > 1 ? 'are' : 'is'} deciding to match or fold…` : 'Revealing…'}`);
    return (
      <div className="actions match-bar">
        <p className="act-note">Top bid {money(v.topBid)}. Pay {money(v.owe)} more to stay in, or fold and lose the {money(me.put)} you've put in.</p>
        <div className="act-row">
          <button className="btn act fold" onClick={() => act({ type: 'fold', player: ME })}>Fold</button>
          <button className="btn act hot" onClick={() => act({ type: 'match', player: ME })}>Match {money(v.owe)}</button>
        </div>
      </div>
    );
  }
  if (v.phase === 'PICK') return wait(snap.legal.length ? 'Pick your hunter.' : `Waiting for ${waitingOn.join(', ')} to pick…`);
  return wait('Game over.');
}
