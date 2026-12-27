import { useEffect, useState } from 'react';
import { config as baseConfig, leaveLoss, previewScore, previewThreat, type Action, type Breakdown, type GameEvent } from '@olj/engine';
import { ME, type Moment } from './local';
import { money } from './text';
import { GearCard, HunterCard, TraitCard } from './cards';
import { Die, SuitIcon } from './art';
import { known, Standings, type Ctx } from './App';

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!active) return; const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, [active]);
  return now;
}

// ------------------------------------------------------------------ setup
export function SetupScreen({ ctx }: { ctx: Ctx }) {
  const { v, cards, act } = ctx;
  const dealt = v.setupDealt ?? [];
  const [keep, setKeep] = useState<string[]>([]);
  const done = v.players.find((p) => p.id === ME)?.hasActed;
  const toggle = (id: string) => setKeep((k) => (k.includes(id) ? k.filter((x) => x !== id) : k.length < 2 ? [...k, id] : [k[1], id]));
  return (
    <div className="overlay">
      <div className="sheet">
        <h2>Choose your crew</h2>
        <p>Keep 2 of these 3 hunters. Each hunt you'll send one of them. Power adds to your total; hit numbers matter if it comes to a shootout.</p>
        <div className="choices">{dealt.map((id) => <HunterCard key={id} cards={cards} id={id} selected={keep.includes(id)} onClick={done ? undefined : () => toggle(id)} />)}</div>
        {done ? <p className="muted">Waiting for the others…</p>
          : <button className="btn hot big" disabled={keep.length !== 2} onClick={() => act({ type: 'keepHunters', player: ME, hunters: keep })}>Keep these two</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ deal
const QUICK = ['Fair split. Take it.', "My gear's loaded. Trust me.", "I've got a Weapon. Just saying.", 'Nobody needs to get hurt.', "We're short. Bail out now.", 'Give me more or I walk.'];

export function DealScreen({ ctx }: { ctx: Ctx }) {
  const { v, snap, T, act, game, cards } = ctx;
  const h = v.hunt!;
  const d = h.deal!;
  const now = useNow(true);
  const purse = v.purse;
  const even = () => { const base = Math.floor(purse / d.players.length); return Object.fromEntries(d.players.map((p, i) => [p, base + (i === 0 ? purse - base * d.players.length : 0)])); };
  const [shares, setShares] = useState<Record<string, number>>(even);
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);
  useEffect(() => { setShares(even()); }, [purse, d.players.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = snap.clock ? Math.max(0, Math.ceil((snap.clock.endsAt - now) / 1000)) : 0;
  const frac = snap.clock ? Math.max(0, (snap.clock.endsAt - now) / (snap.clock.seconds * 1000)) : 0;
  const legal = snap.legal;
  const can = (t: string) => legal.find((a) => a.type === t);
  const setOne = (p: string, val: number) => {
    const others = d.players.filter((q) => q !== p);
    const rest = purse - val;
    const cur = others.reduce((t, q) => t + shares[q], 0);
    const next: Record<string, number> = { [p]: val };
    let given = 0;
    others.forEach((q, i) => {
      const share = i === others.length - 1 ? rest - given : Math.floor(cur > 0 ? (rest * shares[q]) / cur : rest / others.length);
      next[q] = Math.max(0, share); given += next[q];
    });
    setShares(next);
  };
  const mine = h.myPick ? previewScore(cards, baseConfig, { ...known(v), hunter: h.myPick, gear: h.myPlayed }).total : 0;
  const threat = previewThreat(cards, baseConfig, known(v), d.players.length);
  const chat = snap.log.filter((l) => l.chat || (l.ev && ['splitProposed', 'splitAccepted', 'dealCalledOff', 'dealDeclined'].includes(l.ev.type))).slice(-6);
  const total = Object.values(shares).reduce((a, b) => a + b, 0);
  return (
    <div className="overlay deal">
      <div className="sheet">
        <div className="deal-head">
          <div><h2>{d.kind === 'deal' ? 'Make a deal' : 'Last-second deal'}</h2><p>Everyone still in must accept the same split of the purse.</p></div>
          <div className={`clock${left <= 10 ? ' low' : ''}`} aria-live="polite"><b>{left}</b><small>seconds</small></div>
        </div>
        <div className="clockbar"><i style={{ width: `${frac * 100}%` }} /></div>
        <div className="deal-facts">
          <div><small>Purse</small><b>{money(purse)}</b></div>
          <div><small>Your total</small><b>{mine}</b></div>
          <div><small>Threat you know of</small><b>{h.monster.threat === null ? '??' : threat}</b></div>
          {d.limit !== null && <div><small>Splits left</small><b>{d.limit - d.proposals}</b></div>}
        </div>

        {d.proposal && (
          <div className="proposal">
            <h3>{T.name(d.proposer)} {d.proposer === ME ? 'propose' : 'proposes'}</h3>
            <div className="shares">{d.players.map((p) => <div key={p} className={d.accepted.includes(p) ? 'ok' : ''}><span>{T.name(p)}</span><b>{money(d.proposal![p])}</b><small>{d.accepted.includes(p) ? 'accepted' : 'thinking'}</small></div>)}</div>
            <div className="row">
              {can('acceptSplit') && <button className="btn hot" onClick={() => act(can('acceptSplit')!)}>Accept</button>}
              {can('acceptSplit') && <button className="btn" onClick={() => act({ type: 'pass', player: ME })}>Not this one</button>}
            </div>
          </div>
        )}

        {can('proposeSplit') && (
          <div className="propose">
            <h3>Your split</h3>
            {d.players.map((p) => (
              <div key={p} className="slider">
                <label htmlFor={`share-${p}`}>{T.name(p)}</label>
                <input id={`share-${p}`} type="range" min={0} max={purse} value={shares[p] ?? 0} onChange={(e) => setOne(p, Number(e.target.value))} />
                <b>{money(shares[p] ?? 0)}</b>
              </div>
            ))}
            <div className="row">
              <button className="btn" onClick={() => setShares(even())}>Even split</button>
              <button className="btn hot" disabled={total !== purse} onClick={() => act({ type: 'proposeSplit', player: ME, shares })}>Propose</button>
            </div>
          </div>
        )}

        <div className="talk">
          <div className="lines">{chat.map((l) => <p key={l.id} className={l.chat ? 'chat' : ''}>{l.chat ? `${T.name(l.chat.who)}: “${l.chat.text}”` : T.event(l.ev!)}</p>)}</div>
          <div className="quick">{QUICK.map((q) => <button key={q} className="chip" onClick={() => game.say(q)}>{q}</button>)}</div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) { game.say(msg.trim()); setMsg(''); } }}>
            <label htmlFor="say" className="sr">Say something</label>
            <input id="say" value={msg} maxLength={120} placeholder="Say anything. Lying is allowed." onChange={(e) => setMsg(e.target.value)} autoComplete="off" />
            <button className="btn" type="submit">Say</button>
          </form>
        </div>

        <div className="row end">
          <button className="btn" onClick={() => game.endClock()}>Let the clock run out</button>
          {can('callOffDeal') && <button className="btn danger" onClick={() => (sure ? act(can('callOffDeal')!) : setSure(true))}>{sure ? 'Really? You take the blame' : 'Call it off'}</button>}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ shootout
export function hitList(ctx: Ctx, p: string, roll: number): number[] {
  const { v, cards } = ctx;
  const hid = v.players.find((x) => x.id === p)?.hunter;
  if (!hid) return [];
  const out = [...cards.hunters[hid].hits[roll - 1]];
  for (const l of v.loose) for (const e of cards.monsters[l.id].loose) if (e.do === 'addHitNumber' && !out.includes(e.number as number)) out.push(e.number as number);
  if (v.hunt?.shootout?.weapon.includes(p)) out.push(out.includes(7) ? 6 : 7);
  return out.sort((a, b) => a - b);
}

export function ShootoutScreen({ ctx }: { ctx: Ctx }) {
  const { v, snap, T, act, cards } = ctx;
  const h = v.hunt!;
  const so = h.shootout!;
  const me = v.players.find((p) => p.id === ME)!;
  const legal = snap.legal;
  const standing = so.standing.includes(ME);
  const hunter = h.myPick ? cards.hunters[h.myPick] : null;
  const freeLeave = !!hunter?.ability.some((e) => e.do === 'freeLeave' && (e.upToRoll === undefined || so.roll <= (e.upToRoll as number)));
  const loss = freeLeave ? 0 : leaveLoss(me.cash, so.roll, v.config.leaveCost);
  const stays = legal.filter((a): a is Extract<Action, { type: 'shootoutChoice' }> => a.type === 'shootoutChoice' && a.stay);
  const leaves = legal.filter((a): a is Extract<Action, { type: 'shootoutChoice' }> => a.type === 'shootoutChoice' && !a.stay);
  const reveals = legal.filter((a): a is Extract<Action, { type: 'revealGear' }> => a.type === 'revealGear');
  const uses = legal.filter((a): a is Extract<Action, { type: 'useResource' }> => a.type === 'useResource');
  const pass = legal.find((a) => a.type === 'pass');
  const resName = (uid?: string) => cards.resources[me.resources.find((r) => r.uid === uid)?.card ?? '']?.name ?? 'resource';

  let controls = null;
  if (v.phase === 'SHOOTOUT_CHOICE' && standing) {
    controls = so.myChoice ? <p>You've chosen. Waiting for the others…</p> : (
      <>
        <h3>Stay and aim, or leave?</h3>
        <div className="row">{stays.map((a) => <button key={a.target ?? 'none'} className="btn hot" onClick={() => act(a)}>{a.target ? `Aim at ${T.name(a.target)}` : 'Stay (no target)'}</button>)}</div>
        <div className="row">
          {leaves.map((a) => <button key={a.use ?? 'plain'} className="btn" onClick={() => act(a)}>{a.use ? `Leave with ${resName(a.use)}` : freeLeave ? 'Leave for free' : loss > 0 ? `Leave: lose ${money(loss)} and one thing` : 'Leave: lose one thing'}</button>)}
          {!leaves.length && <span className="muted">You can't leave this roll.</span>}
        </div>
        {reveals.map((a) => <button key={a.gear} className="btn" onClick={() => act(a)}>Reveal Weapon ({cards.gear[a.gear].name}): also hit on {hitList(ctx, ME, so.roll).includes(7) ? 6 : 7}</button>)}
      </>
    );
  } else if (v.phase === 'SHOOTOUT_DICE' && legal.length) {
    controls = (
      <>
        <h3>You rolled {so.totals[ME]}. Hit on {hitList(ctx, ME, so.roll).join(', ') || 'nothing'}.</h3>
        <div className="row">
          {reveals.map((a) => <button key={`${a.gear}${a.delta}`} className="btn hot" onClick={() => act(a)}>Scope {a.delta! > 0 ? '+1' : '−1'} → {so.totals[ME] + a.delta!}</button>)}
          {uses.map((a) => <button key={a.resource} className="btn" onClick={() => act(a)}>Reroll ({resName(a.resource)})</button>)}
          {pass && <button className="btn" onClick={() => act(pass)}>Keep it</button>}
        </div>
      </>
    );
  } else if (v.phase === 'SHOOTOUT_DEFEND' && legal.length) {
    controls = (
      <>
        <h3>You're hit by {(so.hits[ME] ?? []).map((p) => T.name(p)).join(' and ')}!</h3>
        <div className="row">
          {reveals.map((a) => <button key={a.gear} className="btn hot" onClick={() => act(a)}>Reveal Armor ({cards.gear[a.gear].name})</button>)}
          {uses.map((a) => <button key={a.resource} className="btn hot" onClick={() => act(a)}>Use {resName(a.resource)}</button>)}
          {pass && <button className="btn danger" onClick={() => act(pass)}>Take the hit</button>}
        </div>
      </>
    );
  } else if (v.phase === 'TAKE_THINGS') {
    const takes = legal.filter((a): a is Extract<Action, { type: 'takeThing' }> => a.type === 'takeThing');
    controls = takes.length ? (
      <><h3>You win! Take one thing from {T.name(so.takeFrom[0])}</h3><div className="row">{takes.map((a, i) => <button key={i} className="btn hot" onClick={() => act(a)}>{T.action(a)}</button>)}</div></>
    ) : <p>{T.name(so.winner)} is taking their pick…</p>;
  } else if (v.phase === 'BLAME' || v.phase === 'BLAME_REACT') {
    const opts = legal.filter((a) => a.type === 'voteBlame' || a.type === 'useResource' || a.type === 'pass');
    controls = opts.length ? (
      <><h3>{v.phase === 'BLAME' ? 'Time ran out. Who gets the blame?' : "You're blamed. Pass it on?"}</h3><div className="row">{opts.map((a, i) => <button key={i} className="btn" onClick={() => act(a)}>{a.type === 'pass' ? 'Take the blame' : T.action(a)}</button>)}</div></>
    ) : <p>Votes are coming in…</p>;
  } else if (v.phase === 'LAST_SECOND_DEAL') {
    controls = <p>The survivors are talking…</p>;
  } else if (!standing) {
    controls = <p>{so.dead.includes(ME) ? 'Your hunter is dead.' : 'You left.'} Watching the rest.</p>;
  } else controls = <p>Waiting…</p>;

  return (
    <div className="overlay shootout">
      <div className="sheet">
        <div className="so-head"><h2>Shootout</h2><span className="roll">Roll {so.roll} of 3</span></div>
        <div className="gunfighters">
          {so.dealPlayers.map((p) => {
            const pl = v.players.find((x) => x.id === p)!;
            const hid = pl.hunter!;
            const dead = so.dead.includes(p), gone = p in so.left;
            const dice = so.dice[p];
            return (
              <div key={p} className={`fighter${dead ? ' dead' : ''}${gone ? ' gone' : ''}${p === ME ? ' me' : ''}`}>
                <div className="prow"><SuitIcon suit={cards.hunters[hid].suit} size={18} /><b>{T.name(p)}</b><span className="grow" /><span>{money(pl.cash)}</span></div>
                <div className="muted">{cards.hunters[hid].name}</div>
                {dead ? <div className="tomb">Dead</div> : gone ? <div className="tomb">Left</div> : (
                  <>
                    <div className="hitnums"><small>Hits on</small>{hitList(ctx, p, so.roll).map((n) => <span key={n} className="hn">{n}</span>)}{!hitList(ctx, p, so.roll).length && <span className="muted">nothing</span>}</div>
                    {dice && <div className="dice"><Die n={dice[0]} /><Die n={dice[1]} /><b>{so.totals[p]}</b>{hitList(ctx, p, so.roll).includes(so.totals[p]) && <span className="hitmark">hit</span>}</div>}
                    {!dice && v.phase === 'SHOOTOUT_CHOICE' && <div className="muted">{pl.hasActed ? 'chosen' : 'choosing…'}</div>}
                    {(so.hits[p] ?? []).length > 0 && <div className="hitby">Hit by {(so.hits[p] ?? []).map((q) => T.name(q)).join(', ')}{(so.blocks[p] ?? 0) > 0 ? ` · blocked ${so.blocks[p]}` : ''}</div>}
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="so-controls">{controls}</div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ moments
export function MomentView({ ctx, m }: { ctx: Ctx; m: Moment }) {
  if (m.kind === 'reveal') return <RevealMoment ctx={ctx} m={m} />;
  if (m.kind === 'roll') return <RollMoment ctx={ctx} m={m} />;
  return <HuntMoment ctx={ctx} m={m} />;
}

function RevealMoment({ ctx, m }: { ctx: Ctx; m: Extract<Moment, { kind: 'reveal' }> }) {
  const { cards, T, game } = ctx;
  const totals = m.ev.totals as Breakdown[];
  const steps: { label: string; add: number; gear?: string; player: string }[] = [];
  for (const t of totals) {
    for (const g of t.gear) steps.push({ label: `${cards.gear[g.id].name}${g.notes.length ? ` (${g.notes.join(', ')})` : ''}`, add: g.value, gear: g.id, player: t.player });
    if (t.flush) steps.push({ label: 'Flush', add: t.flush, player: t.player });
    if (t.patterns) steps.push({ label: 'Pattern bonus', add: t.patterns, player: t.player });
    steps.push({ label: `${cards.hunters[t.hunter].name}'s Power`, add: t.power, player: t.player });
  }
  const [i, setI] = useState(0);
  const done = i >= steps.length;
  useEffect(() => {
    if (done) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setI((x) => x + 1), reduce ? 120 : 520);
    return () => clearTimeout(t);
  }, [i, done]);
  const running = steps.slice(0, i).reduce((a, s) => a + s.add, 0);
  const threat = m.ev.threat as number;
  const pct = Math.min(100, (100 * running) / Math.max(1, threat));
  return (
    <div className="overlay reveal">
      <div className="sheet">
        <h2>The reveal</h2>
        <div className="traits">{m.traits.slice(0, 3).map((id, k) => <div key={k} className={k === 2 ? 'trait-wrap flipped-wrap' : 'trait-wrap'}><TraitCard cards={cards} id={id} index={k + 1} faceUp /></div>)}</div>
        <div className="meter" aria-label={`Total ${running} of Threat ${threat}`}>
          <div className="meter-bar"><i style={{ width: `${pct}%` }} className={running >= threat ? 'made' : ''} /></div>
          <div className="meter-nums"><b>{running}</b><span>Threat {threat}</span></div>
        </div>
        <div className="reveal-rows">
          {totals.map((t) => (
            <div key={t.player} className="reveal-row">
              <b>{T.name(t.player)}</b>
              <div className="hand small">
                {t.gear.map((g) => {
                  const k = steps.findIndex((s) => s.gear === g.id);
                  return k < i ? <GearCard key={g.id} cards={cards} id={g.id} value={g.value} /> : <GearCard key={g.id} cards={cards} id={g.id} faceDown />;
                })}
              </div>
              <span className="muted">{steps.slice(0, i).filter((s) => s.player === t.player).reduce((a, s) => a + s.add, 0)}</span>
            </div>
          ))}
        </div>
        <p className="step">{done ? '' : steps[i - 1]?.label ? `+${steps[i - 1].add} ${steps[i - 1].label}` : 'Flipping the cards…'}</p>
        {done && <div className={`verdict${m.ev.caught ? ' good' : ' bad'}`}>{m.ev.caught ? `Caught! ${running} beats ${threat}.` : `Short by ${threat - running}. It escapes.`}</div>}
        <div className="row end">
          {!done && <button className="btn" onClick={() => setI(steps.length)}>Skip</button>}
          {done && <button className="btn hot big" onClick={() => game.dismissMoment()}>Continue</button>}
        </div>
      </div>
    </div>
  );
}

function RollMoment({ ctx, m }: { ctx: Ctx; m: Extract<Moment, { kind: 'roll' }> }) {
  const { T, game } = ctx;
  const lines = m.events.map((e) => ({ e, text: T.event(e) })).filter((x) => x.text && x.e.type !== 'resourceUsed');
  const rolled = m.events.find((e) => e.type === 'rolled');
  const dice = (rolled?.dice ?? {}) as Record<string, number[]>;
  return (
    <div className="overlay shootout">
      <div className="sheet">
        <div className="so-head"><h2>Roll {m.roll}</h2></div>
        {rolled && <div className="gunfighters">{Object.entries(dice).map(([p, d]) => <div key={p} className={`fighter${p === ME ? ' me' : ''}`}><b>{T.name(p)}</b><div className="dice"><Die n={d[0]} /><Die n={d[1]} /><b>{(rolled.totals as Record<string, number>)[p]}</b></div></div>)}</div>}
        <div className="roll-lines">{lines.map(({ e, text }, i) => <p key={i} className={['hunterKilled', 'hit', 'monsterWakes'].includes(e.type) ? 'big' : ''}>{text}</p>)}</div>
        <div className="row end"><button className="btn hot big" onClick={() => game.dismissMoment()}>Continue</button></div>
      </div>
    </div>
  );
}

const OUTCOME: Record<string, string> = {
  catch: 'Caught', fellShort: 'It got away', shootoutWinner: 'Shootout', shootoutNoWinner: 'Shootout, no winner', soloCatch: 'Caught, solo', soloEscape: 'It got away',
};

function HuntMoment({ ctx, m }: { ctx: Ctx; m: Extract<Moment, { kind: 'hunt' }> }) {
  const { T, game, cards, v } = ctx;
  const start = (m.start?.cash ?? {}) as Record<string, number>;
  const end = m.end.cash as Record<string, number>;
  const key = m.events.filter((e) => ['dealAgreed', 'caught', 'onTheLoose', 'shootoutEnd', 'blamed', 'bust', 'hunterKilled', 'thingTaken', 'gainedCash', 'gainedResource', 'escaped'].includes(e.type));
  const mon = cards.monsters[m.end.monster as string];
  return (
    <div className="overlay">
      <div className="sheet">
        <p className="kicker">Hunt {m.end.hunt as number} · {mon.name}</p>
        <h2>{OUTCOME[m.end.outcome as string] ?? 'Hunt over'}</h2>
        <div className="deltas">
          {Object.keys(end).map((p) => {
            const d = end[p] - (start[p] ?? end[p]);
            return <div key={p} className={p === ME ? 'me' : ''}><span>{T.name(p)}</span><b className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d > 0 ? '+' : ''}{money(d)}</b><small>now {money(end[p])}</small></div>;
          })}
        </div>
        <div className="roll-lines">{key.map((e: GameEvent, i) => { const t = T.event(e); return t ? <p key={i}>{t}</p> : null; })}</div>
        <p className="muted">{m.end.escapes as number} of {v.config.collapseAt} monsters escaped. Pot carried over: {money(m.end.pot as number)}.</p>
        <div className="row end"><button className="btn hot big" onClick={() => game.dismissMoment()}>Continue</button></div>
      </div>
    </div>
  );
}

export function GameOver({ ctx, onNew }: { ctx: Ctx; onNew: () => void }) {
  const { v, T } = ctx;
  const won = v.winners.includes(ME);
  const why = v.endReason === 'retire' ? `retired with ${money(v.config.retireAt)} or more` : v.endReason === 'collapse' ? `had the best standing when the ${v.config.collapseAt}th monster escaped` : 'had the best standing when the monsters ran out';
  return (
    <div className="overlay">
      <div className="sheet">
        <p className="kicker">Game over</p>
        <h2>{won ? (v.winners.length > 1 ? 'You share the win' : 'You win') : `${v.winners.map((p) => T.name(p)).join(' and ')} ${v.winners.length > 1 ? 'win' : 'wins'}`}</h2>
        <p>{v.winners.length > 1 ? 'They' : won ? 'You' : T.name(v.winners[0])} {why}.</p>
        <Standings ctx={ctx} />
        <div className="row end"><button className="btn hot big" onClick={onNew}>New game</button></div>
      </div>
    </div>
  );
}
