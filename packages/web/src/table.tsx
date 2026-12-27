import { useEffect, useState } from 'react';
import { CLASSES, config as baseConfig, gearValues, previewScore, previewThreat, type Action } from '@olj/engine';
import { ME } from './local';
import { money } from './text';
import { ClassIcon, MonsterArt, SuitIcon, SUIT_COLOR } from './art';
import { GearCard, HunterCard, MonsterPoster, ResourceCard } from './cards';
import { known, Standings, type Ctx } from './App';

type Info = { kind: 'monster' } | { kind: 'trait'; id: string } | { kind: 'player'; id: string } | { kind: 'resources' } | null;

/** Each player's last betting move this round, read from the log. */
function lastMoves(ctx: Ctx) {
  const moves: Record<string, string> = {};
  const log = ctx.snap.log;
  let start = 0;
  for (let i = log.length - 1; i >= 0; i--) if (log[i].ev?.type === 'huntStart') { start = i; break; }
  for (const l of log.slice(start)) {
    const e = l.ev;
    if (!e) continue;
    const p = e.player as string;
    if (e.type === 'bettingStart') for (const k of Object.keys(moves)) { if (moves[k] !== 'Bailed' && moves[k] !== 'All in') delete moves[k]; }
    if (e.type === 'check') moves[p] = 'Check';
    if (e.type === 'call') moves[p] = e.allIn ? 'All in' : `Call ${money(e.amount as number)}`;
    if (e.type === 'raise') moves[p] = e.allIn ? 'All in' : `Raise ${money(e.amount as number)}`;
    if (e.type === 'bail') moves[p] = 'Bailed';
  }
  return moves;
}

