import { useEffect, useState } from 'react';
import type { Score } from '@olj/engine';
import { ME, type Moment } from './local';
import { money } from './text';
import { GearCard, HunterCard } from './cards';
import { Standings, type Ctx } from './App';

/** The end of a hand: every hand flips, scores count up, the winner takes the chips. */
export function ResultScreen({ ctx, m }: { ctx: Ctx; m: Moment }) {
  const { cards, T, game } = ctx;
  const e = m.ev;
  const [t, setT] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setT(1); return; }
    let raf = 0; const start = performance.now();
    const tick = (now: number) => { const x = Math.min(1, (now - start) / 1200); setT(x); if (x < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [m.id]);
  const mon = cards.monsters[e.monster as string];
  if (e.type === 'lastOneIn') {
    const p = e.player as string;
    return (
      <div className="overlay">
        <div className="sheet result">
          <p className="kicker">{mon.name}</p>
          <h2>{p === ME ? 'Everyone folded. You take it.' : `Everyone else folded. ${T.name(p)} takes it.`}</h2>
          <p className="big-win">+{money((e.pot as number) + (e.bounty as number) + ((e.extra as number) ?? 0))} <small>pot {money(e.pot as number)} + bounty {money(e.bounty as number)}{e.extra ? ` + ${money(e.extra as number)} The Union Rep` : ''}</small></p>
          <p className="muted">Cards stay hidden when nobody else is left.</p>
          <div className="row end"><button className="btn hot big" onClick={() => game.dismissMoment()}>Next hunt</button></div>
        </div>
      </div>
    );
  }
  const hands = e.hands as Record<string, string[]>;
  const scores = e.scores as Record<string, Score>;
  const winners = e.winners as string[];
  const threat = e.threat as number;
  const order = Object.keys(hands).sort((a, b) => scores[b].total - scores[a].total);
  const done = t >= 1;
  return (
    <div className="overlay">
      <div className="sheet result">
        <p className="kicker">Showdown · {mon.name} · Threat {threat}</p>
        <p className="res-traits">{((e.traits as string[]) ?? []).map((t) => <span key={t}><b>{cards.traits[t].name}:</b> {cards.traits[t].rulesText}</span>)}</p>
        <div className="rows">
          {order.map((p) => {
            const sc = scores[p];
            const shown = Math.round(sc.total * t);
            const win = done && winners.includes(p);
            return (
              <div key={p} className={`res-row${win ? ' win' : ''}${p === ME ? ' me' : ''}`}>
                <b className="res-name">{T.name(p)}{(e.hunters as Record<string, string> | undefined)?.[p] && <small>{cards.hunters[(e.hunters as Record<string, string>)[p]].name}</small>}</b>
                <div className="hole small">{hands[p].map((g, i) => <GearCard key={g} cards={cards} id={g} value={sc.cards[i].value} size="small" />)}</div>
                <div className="res-bar"><i style={{ width: `${Math.min(100, (100 * shown) / Math.max(threat, 1) * 0.8)}%` }} className={shown >= threat ? 'made' : ''} /><span className="threat-mark" style={{ left: '80%' }} /></div>
                <b className="res-score">{shown}</b>
                {(() => { const notes = [...sc.cards.flatMap((c) => c.notes), ...sc.bonuses.map((b) => `${b.label} +${b.by}`)]; return notes.length ? <span className="res-notes">{notes.join(' · ')}</span> : null; })()}
              </div>
            );
          })}
        </div>
        <p className="muted">The orange line marks the Threat ({threat}).</p>
        {done && (
          <div className={`verdict${e.caught ? ' good' : ' bad'}`}>
            {e.caught
              ? `${winners.map((w) => T.name(w)).join(' and ')} ${winners.length > 1 ? 'split it' : winners[0] === ME ? 'catch it' : 'catches it'}: +${money((e.potShare as number) + (e.bountyShare as number))}${winners.length > 1 ? ' each' : ''}`
              : `Best hand ${e.best}, short of ${threat}. It escapes. The ${money(e.pot as number)} pot stays on the table.`}
          </div>
        )}
        <div className="row end">
          {!done ? <button className="btn" onClick={() => setT(1)}>Skip</button> : <button className="btn hot big" onClick={() => game.dismissMoment()}>Next hunt</button>}
        </div>
      </div>
    </div>
  );
}

export function GameOver({ ctx, onNew }: { ctx: Ctx; onNew: () => void }) {
  const { v, T } = ctx;
  const me = v.players.find((p) => p.id === ME)!;
  const over = v.phase === 'GAME_OVER';
  const won = over && v.winners.includes(ME);
  return (
    <div className="overlay">
      <div className="sheet">
        <p className="kicker">{over ? 'Game over' : `Hunt ${v.huntNo}`}</p>
        <h2>{!over ? "You're out of money" : won ? (v.winners.length > 1 ? 'You share the win' : 'You win') : `${v.winners.map((p) => T.name(p)).join(' and ')} ${v.winners.length > 1 ? 'win' : 'wins'}`}</h2>
        {!over && <p>You went bust with {v.hunts - v.huntNo + 1} hunts to go. {me.cash === 0 ? '' : ''}</p>}
        <Standings ctx={ctx} />
        <div className="row end"><button className="btn hot big" onClick={onNew}>New game</button></div>
      </div>
    </div>
  );
}

/** The start of the game: you're dealt 2 hunters and keep 1. */
export function PickHunter({ ctx }: { ctx: Ctx }) {
  const { v, cards, act } = ctx;
  return (
    <div className="overlay">
      <div className="sheet pick">
        <p className="kicker">Before the first hunt</p>
        <h2>Pick your hunter</h2>
        <p className="muted">Your hunter plays with you all game. Its Power is added to every hand, cards in its suit get +1, and most have an ability. Everyone picks in secret.</p>
        <div className="pick-row">{v.myOffered.map((h) => <HunterCard key={h} cards={cards} id={h} onPick={() => act({ type: 'pickHunter', player: ME, hunter: h })} />)}</div>
      </div>
    </div>
  );
}
