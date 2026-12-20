/*
 * Cypher of Kingdoms — interface.
 */
(function () {
  const OAK = window.OAK;
  const { LANDS, GEMS, RANKS, ART, CARD_BACK, CONFIG } = OAK;
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const modal = $('#modal');
  const YOU = 0;

  let game = null;
  const ui = { screen: 'title', players: 4, picked: null, busy: false, rules: false, peek: false, restartAt: 0, rolled: 0 };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pct = (p) => Math.round(p * 100) + '%';
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

  // ------------------------------------------------------------- icons
  const LAND_PATH = {
    Forest: '<path d="M12 2 5 13h4l-3 5h12l-3-5h4z"/><rect x="11" y="18" width="2" height="4"/>',
    Swamp: '<path d="M2 18c3-2 5 2 8 0s5 2 8 0 3 0 4 0v3H2z"/><path d="M7 16V6M12 15V3M17 16V7" stroke="currentColor" stroke-width="2" fill="none"/>',
    Desert: '<circle cx="16" cy="7" r="4"/><path d="M1 20c5-6 9-6 13-2 3-3 6-3 9 0v3H1z"/>',
    Mountain: '<path d="M1 21 9 6l4 7 3-4 7 12z"/>',
  };
  const landIcon = (l) => `<svg viewBox="0 0 24 24" class="ico" style="fill:${LANDS[l].color};color:${LANDS[l].color}" aria-hidden="true">${LAND_PATH[l]}</svg>`;
  const landTag = (l) => `<span class="tag" style="--c:${LANDS[l].color}">${landIcon(l)}${l}</span>`;
  const gemIcon = (g, big) => `<svg viewBox="0 0 24 24" class="ico ${big ? 'big' : ''}" aria-hidden="true"><path d="M6 3h12l4 6-10 13L2 9z" fill="${GEMS[g].color}" stroke="#0006" stroke-width="1"/><path d="M2 9h20M8 3l4 6 4-6M12 9v13" stroke="#fff8" stroke-width=".8" fill="none"/></svg>`;

  // ------------------------------------------------------------- cards
  function creatureCard(c, o = {}) {
    const rk = RANKS[c.power];
    const attrs = o.act ? `data-act="${o.act}" data-id="${esc(c.id)}" role="button" tabindex="0"` : '';
    const desc = special(c.power) ? ` ${special(c.power)}.` : '';
    return `<div class="card ${o.cls || ''}" ${attrs} style="--c:${LANDS[c.land].color}" title="${esc(`${c.land} ${rk.name}, power ${c.power}. Opposite land: ${LANDS[c.land].opposite}.${desc}`)}">
      <div class="c-top"><span class="c-pow">${c.power}</span><span class="c-name">${esc(rk.name)}</span></div>
      <div class="c-art">${ART[rk.art](LANDS[c.land].color)}</div>
      <div class="c-land">${landTag(c.land)}</div>
      ${special(c.power) && !o.noRibbon ? `<div class="c-rib">${special(c.power)}</div>` : ''}
      ${o.note ? `<div class="c-note">${o.note}</div>` : ''}
    </div>`;
  }
  function special(power) {
    if (power === CONFIG.jester) return `Fights as ${CONFIG.jesterPlaysAs} · flips the rolling`;
    if (power === CONFIG.lamb) return 'If slain, its killer dies too';
    return '';
  }
  const backCard = (o = {}) => `<div class="card back ${o.cls || ''}">${CARD_BACK}${o.note ? `<div class="c-note on-back">${o.note}</div>` : ''}</div>`;

  function boardCard(c) {
    if (!c) return '<div class="bcard hidden"><span>?</span></div>';
    if (c.kind === 'land') return `<div class="bcard land" style="--c:${LANDS[c.land].color}">${landIcon(c.land)}<b>${c.land}</b><small>land</small></div>`;
    return `<div class="bcard num"><b class="n">${c.n}</b><small>number</small></div>`;
  }

  function gemCard(r) {
    const g = r.gem;
    return `<div class="gem ${r.gemShown ? '' : 'face-down'}" style="--c:${GEMS[g.suit].color}">
      ${gemIcon(g.suit, true)}<b>${g.suit}</b>${r.gemShown ? `<span class="gv">${g.value}</span><small>point${g.value > 1 ? 's' : ''}</small>` : '<small>value hidden</small>'}</div>`;
  }

  function gemBars(p) {
    const pts = game.points(p).pts;
    return `<div class="gembars">${Object.keys(GEMS).map((g) => {
      const v = Math.min(CONFIG.gemGoal, pts[g]);
      return `<span class="gb" title="${g}: ${pts[g]} of ${CONFIG.gemGoal}">${gemIcon(g)}<span class="bar"><span style="width:${(v / CONFIG.gemGoal) * 100}%;background:${GEMS[g].color}"></span></span><small>${pts[g]}</small></span>`;
    }).join('')}</div>`;
  }

  // Your chances for creature c on the current battlefield.
  function odds(c) {
    const board = game.s.r ? game.s.r.board : [];
    const t = OAK.target(c.power, c.land, board, CONFIG);
    const flipped = c.power === CONFIG.jester;
    return { t, flipped, ch: OAK.chances(t.target, t.rolls, CONFIG, flipped, t.kill) };
  }
  const oddsLine = (c) => { const { t, ch, flipped } = odds(c); return `${flipped ? 'over' : 'under'} ${t.target} · kill ${t.kill}${t.rolls > 1 ? ` · ${t.rolls} rolls` : ''}<br>hit ${pct(ch.hit)} · kill ${pct(ch.kill)}`; };

  const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]] };
  const die = (n) => `<svg viewBox="0 0 100 100" class="die"><rect x="5" y="5" width="90" height="90" rx="16"/>${PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</svg>`;

  // ============================================================ screens
  function render() {
    if (ui.screen === 'title') app.innerHTML = title();
    else app.innerHTML = header() + board();
    modal.innerHTML = ui.rules ? rules() : game && game.s.phase === 'gameOver' && !ui.hideOver ? over() : '';
    const log = $('.log ol');
    if (log) log.scrollTop = log.scrollHeight;
  }

  function title() {
    const sample = [{ power: 12, land: 'Swamp' }, { power: 0, land: 'Mountain' }, { power: 9, land: 'Desert' }, { power: 1, land: 'Forest' }].map((c) => creatureCard(c)).join('');
    return `<main class="title">
      <h1>Cypher of Kingdoms</h1>
      <p class="lede">Darkness falls across the land. An evil power will end all life unless a creature of the worldly realm gathers the gems that unlock the cypher. Every kingdom wants it — and none trusts the others to wield it.</p>
      <div class="show">${sample}</div>
      <p class="goal">Be the first to hold <b>${CONFIG.gemGoal} points of every gem</b>: ${Object.keys(GEMS).map((g) => `${gemIcon(g)} ${g}`).join(' · ')}</p>
      <fieldset class="seats"><legend>Kingdoms at the table</legend>
        ${[2, 3, 4].map((n) => `<label><input type="radio" name="players" value="${n}" ${ui.players === n ? 'checked' : ''}> ${n} (you + ${n - 1})</label>`).join('')}
      </fieldset>
      <div class="btns"><button class="btn primary big" data-act="new">Begin</button><button class="btn big" data-act="rules">How to play</button></div>
    </main>`;
  }

  function header() {
    const r = game.s.r;
    return `<header class="hd"><span class="brand">Cypher of Kingdoms</span>
      <span class="hd-info">Round <b>${game.s.round}</b> · Bank <b>${game.s.bank}</b> mana</span>
      <span class="hd-btns"><button class="btn ghost" data-act="rules">Rules</button>
      <button class="btn ghost ${ui.peek ? 'on' : ''}" data-act="peek" title="Playtest: see rival creatures">Peek</button>
      <button class="btn ghost" data-act="restart">Restart</button></span></header>`;
  }

  function board() {
    return `<div class="layout"><main class="table">${rivals()}${center()}${yourArea()}${actions()}</main><aside class="log"><h3>Chronicle</h3><ol>${game.s.log.map((l) => `<li class="${l.kind}">${esc(l.text)}</li>`).join('')}</ol></aside></div>`;
  }

  function showdownEntry(p) {
    const r = game.s.r;
    const sd = r.result && r.result.showdown;
    return sd ? sd.res.find((x) => x.p === p) : null;
  }

  function diceRow(x) {
    if (!x) return '';
    const anim = ui.rolled !== game.s.r.no ? 'rolling' : '';
    return `<div class="dice ${anim}">${x.rolls.map((y) => `<span class="roll ${y.outcome}">${y.dice.map(die).join('')}<b>${y.total}</b></span>`).join('')}
      <span class="verdict ${x.best}">${x.best === 'kill' ? 'KILL' : x.best === 'hit' ? `HIT <small>${x.gap} away</small>` : 'MISS'}</span><small>needed ${game.s.r.result.showdown.flipped ? 'over' : 'under'} ${x.t.target} · kill ${x.t.kill}</small></div>`;
  }

  function rivals() {
    const s = game.s, r = s.r;
    return `<section class="rivals">${s.players.filter((p) => p.id !== YOU).map((pl) => {
      const p = pl.id;
      let slot = '';
      if (r && r.creature[p]) {
        const sd = showdownEntry(p);
        const c = game.cr(r.creature[p]);
        if (sd || ui.peek) slot = creatureCard(c, { cls: `small ${sd && r.result.showdown.dead.includes(p) ? 'slain' : ''} ${!sd ? 'peek' : ''}` });
        else slot = backCard({ cls: 'small', note: r.playing.includes(p) ? '' : 'retreated' });
      }
      const status = pl.out ? 'Fallen' : r ? (r.playing.includes(p) ? (r.creature[p] || s.phase === 'activate' ? 'In the hunt' : 'Joined') : r.sitting.includes(p) ? 'Sitting out' : r.last[p] === 'retreats' ? 'Retreated' : s.phase === 'optin' || s.phase === 'ante' ? 'Deciding…' : '') : '';
      const turn = s.phase === 'auction' && r.toAct === p;
      return `<div class="rival ${pl.out ? 'out' : ''} ${turn ? 'turn' : ''}">
        <div class="rv-h"><b>${esc(pl.name)}</b><small>${esc(OAK.AI.PERSONALITIES[pl.personality].label)}</small></div>
        <div class="rv-stats"><span class="mana"><span class="orb"></span>${pl.mana}</span><span>${game.ready(p).length} ready · ${pl.hand.length - game.ready(p).length} resting${pl.dead.length ? ` · ${pl.dead.length} slain` : ''}</span></div>
        ${gemBars(p)}
        <div class="rv-b">${slot}<div class="rv-s"><span class="status">${status}</span>${r && r.last[p] ? `<span class="bubble">${esc(r.last[p])}</span>` : ''}${r && r.put[p] ? `<small>wagered ${r.put[p]}</small>` : ''}</div></div>
        ${diceRow(showdownEntry(p))}
      </div>`;
    }).join('')}</section>`;
  }

  function center() {
    const s = game.s, r = s.r;
    if (!r) return '';
    const total = CONFIG.boardCards[0] + CONFIG.boardCards[1];
    const slots = [];
    for (let i = 0; i < total; i++) slots.push(boardCard(r.board[i]));
    let result = '';
    if (s.phase === 'roundEnd' || s.phase === 'gameOver') result = `<div class="outcome ${r.result && (r.result.showdown ? r.result.showdown.shares.includes(YOU) : r.result.winner === YOU) ? 'good' : ''}">${esc(r.outcome)}</div>`;
    return `<section class="center">
      <div class="gemwrap"><span class="lbl">The gem</span>${gemCard(r)}</div>
      <div class="bf"><span class="lbl">Battlefield</span><div class="bslots">${slots.join('')}</div>
        <small class="legend">matching land <b>+${CONFIG.landBonus}</b> hit range · opposite land <b>${CONFIG.oppositePenalty}</b> · kill number never moves · number = power: <b>extra roll</b></small></div>
      <div class="potwrap"><span class="lbl">Pot</span><b class="pot">${r.pot}</b>${r.wager ? `<small>wager ${r.wager}</small>` : ''}</div>
      ${result}
    </section>`;
  }

  function yourArea() {
    const s = game.s, r = s.r, pl = game.player(YOU), ph = s.phase;
    const mine = r && r.creature[YOU] ? game.cr(r.creature[YOU]) : null;
    let active = '';
    if (mine) {
      const sd = showdownEntry(YOU);
      const { t, ch, flipped } = odds(mine);
      active = `<div class="active">${creatureCard(mine, { cls: sd && r.result.showdown.dead.includes(YOU) ? 'slain' : '' })}
        <div class="calc"><h3>Your attack</h3>
          <div class="math">${t.parts.map((x) => `<span>${x.value > 0 && x !== t.parts[0] ? '+' : ''}${x.value} <small>${esc(x.label)}</small></span>`).join(' ')} = <b>${t.target}</b> <small>hit range</small></div>
          <p>Roll 2 dice${t.rolls > 1 ? ` <b>${t.rolls} times</b> (matching number)` : ''}. ${flipped ? 'Over' : 'Under'} <b>${t.target}</b> hits · exactly <b>${t.kill}</b> (your own number — lands never move it) kills every other creature in the showdown.</p>
          <p class="hint">${flipped ? 'Your Jester flips the rolling: every creature in the showdown must roll <b>over</b> its number.' : mine.power === CONFIG.lamb ? 'Your Lamb can barely strike — but whoever kills it dies too, and the spoils go to the bank.' : 'If a rival reveals a Jester, the rolling flips and everyone must roll <b>over</b>.'}</p>
          ${!sd ? `<div class="chance"><span class="hit">Hit ${pct(ch.hit)}</span><span class="kill">Kill ${pct(ch.kill)}</span><span class="miss">Miss ${pct(ch.miss)}</span></div>${r.board.length < CONFIG.boardCards[0] + CONFIG.boardCards[1] ? '<small>Odds use the cards shown so far.</small>' : ''}` : ''}
          ${diceRow(sd)}
        </div></div>`;
    }
    const pickable = ph === 'activate' && r.playing.includes(YOU) && game.actors().includes(YOU);
    const canWake = game.canWake(YOU);
    const hand = pl.hand.map((id) => game.cr(id)).sort((a, b) => a.power - b.power).map((c) => {
      const isActive = r && r.creature[YOU] === c.id;
      if (!c.ready && !isActive) {
        const cost = game.wakeCost(c.id), afford = pl.mana >= cost;
        return creatureCard(c, {
          act: canWake && afford ? 'wake' : null,
          cls: `mini resting ${canWake && afford ? 'wakeable' : ''}`,
          note: canWake ? (afford ? `resting · <b>wake for ${cost}</b>` : `resting · wake ${cost} (can't afford)`) : 'resting',
          noRibbon: true,
        });
      }
      const ok = pickable && c.ready;
      return creatureCard(c, {
        act: ok ? 'pick' : null,
        cls: `mini ${ok ? 'pickable' : ''} ${ui.picked === c.id ? 'sel' : ''} ${isActive ? 'in-play' : ''}`,
        note: ok ? oddsLine(c) : isActive ? 'in battle' : '',
        noRibbon: !ok,
      });
    }).join('');
    const dead = pl.dead.length ? `<div class="lbl slain-lbl">Slain — gone for good</div><div class="hand slain-row">${pl.dead.map((id) => creatureCard(game.cr(id), { cls: 'mini dead', noRibbon: true })).join('')}</div>` : '';
    const nReady = game.ready(YOU).length;
    return `<section class="you">
      <div class="you-h"><h2>Your kingdom</h2><span class="mana big"><span class="orb"></span>${pl.mana} mana</span>${gemBars(YOU)}${r && r.last[YOU] ? `<span class="bubble">${esc(r.last[YOU])}</span>` : ''}</div>
      ${active}
      <div class="lbl">${pickable ? 'Choose a ready creature to activate — face down' : `Your creatures — ${nReady} ready, ${pl.hand.length - nReady} resting${canWake && nReady < pl.hand.length ? ' · tap a resting creature to reactivate it' : ''}`}</div>
      <div class="hand">${hand}</div>${dead}
    </section>`;
  }

  function actions() {
    const s = game.s, r = s.r, ph = s.phase, pl = game.player(YOU);
    let prompt = '', btns = '';
    if (pl.out && ph !== 'gameOver') {
      prompt = '<b>Your kingdom has fallen.</b> The others fight on.';
      btns = ph === 'roundEnd' ? '<button class="btn primary" data-act="next">Next round</button><button class="btn" data-act="skip">Skip to the end</button>' : '';
    } else if (ui.busy) prompt = '<b>The rival kingdoms deliberate…</b>';
    else if (ph === 'ante') {
      prompt = `<b>Round ${s.round}.</b> Everyone paid the ${CONFIG.ante}-mana ante. The next gem is <b>${r.gem.suit}</b> — its value is still hidden.${game.ready(YOU).length < pl.hand.length ? ' You can reactivate resting creatures now.' : ''}`;
      btns = '<button class="btn primary" data-act="flip">Reveal the gem</button>';
    } else if (ph === 'optin' && game.actors().includes(YOU)) {
      const need = Math.max(0, CONFIG.gemGoal - game.points(YOU).pts[r.gem.suit]);
      prompt = `<b>${r.gem.suit} ${r.gem.value}.</b> ${need ? `You need ${need} more ${r.gem.suit}.` : `You already have enough ${r.gem.suit} — but you could keep it from a rival.`} Pay ${CONFIG.optIn} mana to join this round?`;
      if (!game.ready(YOU).length) prompt += ' <b>All your creatures are resting</b> — reactivate one to join.';
      btns = `<button class="btn primary" data-act="join" ${pl.mana >= CONFIG.optIn && game.ready(YOU).length ? '' : 'disabled'}>Join (${CONFIG.optIn} mana)</button><button class="btn" data-act="sit">Sit out</button>`;
    } else if (ph === 'activate' && game.actors().includes(YOU)) {
      const c = ui.picked && game.cr(ui.picked);
      prompt = '<b>Activate a creature face down.</b> Higher power hits more often; rolling its exact power kills. Lands and numbers come next.';
      btns = `<button class="btn primary" data-act="activate" ${c ? '' : 'disabled'}>${c ? `Activate ${esc(RANKS[c.power].name)} (${c.power})` : 'Activate'}</button>`;
    } else if (ph === 'auction' && r.toAct === YOU) {
      const o = game.options(YOU);
      prompt = `<b>Auction ${r.auction} of 2.</b> ${o.owe ? `Meet the wager of ${r.wager} (${o.owe} more) to stay in.` : 'No wager to meet.'}${r.auction === 1 ? ' One more battlefield card follows.' : ' Then the showdown.'}`;
      btns = [
        '<button class="btn" data-act="bet" data-id="fold">Retreat</button>',
        o.canCheck ? '<button class="btn" data-act="bet" data-id="check">Check</button>' : '',
        o.owe ? `<button class="btn" data-act="bet" data-id="call" ${o.canCall ? '' : 'disabled'}>Meet ${o.owe}</button>` : '',
        o.canRaise ? `<button class="btn primary" data-act="bet" data-id="raise">${o.isBet ? `Bid ${o.raiseCost}` : `Raise to ${o.raiseTo}`}</button>` : '',
      ].join('');
    } else if (ph === 'optin' || ph === 'activate' || ph === 'auction') {
      prompt = r.playing.includes(YOU) || ph === 'optin' ? '<b>Waiting for the other kingdoms…</b>' : '<b>You are not in this round.</b> Watching…';
    } else if (ph === 'roundEnd') {
      prompt = `<b>Round over.</b> ${esc(r.outcome)}`;
      btns = '<button class="btn primary" data-act="next">Next round</button>';
    } else if (ph === 'gameOver') {
      prompt = `<b>The night ends.</b> ${esc(s.endReason)}`;
      btns = '<button class="btn primary" data-act="new">New game</button>';
    }
    return `<div class="actions"><span class="prompt">${prompt}</span><span class="btns">${btns}</span></div>`;
  }

  function rules() {
    const opp = Object.entries(LANDS).filter(([l]) => l < LANDS[l].opposite).map(([l, v]) => `${landTag(l)} ↔ ${landTag(v.opposite)}`).join(' &nbsp; ');
    return `<div class="modal-bg" data-act="close"><div class="modal" data-keep><button class="btn small close" data-act="close">Close</button>
      <h2>How to play</h2>
      <p><b>Goal:</b> be the first kingdom to hold <b>${CONFIG.gemGoal} points in each of the four gems</b> (${Object.keys(GEMS).join(', ')}). A kingdom that can't pay the ante, or has no creatures left, falls.</p>
      <p>Each kingdom has creatures of <b>power 0–12</b>, each from a random land: ${Object.keys(LANDS).map(landTag).join(' ')}. Everyone starts with ${CONFIG.startingMana} mana.</p>
      <h3>A round</h3>
      <ol>
        <li><b>Ante ${CONFIG.ante}.</b> The next gem's suit is visible.</li>
        <li><b>The gem is revealed</b> (value 1–5). Pay ${CONFIG.optIn} more to join, or sit out. If only one kingdom joins, it takes the gem and pot.</li>
        <li><b>Activate</b> one of your creatures, face down.</li>
        <li><b>${CONFIG.boardCards[0]} battlefield cards</b> flip: lands or numbers. <b>Auction:</b> bid, meet the wager, or retreat (wagers ${CONFIG.betUnit[0]} at a time).</li>
        <li><b>${CONFIG.boardCards[1]} more card</b> flips. <b>Second auction</b> (wagers ${CONFIG.betUnit[1]} at a time). If everyone else retreats, you win without revealing your creature.</li>
        <li><b>Showdown.</b> Each creature rolls 2 dice. <b>Under its power: hit.</b> <b>Exactly its power: kill</b> — every other creature in the showdown dies.</li>
      </ol>
      <h3>Who gets what</h3>
      <ul>
        <li><b>One kill:</b> the killer takes the whole pot and the gem.</li>
        <li><b>Two or more kills:</b> they all slay each other. Every creature dies; the pot goes to the bank.</li>
        <li><b>Hits:</b> the <b>closest strike</b> wins: the hit that lands nearest its creature's own number takes the whole pot and the gem. A 4 rolling 3 beats a 12 rolling 10. If the closest strikes tie, they split the pot and the gem goes back to the pile.</li>
        <li><b>Lamb slain:</b> its killer dies with it; the pot goes to the bank.</li>
        <li><b>All miss:</b> the pot goes to the bank.</li>
        <li>The bank pours into the next round's pot.</li>
      </ul>
      <h3>Special creatures</h3>
      <ul>
        <li><b>0 · Jester</b> fights as a ${CONFIG.jesterPlaysAs} and <b>flips the rolling</b>: when a Jester is in the showdown, every creature must roll <b>over</b> its number to hit. Exactly the number still kills.</li>
        <li><b>1 · Sacrificial Lamb</b>: if it is killed in a showdown, the creature that killed it dies too — every creature is slain and the spoils go to the bank.</li>
      </ul>
      <h3>Resting and reactivating</h3>
      <ul>
        <li>After a creature is used in a round, it <b>rests</b>. To use it again, pay mana equal to its number (to the bank). The Jester costs ${CONFIG.jesterWakeCost ?? 0}, the number it fights as.</li>
        <li>You can reactivate between battles: at the start of a round or after one ends.</li>
        <li>Slain creatures are gone for good.</li>
      </ul>
      <h3>The battlefield</h3>
      <ul>
        <li>Each land card matching your creature's land: <b>+${CONFIG.landBonus}</b> to its hit range.</li>
        <li>If its opposite land is on the field: <b>${CONFIG.oppositePenalty}</b> to its hit range. Opposites: ${opp}.</li>
        <li>Lands never move the <b>kill number</b>: it is always the creature's own number. A Forest 7 with two Forests hits under 11, but only an exact 7 kills.</li>
        <li>Each number card equal to its power: <b>one extra roll</b>. A kill on any roll counts; otherwise your best hit counts.</li>
      </ul>
      <p class="hint">Higher power hits more often, but the exact number is likeliest around 7. A 12 almost never misses — and almost never kills. Big creatures are also expensive to wake.</p>
    </div></div>`;
  }

  function over() {
    const s = game.s;
    const won = s.winner === YOU;
    return `<div class="modal-bg"><div class="modal small"><h2 class="big">${won ? 'The cypher is yours' : s.winner === 'none' ? 'Darkness wins' : 'Another kingdom prevails'}</h2>
      <p>${esc(s.endReason)}</p><p>Rounds played: ${s.round}.</p>
      <div class="btns"><button class="btn primary" data-act="new">New game</button><button class="btn" data-act="view">See the table</button></div></div></div>`;
  }

  // ============================================================== flow
  function newGame() {
    game = new OAK.Game({ players: ui.players, autoAI: false });
    ui.screen = 'game'; ui.picked = null; ui.hideOver = false; ui.rolled = 0; ui.peek = false;
    game.start();
    render();
    pump();
  }

  // Run rival moves; pause on each auction move so it can be followed.
  async function pump() {
    if (ui.busy || !game) return;
    ui.busy = true;
    const humanOut = () => game.player(YOU).out && game.s.phase === 'ante';
    while (game && (game.aiToAct() || humanOut())) {
      if (game.s.phase === 'auction') { render(); await sleep(CONFIG.aiDelayMs); }
      if (!game) break;
      game.fillAI(true);
    }
    ui.busy = false;
    render();
    if (game && game.s.r && game.s.r.result && game.s.r.result.showdown && ui.rolled !== game.s.r.no) {
      await sleep(900);
      ui.rolled = game.s.r.no;
      render();
    }
  }

  function doAct(fn) {
    try { fn(); } catch (e) { toast(e.message); }
    render();
    pump();
  }

  function onAct(act, id) {
    switch (act) {
      case 'new': return newGame();
      case 'rules': ui.rules = true; return render();
      case 'close': ui.rules = false; return render();
      case 'peek': ui.peek = !ui.peek; return render();
      case 'view': ui.hideOver = true; return render();
      case 'restart':
        if (game.s.phase === 'gameOver' || Date.now() - ui.restartAt < 4000) { game = null; ui.screen = 'title'; return render(); }
        ui.restartAt = Date.now();
        return toast('Press Restart again to abandon this game.');
      case 'flip': return doAct(() => game.flipGem());
      case 'join': return doAct(() => game.submit(YOU, { join: true }));
      case 'sit': return doAct(() => game.submit(YOU, { join: false }));
      case 'pick': ui.picked = id; return render();
      case 'wake': return doAct(() => game.reactivate(YOU, id));
      case 'activate': { const c = ui.picked; ui.picked = null; return doAct(() => game.submit(YOU, { creature: c })); }
      case 'bet': if (!ui.busy) doAct(() => game.submit(YOU, { action: id })); return;
      case 'next': return doAct(() => game.advance());
      case 'skip':
        game.autoAI = true;
        while (game.s.phase === 'roundEnd') game.advance();
        ui.rolled = game.s.r ? game.s.r.no : 0;
        return render();
    }
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    if (t.dataset.act === 'close' && ev.target.closest('[data-keep]') && !ev.target.closest('.close')) return;
    onAct(t.dataset.act, t.dataset.id);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && ui.rules) { ui.rules = false; render(); }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('.card[data-act]')) { ev.preventDefault(); ev.target.click(); }
  });
  document.addEventListener('change', (ev) => { if (ev.target.name === 'players') ui.players = +ev.target.value; });

  window.cypher = { get game() { return game; }, ui };
  render();
})();