export function PokerTable({ ctx }: { ctx: Ctx }) {
  const { v, cards, snap, T } = ctx;
  const h = v.hunt;
  const [info, setInfo] = useState<Info>(null);
  const [sel, setSel] = useState<string | null>(null);
  const moves = lastMoves(ctx);
  const seatsFrom = v.players.findIndex((p) => p.id === ME);
  const others = [...v.players.slice(seatsFrom + 1), ...v.players.slice(0, seatsFrom)];
  const arc = others.length === 4 ? [34, 0, 0, 34] : others.length === 3 ? [26, 0, 26] : [0, 0];
  const last = [...snap.log].reverse().find((l) => (l.chat ? true : l.ev ? T.event(l.ev) !== null : false));
  const caption = last ? (last.chat ? `${T.name(last.chat.who)}: “${last.chat.text}”` : T.event(last.ev!)) : '';

  return (
    <div className="room">
      <div className="felt">
        <div className="seats">
          {others.map((p, i) => <Seat key={p.id} ctx={ctx} id={p.id} move={moves[p.id]} drop={arc[i]} onInfo={() => setInfo({ kind: 'player', id: p.id })} />)}
        </div>
        <div className="center">
          {caption && <p className="caption" aria-live="polite">{caption}</p>}
          {h ? <Community ctx={ctx} onInfo={setInfo} /> : <div className="between-board"><Standings ctx={ctx} /></div>}
          <div className="pot">
            <Chips n={v.pot} />
            <div><b>Pot {money(v.pot)}</b>{h && <small>Purse if caught: {money(v.purse)}</small>}</div>
          </div>
        </div>
        <Seat ctx={ctx} id={ME} move={moves[ME]} drop={0} mine onInfo={() => setInfo({ kind: 'player', id: ME })} />
      </div>
      <div className="dock">
        <Tray ctx={ctx} sel={sel} setSel={setSel} onResources={() => setInfo({ kind: 'resources' })} />
        <ActionBar ctx={ctx} sel={sel} setSel={setSel} />
      </div>
      {info && <InfoSheet ctx={ctx} info={info} onClose={() => setInfo(null)} />}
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

function Seat({ ctx, id, move, drop, mine, onInfo }: { ctx: Ctx; id: string; move?: string; drop: number; mine?: boolean; onInfo: () => void }) {
  const { v, cards, T } = ctx;
  const p = v.players.find((x) => x.id === id)!;
  const h = v.hunt;
  const hunter = p.hunter ? cards.hunters[p.hunter] : null;
  const turn = h?.toAct === id || (v.phase === 'BETWEEN_HUNTS' && v.between?.current === id);
  const out = !!h && (!p.inHunt || p.bailed);
  const status = !h ? '' : p.bailed ? 'Bailed' : !p.inHunt ? 'Sitting out' : turn ? (mine ? 'Your turn' : 'Thinking…') : move ?? (p.allIn ? 'All in' : '');
  const played = mine ? h?.myPlayed ?? [] : [];
  return (
    <div className={`seat${mine ? ' mine' : ''}${turn ? ' turn' : ''}${out ? ' out' : ''}`} style={{ marginTop: drop }}>
      <button className="seat-box" onClick={onInfo} aria-label={`${T.name(id)}: ${money(p.cash)}. Details`}>
        <span className="avatar" style={{ ['--suit' as string]: hunter ? SUIT_COLOR[hunter.suit] : '#6d665c' }}>
          {hunter ? <SuitIcon suit={hunter.suit} size={mine ? 22 : 18} /> : <span>{T.name(id).slice(0, 1)}</span>}
        </span>
        <span className="who">
          <b>{T.name(id)}</b>
          <span className="cash">{money(p.cash)}</span>
        </span>
        {hunter && <span className="hunter-line">{hunter.name} · P{hunter.power}</span>}
        {status && <span className={`move${turn ? ' now' : ''}`}>{status}</span>}
        {p.blame > 0 && <span className="blame-dot" title={`${p.blame} blame`}>{p.blame}</span>}
        {v.dealer === id && <span className="dealer" title="Dealer">D</span>}
      </button>
      {h && p.inHunt && !p.bailed && (
        <div className="down" aria-label={`${p.playedCount} gear played`}>
          {mine ? played.map((g) => <GearCard key={g} cards={cards} id={g} mini />) : Array.from({ length: p.playedCount }, (_, i) => <span key={i} className="back-mini" />)}
        </div>
      )}
      {p.roundBet > 0 && <span className="bet-chip"><i />{money(p.roundBet)}</span>}
    </div>
  );
}

function Community({ ctx, onInfo }: { ctx: Ctx; onInfo: (i: Info) => void }) {
  const { v, cards } = ctx;
  const h = v.hunt!;
  const m = cards.monsters[h.monster.id];
  const hidden = h.monster.threat === null;
  const threat = previewThreat(cards, baseConfig, known(v), v.players.filter((p) => p.inHunt && !p.bailed).length);
  const cls = CLASSES[m.class as keyof typeof CLASSES];
  return (
    <>
      <div className="community">
        <button className="mmon" onClick={() => onInfo({ kind: 'monster' })} aria-label={`${m.name}. Details`}>
          <span className="mm-top"><span>Wanted</span><span>{m.size}</span></span>
          <MonsterArt id={m.id} cls={m.class} size={m.size} />
          <b className="mm-name">{m.name}</b>
          <span className="mm-stats"><span><small>Threat</small><b>{hidden ? '??' : threat}</b></span><span><small>Bounty</small><b>{money(h.monster.bounty)}</b></span></span>
        </button>
        {[0, 1, 2].map((i) => {
          const t = h.traits[i];
          if (!t) return <div key={i} className="tcard empty"><small>Trait {i + 1}</small><span>Round {i + 1}</span></div>;
          if (!t.id) return <div key={i} className="tcard down"><small>Trait {i + 1}</small><b>Face down</b><span>Flips at the reveal</span></div>;
          const c = cards.traits[t.id];
          return <button key={i} className={`tcard${t.faceUp ? '' : ' peek'}`} onClick={() => onInfo({ kind: 'trait', id: t.id! })}><small>Trait {i + 1}{t.faceUp ? '' : ' · peeked'}</small><b>{c.name}</b><span>{c.rulesText}</span></button>;
        })}
      </div>
      <p className="class-line">
        <ClassIcon cls={m.class} size={18} /> {m.class[0].toUpperCase() + m.class.slice(1)}: <SuitIcon suit={cls.weakTo} size={16} /> {cap(cls.weakTo)} gear +2 · <SuitIcon suit={cls.ignores} size={16} /> {cap(cls.ignores)} gear counts 0
        {m.abilityText !== 'None' && <><br /><span className="ab">{m.abilityText}</span></>}
      </p>
    </>
  );
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function Tray({ ctx, sel, setSel, onResources }: { ctx: Ctx; sel: string | null; setSel: (g: string | null) => void; onResources: () => void }) {
  const { v, cards, snap } = ctx;
  const h = v.hunt;
  const me = v.players.find((p) => p.id === ME)!;
  if (!h) {
    return (
      <div className="tray">
        <div className="tray-head"><span>Your crew</span>{me.resources.length > 0 && <button className="btn small" onClick={onResources}>Resources ({me.resources.length})</button>}</div>
        <div className="crew">{me.crew.map((c) => <HunterCard key={c} cards={cards} id={c} small />)}</div>
      </div>
    );
  }
  const hunter = h.myPick;
  const k = known(v);
  const values = hunter ? gearValues(cards, baseConfig, { ...k, hunter }, h.myHand) : {};
  const playable = new Set(snap.legal.filter((a) => a.type === 'playGear').map((a) => (a as { gear: string }).gear));
  const suit = hunter ? cards.hunters[hunter].suit : null;
  const flushAlive = !!suit && h.myPlayed.length < 3 && h.myPlayed.every((g) => cards.gear[g].suit === suit) && h.myHand.filter((g) => cards.gear[g].suit === suit).length >= 3 - h.myPlayed.length;
  const total = hunter ? previewScore(cards, baseConfig, { ...k, hunter, gear: h.myPlayed }).total : null;
  const hc = hunter ? cards.hunters[hunter] : null;
  return (
    <div className="tray">
      <div className="tray-head">
        {hc ? <span><SuitIcon suit={hc.suit} size={16} /> <b>{hc.name}</b> · Power {hc.power} · hits {hc.hits.map((r) => r.join('/') || '–').join(' | ')}</span> : <span>Your gear</span>}
        {total !== null && <span className="total">Your total <b>{total}</b></span>}
        {me.resources.length > 0 && <button className="btn small" onClick={onResources}>Resources ({me.resources.length})</button>}
      </div>
      <div className="hand">
        {h.myHand.map((g) => (
          <GearCard key={g} cards={cards} id={g} value={hunter ? values[g] : undefined} flush={flushAlive && cards.gear[g].suit === suit}
            selected={sel === g} onClick={playable.has(g) ? () => setSel(sel === g ? null : g) : undefined} />
        ))}
        {h.myHand.length === 0 && <p className="muted">{me.bailed ? 'You bailed. Your hunter is safe.' : 'All your gear is on the table.'}</p>}
      </div>
      {flushAlive && h.myHand.length > 0 && <p className="tray-note">Outlined cards keep a flush alive: all 3 in your hunter's suit is +6.</p>}
    </div>
  );
}

function ActionBar({ ctx, sel, setSel }: { ctx: Ctx; sel: string | null; setSel: (g: string | null) => void }) {
  const { v, snap, T, act, cards } = ctx;
  const legal = snap.legal;
  const h = v.hunt;
  const me = v.players.find((p) => p.id === ME)!;
  const [raising, setRaising] = useState(false);
  const [amount, setAmount] = useState(0);
  const turnKey = `${v.huntNo}-${h?.round}-${h?.toAct}-${h?.currentBet}`;
  useEffect(() => { setRaising(false); setAmount(0); }, [turnKey]);
  const wait = (text: string) => <div className="actions waiting"><span className="dots" aria-hidden="true"><i /><i /><i /></span>{text}</div>;

  if (v.phase === 'BET' && h) {
    if (h.toAct !== ME) return wait(h.toAct ? `${T.name(h.toAct)} is thinking…` : 'Betting…');
    const owe = h.currentBet - me.roundBet;
    const check = legal.find((a) => a.type === 'check'), call = legal.find((a) => a.type === 'call'), bail = legal.find((a) => a.type === 'bail');
    const canRaise = legal.some((a) => a.type === 'raise');
    const min = v.config.bigBlind, max = me.cash - Math.max(0, owe);
    const amt = Math.max(min, Math.min(max, amount || min));
    const presets = [{ l: 'Min', n: min }, { l: '½ pot', n: Math.round(v.pot / 2 / 5) * 5 }, { l: 'Pot', n: v.pot }, { l: 'All in', n: max }].filter((x) => x.n >= min && x.n <= max);
    return (
      <div className="actions">
        {raising && canRaise && max >= min && (
          <div className="raise-panel">
            <div className="presets">{presets.map((x) => <button key={x.l} className="chip" onClick={() => setAmount(x.n)}>{x.l}</button>)}<span className="grow" /><button className="chip" onClick={() => setRaising(false)}>Cancel</button></div>
            <label htmlFor="raise">Raise by <b>{money(amt)}</b></label>
            <input id="raise" type="range" min={min} max={max} step={5} value={amt} onChange={(e) => setAmount(Number(e.target.value))} />
          </div>
        )}
        <p className="act-note">{owe > 0 ? `${money(owe)} to call` : 'Nothing to call'} · Bail keeps your hunter safe but loses what you've bet</p>
        <div className="act-row">
          {bail && <button className="btn act fold" onClick={() => act(bail)}>Bail</button>}
          {check && <button className="btn act" onClick={() => act(check)}>Check</button>}
          {call && <button className="btn act" onClick={() => act(call)}>{owe >= me.cash ? `All in ${money(me.cash)}` : `Call ${money(owe)}`}</button>}
          {canRaise && max >= min && (raising
            ? <button className="btn act hot" onClick={() => { if (act({ type: 'raise', player: ME, amount: amt })) { setRaising(false); setAmount(0); } }}>Raise {money(amt)}</button>
            : <button className="btn act hot" onClick={() => setRaising(true)}>Raise…</button>)}
        </div>
      </div>
    );
  }
  if ((v.phase === 'PLAY_GEAR' || v.phase === 'SOLO_PLAY') && h) {
    if (!legal.some((a) => a.type === 'playGear')) return wait('Waiting for everyone to play a card…');
    return (
      <div className="actions">
        <p className="act-note">{v.phase === 'SOLO_PLAY' ? 'You hunt alone. ' : `Round ${h.round}. `}Pick a gear card from your hand. It goes on the table face down.</p>
        <div className="act-row">
          <button className="btn act hot" disabled={!sel} onClick={() => { if (sel && act({ type: 'playGear', player: ME, gear: sel })) setSel(null); }}>{sel ? `Play ${cards.gear[sel].name} face down` : 'Tap a card first'}</button>
        </div>
      </div>
    );
  }
  if (v.phase === 'CHOOSE_HUNTER') return wait(legal.some((a) => a.type === 'pickHunter') ? 'Pick your hunter…' : 'The others are picking hunters…');
  if (v.phase === 'BETWEEN_HUNTS') return wait(v.between?.current && v.between.current !== ME ? `${T.name(v.between.current)} is shopping between hunts…` : 'Next hunt coming up…');
  const opts = legal.filter((a) => a.type !== 'useResource' || v.phase === 'BLAME_REACT');
  if (['BLAME', 'BLAME_REACT', 'HOARD_SWAP'].includes(v.phase) && opts.length) {
    return (
      <div className="actions">
        <p className="act-note">{v.phase === 'BLAME' ? 'Time ran out with no deal. Vote: who gets the blame?' : v.phase === 'HOARD_SWAP' ? 'Your resources are full. Swap one for the new card, or pass.' : "You're being blamed."}</p>
        <div className="act-row">{opts.map((a, i) => <button key={i} className="btn act" onClick={() => act(a)}>{T.action(a)}</button>)}</div>
      </div>
    );
  }
  const inIt = !!h?.deal?.players.includes(ME) || !!h?.shootout?.dealPlayers.includes(ME);
  if (v.phase === 'DEAL' || v.phase === 'LAST_SECOND_DEAL') return wait(inIt ? 'Making a deal…' : "You're out of this one. The others are making a deal…");
  if (v.phase.startsWith('SHOOTOUT') || v.phase === 'TAKE_THINGS') return wait(inIt ? 'Shootout!' : "Shootout in progress. You're out of it.");
  return wait('…');
}

/** Pick a hunter, or shop between hunts: a sheet over the table. */
export function TurnSheet({ ctx }: { ctx: Ctx }) {
  const { v, snap, act, cards } = ctx;
  const legal = snap.legal;
  const me = v.players.find((p) => p.id === ME)!;
  if (v.phase === 'CHOOSE_HUNTER') {
    const picks = legal.filter((a): a is Extract<Action, { type: 'pickHunter' }> => a.type === 'pickHunter');
    if (!picks.length) return null;
    const h = v.hunt!;
    const m = cards.monsters[h.monster.id];
    const cls = CLASSES[m.class as keyof typeof CLASSES];
    return (
      <div className="overlay">
        <div className="sheet">
          <p className="kicker">Hunt {v.huntNo} · {m.name}, a {m.size} {m.class}</p>
          <h2>Who goes on this hunt?</h2>
          <p>Pick one hunter from your crew. Gear in your hunter's suit gets +1. This monster is weak to <b>{cap(cls.weakTo)}</b> (+2) and ignores <b>{cap(cls.ignores)}</b> (counts 0).</p>
          <div className="hand small">{h.myHand.map((g) => <GearCard key={g} cards={cards} id={g} />)}</div>
          <div className="choices">{picks.map((a) => <HunterCard key={a.hunter} cards={cards} id={a.hunter} onClick={() => act(a)} />)}</div>
        </div>
      </div>
    );
  }
  if (v.phase === 'BETWEEN_HUNTS' && v.between?.current === ME) {
    const buys = legal.filter((a): a is Extract<Action, { type: 'buyResource' }> => a.type === 'buyResource');
    const recruit = legal.find((a) => a.type === 'recruit');
    return (
      <div className="overlay">
        <div className="sheet">
          <p className="kicker">Between hunts</p>
          <h2>Shop</h2>
          <p>You have {money(me.cash)}. Buy one resource ({money(v.config.resourceCost)}, hold {v.config.maxResources} at most) and recruit one hunter ({money(v.config.recruitCost)}, crew of {v.config.maxCrew} at most).</p>
          <div className="market">
            {v.market.map((r, i) => {
              const a = buys.find((b) => b.index === i);
              return <ResourceCard key={r.uid} cards={cards} id={r.card} onClick={a ? () => act(a) : undefined} label={`Buy ${money(v.config.resourceCost)}`} />;
            })}
          </div>
          <div className="row end">
            {recruit && <button className="btn" onClick={() => act(recruit)}>Recruit a random hunter ({money(v.config.recruitCost)})</button>}
            <button className="btn hot big" onClick={() => act({ type: 'pass', player: ME })}>Done, next hunt</button>
          </div>
        </div>
      </div>
    );
  }
  return null;
}

function InfoSheet({ ctx, info, onClose }: { ctx: Ctx; info: NonNullable<Info>; onClose: () => void }) {
  const { v, cards, T, snap, act } = ctx;
  const h = v.hunt;
  let body = null;
  if (info.kind === 'monster' && h) {
    const threat = previewThreat(cards, baseConfig, known(v), v.players.filter((p) => p.inHunt && !p.bailed).length);
    body = <MonsterPoster cards={cards} id={h.monster.id} threat={h.monster.threat} adjusted={h.monster.threat === null ? null : threat} bounty={h.monster.bounty} hidden={h.monster.threat === null} />;
  } else if (info.kind === 'trait') {
    const t = cards.traits[info.id];
    body = <><p className="kicker">Trait</p><h2>{t.name}</h2><p>{t.rulesText}</p></>;
  } else if (info.kind === 'player') {
    const p = v.players.find((x) => x.id === info.id)!;
    body = (
      <>
        <p className="kicker">{info.id === ME ? 'You' : 'Player'}</p>
        <h2>{T.name(p.id)} · {money(p.cash)}</h2>
        <p>{p.blame} blame · {p.busts} times bust · crew of {p.crew.length}</p>
        {p.hunter ? <HunterCard cards={cards} id={p.hunter} /> : <p className="muted">Hunter not revealed yet.</p>}
        {info.id === ME && <div className="crew">{p.crew.filter((c) => c !== p.hunter).map((c) => <HunterCard key={c} cards={cards} id={c} small />)}</div>}
        {p.resources.length > 0 && <div className="resources">{p.resources.map((r) => <ResourceCard key={r.uid} cards={cards} id={r.card} uses={r.uses} />)}</div>}
      </>
    );
  } else if (info.kind === 'resources') {
    const me = v.players.find((x) => x.id === ME)!;
    body = (
      <>
        <h2>Your resources</h2>
        <div className="resources">{me.resources.map((r) => {
          const use = snap.legal.find((a) => a.type === 'useResource' && a.resource === r.uid && v.phase !== 'BLAME_REACT');
          return <ResourceCard key={r.uid} cards={cards} id={r.card} uses={r.uses} onClick={use ? () => { act(use); onClose(); } : undefined} label="Use now" />;
        })}</div>
      </>
    );
  }
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet info" onClick={(e) => e.stopPropagation()} role="dialog">
        {body}
        <div className="row end"><button className="btn hot" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
