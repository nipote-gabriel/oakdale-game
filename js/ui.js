/*
 * Oakdale Bestiary: Hold'em. Interface.
 * Draws the engine state; turns clicks into engine actions; paces the
 * rival's moves so you can follow them.
 */
(function () {
  const OAK = window.OAK;
  const { MONSTERS, TYPES, ART, CARD_BACK, CONFIG } = OAK;
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const modal = $('#modal');
  const YOU = 0, RIVAL = 1;

  let game = null;
  const ui = { screen: 'title', personality: 'random', army: [], picked: null, busy: false, rules: false, peek: false, restartAt: 0 };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pct = (p) => Math.round(p * 100) + '%';

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ----------------------------------------------------------- pieces
  const TYPE_GLYPH = {
    Fire: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
    Grove: '<path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15z"/><path d="M5 19 14 10" fill="none" stroke="#fff" stroke-width="1.4"/>',
    Stone: '<path d="M3 18 7 8l6-4 6 5 2 9z"/>',
  };
  const typeIcon = (t) => `<svg viewBox="0 0 24 24" class="ti" style="fill:${TYPES[t].color}" aria-hidden="true">${TYPE_GLYPH[t]}</svg>`;
  const typeTag = (t) => `<span class="tt" style="--c:${TYPES[t].color}">${typeIcon(t)}${t}</span>`;
  const weakTo = (t) => Object.keys(TYPES).find((k) => TYPES[k].beats === t);

  function card(defId, o = {}) {
    const d = MONSTERS[defId];
    const attrs = o.act ? `data-act="${o.act}" data-id="${esc(o.id || defId)}" tabindex="0" role="button"` : '';
    return `<div class="card ${o.cls || ''}" ${attrs} style="--c:${TYPES[d.type].color}">
      <div class="c-top"><span class="c-name">${esc(d.name)}</span><span class="c-pow" title="Power">${d.power}</span></div>
      <div class="c-art">${ART[d.id] || ''}</div>
      <div class="c-type">${typeTag(d.type)}</div>
      ${o.small ? '' : `<div class="c-rel">beats <b>${TYPES[d.type].beats}</b> · weak to <b>${weakTo(d.type)}</b></div>`}
      ${o.note ? `<div class="c-note">${o.note}</div>` : ''}
    </div>`;
  }
  const back = (o = {}) => `<div class="card back ${o.cls || ''}">${CARD_BACK}${o.note ? `<div class="c-note on-back">${o.note}</div>` : ''}</div>`;

  const triangle = () => `<div class="tri" aria-label="Fire beats Grove, Grove beats Stone, Stone beats Fire">
      ${typeTag('Fire')}<span class="arr">beats</span>${typeTag('Grove')}<span class="arr">beats</span>${typeTag('Stone')}<span class="arr">beats</span>${typeTag('Fire')}
      <span class="tri-note">+${CONFIG.typeAdvantage} to the winner of the matchup</span></div>`;

  // Win chance for one of your monsters against the rival's public team.
  const odds = (defId) => OAK.winChance(MONSTERS[defId], game.viewFor(YOU).oppArmy, game.s.hand.arenaShown ? game.s.hand.arena : null, CONFIG, OAK.AI.oppPick);

  // ========================================================== screens
  function render() {
    if (ui.screen === 'title') app.innerHTML = title();
    else if (ui.screen === 'build') app.innerHTML = header() + builder();
    else app.innerHTML = header() + board();
    modal.innerHTML = ui.rules ? rulesModal() : game && game.s.phase === 'gameOver' && !ui.hideOver ? overModal() : '';
    const log = $('.log ol');
    if (log) log.scrollTop = log.scrollHeight;
  }

  function title() {
    const pers = [['random', 'Random'], ['aggressive', 'Aggressive — bets big'], ['cautious', 'Cautious — protects its monsters'], ['tricky', 'Tricky — loves a bluff']];
    const show = ['ash_drake', 'wolf_runner', 'stone_sentinel'].map((d) => card(d)).join('');
    return `<main class="title">
      <h1>Oakdale Bestiary</h1>
      <p class="lede">Monsters you collect. Bets you bluff. Send a fighter face down, raise the stakes, and make your rival fold — or slay their army and bleed them dry.</p>
      <div class="show">${show}</div>
      ${triangle()}
      <fieldset class="pers"><legend>Rival</legend>${pers.map(([v, l]) => `<label><input type="radio" name="pers" value="${v}" ${ui.personality === v ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
      <div class="btns">
        <button class="btn primary big" data-act="quick">Quick start</button>
        <button class="btn big" data-act="build">Choose my army</button>
        <button class="btn big" data-act="rules">How to play</button>
      </div>
    </main>`;
  }

  function header() {
    let mid = '';
    if (game && game.s.hand) {
      const b = game.blinds();
      mid = `<span class="hd-info">Hand <b>${game.s.handNo}</b> · Blinds <b>${b.sb}/${b.bb}</b>${b.next ? ` · rising to ${b.next[0]}/${b.next[1]} in ${b.nextIn} hand${b.nextIn === 1 ? '' : 's'}` : ' · maximum'}</span>`;
    }
    return `<header class="hd"><span class="brand">Oakdale Bestiary</span>${mid}
      <span class="hd-btns">
        <button class="btn ghost" data-act="rules">Rules</button>
        ${game ? `<button class="btn ghost ${ui.peek ? 'on' : ''}" data-act="peek" title="Playtest: show the rival's hidden cards">Peek</button>` : ''}
        <button class="btn ghost" data-act="restart">Restart</button>
      </span></header>`;
  }

  function builder() {
    const total = ui.army.reduce((s, d) => s + MONSTERS[d].power, 0);
    const cards = Object.keys(MONSTERS).map((d) => {
      const on = ui.army.includes(d);
      const no = !on && (ui.army.length >= CONFIG.armySize || total + MONSTERS[d].power > CONFIG.armyPowerCap);
      return card(d, { act: 'toggle', cls: `pick ${on ? 'sel' : ''} ${no ? 'dim' : ''}` });
    }).join('');
    const ok = ui.army.length === CONFIG.armySize && total <= CONFIG.armyPowerCap;
    return `<main class="build">
      <h2>Choose your army</h2>
      <p>Pick ${CONFIG.armySize} monsters with total Power of ${CONFIG.armyPowerCap} or less. Mix types so you always have an answer. Your rival will see your team — but never which monster you send.</p>
      <div class="grid">${cards}</div>
      <div class="buildbar"><span>Monsters <b>${ui.army.length}</b>/${CONFIG.armySize}</span><span class="${total > CONFIG.armyPowerCap ? 'over' : ''}">Power <b>${total}</b>/${CONFIG.armyPowerCap}</span>
        <button class="btn" data-act="random-army">Random</button>
        <button class="btn primary" data-act="start" ${ok ? '' : 'disabled'}>Start</button></div>
    </main>`;
  }

  // ============================================================ board
  function board() {
    return `<div class="layout"><main class="table">${rivalZone()}${middle()}${yourZone()}${actions()}</main>${sidebar()}</div>`;
  }

  function teamRow(p) {
    const pl = game.player(p);
    const live = pl.army.map((u) => game.mon(u).defId);
    const dead = pl.fallen.map((u) => game.mon(u).defId);
    return `<div class="team">${live.map((d) => card(d, { small: true, cls: 'mini' })).join('')}${dead.map((d) => card(d, { small: true, cls: 'mini dead' })).join('')}</div>`;
  }

  function bubble(p) {
    const h = game.s.hand;
    const t = h.lastAction[p];
    return t ? `<span class="bubble">${esc(t)}</span>` : '';
  }

  function chips(n, label) { return `<span class="chips"><span class="coin"></span><b>${n}</b> ${label}</span>`; }

  function rivalZone() {
    const s = game.s, h = s.hand, pl = game.player(RIVAL);
    let fighter;
    const revealed = h.result && h.result.st;
    if (revealed) fighter = card(game.mon(h.fighter[RIVAL]).defId, { cls: h.result.winner === YOU || h.result.bothKilled ? 'slain' : 'won' });
    else if (s.phase === 'pick') fighter = h.dealt[RIVAL].map(() => back({ cls: 'small-back' })).join('') + '<span class="hint">choosing…</span>';
    else if (h.folded === RIVAL) fighter = back({ note: 'folded' });
    else fighter = ui.peek ? card(game.mon(h.fighter[RIVAL]).defId, { cls: 'peek', note: 'peek' }) : back();
    return `<section class="zone rival">
      <div class="zone-h"><h2>${esc(pl.name)} <small>${esc(OAK.AI.PERSONALITIES[pl.personality].label)}</small></h2>${chips(pl.chips, 'supplies')}<span class="meta">${pl.army.length} monsters left</span>${bubble(RIVAL)}</div>
      <div class="zone-b"><div class="fighter">${fighter}</div>${teamRow(RIVAL)}</div>
    </section>`;
  }

  function middle() {
    const h = game.s.hand;
    const arena = h.arenaShown
      ? `<div class="arena ${h.arena === 'Calm' ? '' : 'typed'}" style="--c:${h.arena === 'Calm' ? '#8a7a5e' : TYPES[h.arena].color}"><span class="lbl">Arena</span>${h.arena === 'Calm' ? '<b>Calm</b><span>no bonus</span>' : `${typeIcon(h.arena)}<b>${h.arena}</b><span>${h.arena} monsters +${CONFIG.arenaBonus}</span>`}</div>`
      : '<div class="arena hidden"><span class="lbl">Arena</span><b>?</b><span>revealed after the first bets</span></div>';
    const pot = h.pot + h.bets[0] + h.bets[1];
    let result = '';
    if (h.result) {
      const r = h.result;
      if (r.st) {
        const line = (p) => {
          const d = MONSTERS[game.mon(h.fighter[p]).defId];
          return `<div class="sum ${r.winner === p ? 'win' : ''}"><b>${p === YOU ? 'You' : 'Rival'}: ${esc(d.name)}</b> ${r.st[p].parts.map((x) => `${x.value} <small>${esc(x.label)}</small>`).join(' + ')} = <b class="big">${r.st[p].total}</b></div>`;
        };
        const head = r.winner == null ? 'Tie — both fighters fall!' : r.winner === YOU ? 'You win the showdown!' : 'Rival wins the showdown.';
        result = `<div class="result ${r.winner === YOU ? 'good' : r.winner === RIVAL ? 'bad' : ''}"><h3>${head}</h3>${line(YOU)}${line(RIVAL)}
          <p>${r.winner == null ? `Pot of ${r.pot} split.` : `${r.winner === YOU ? 'You take' : 'Rival takes'} the pot of ${r.pot}${r.bounty ? ` plus a bounty of ${r.bounty}` : ''}.`}</p></div>`;
      } else {
        result = `<div class="result ${r.winner === YOU ? 'good' : 'bad'}"><h3>${r.folded === YOU ? 'You folded.' : 'Rival folded!'}</h3><p>${r.winner === YOU ? 'You take' : 'Rival takes'} the pot of ${r.pot}. Both fighters return to camp unseen.</p></div>`;
      }
    }
    return `<section class="middle">
      <div class="pot"><span class="lbl">Pot</span><b>${pot}</b><span>${h.bets[0] || h.bets[1] ? `this round: you ${h.bets[0]} · rival ${h.bets[1]}` : '&nbsp;'}</span></div>
      ${arena}
      ${result || `<div class="howto">${triangle()}<p>Total = Power, +${CONFIG.typeAdvantage} if your type beats theirs, +${CONFIG.arenaBonus} if the Arena matches. Higher total wins; the loser dies.</p></div>`}
    </section>`;
  }

  function yourZone() {
    const s = game.s, h = s.hand, pl = game.player(YOU), ph = s.phase;
    let fighter;
    if (ph === 'pick') {
      fighter = h.dealt[YOU].map((u) => {
        const d = game.mon(u).defId;
        return card(d, { act: 'pick', id: u, cls: `pick ${ui.picked === u ? 'sel' : ''}`, note: `wins <b>${pct(odds(d))}</b> vs their team` });
      }).join('');
    } else {
      const d = game.mon(h.fighter[YOU]).defId;
      const r = h.result;
      const cls = r && r.st ? (r.winner === RIVAL || r.bothKilled ? 'slain' : 'won') : '';
      fighter = card(d, { cls, note: r ? '' : `wins <b>${pct(odds(d))}</b> vs their team` });
    }
    return `<section class="zone you">
      <div class="zone-h"><h2>You</h2>${chips(pl.chips, 'supplies')}<span class="meta">${pl.army.length} monsters left</span>${bubble(YOU)}</div>
      <div class="zone-b"><div class="fighter">${fighter}</div>${teamRow(YOU)}</div>
    </section>`;
  }

  function actions() {
    const s = game.s, h = s.hand, ph = s.phase;
    let prompt = '', btns = '';
    if (ui.busy) prompt = '<b>Rival is thinking…</b>';
    else if (ph === 'pick') {
      prompt = '<b>You were dealt two monsters.</b> Pick one to send into battle, face down.';
      const d = ui.picked && game.mon(ui.picked).defId;
      btns = `<button class="btn primary" data-act="send" ${ui.picked ? '' : 'disabled'}>${d ? `Send ${esc(MONSTERS[d].name)}` : 'Send fighter'}</button>`;
    } else if (ph === 'bet' && h.toAct === YOU) {
      const o = game.options(YOU);
      const stage = h.round === 1 ? 'Before the Arena' : 'After the Arena';
      prompt = `<b>${stage}.</b> ${o.toCall ? `${o.callCost} to call.` : 'No bet to you.'} <span class="sub">Fold to save your monster. Go to showdown and the loser dies.</span>`;
      btns = [
        o.canFold ? '<button class="btn" data-act="bet" data-id="fold">Fold</button>' : '',
        o.canCheck ? '<button class="btn" data-act="bet" data-id="check">Check</button>' : '',
        o.canCall ? `<button class="btn" data-act="bet" data-id="call">Call ${o.callCost}${game.player(YOU).chips === o.callCost ? ' (all in)' : ''}</button>` : '',
        o.canRaise ? `<button class="btn primary" data-act="bet" data-id="raise">${o.raiseIsBet ? `Bet ${o.raiseCost}` : `Raise to ${o.raiseTo}`}${game.player(YOU).chips === o.raiseCost ? ' (all in)' : ''}</button>` : '',
      ].join('');
    } else if (ph === 'handEnd') {
      prompt = '<b>Hand over.</b>';
      btns = '<button class="btn primary" data-act="next">Next hand</button>';
    } else if (ph === 'gameOver') {
      prompt = `<b>Game over.</b> ${esc(s.endReason)}`;
      btns = '<button class="btn primary" data-act="new">New game</button>';
    }
    return `<div class="actions"><span class="prompt">${prompt}</span><span class="btns">${btns}</span></div>`;
  }

  function sidebar() {
    const s = game.s;
    const items = s.log.map((l) => `<li class="${l.kind}">${esc(l.text)}</li>`).join('');
    return `<aside class="log"><h3>Battle log</h3><ol>${items}</ol></aside>`;
  }

  function rulesModal() {
    const L = CONFIG.blindLevels.map(([a, b]) => `${a}/${b}`).join(' → ');
    return `<div class="modal-bg" data-act="close"><div class="modal" data-keep>
      <button class="btn small close" data-act="close">Close</button>
      <h2>How to play</h2>
      <p><b>Goal:</b> knock your rival out. They are out when they have <b>no supplies</b> (blinded out) or <b>no monsters</b> left.</p>
      <h3>Monsters</h3>
      <p>Each monster has a <b>Power</b> (1–6) and a <b>type</b>.</p>${triangle()}
      <h3>Each hand</h3>
      <ol>
        <li><b>Blinds.</b> One player pays the small blind, the other the big blind. They rise every ${CONFIG.handsPerLevel} hands: ${L}.</li>
        <li><b>Deal.</b> You get ${CONFIG.dealtPerHand} random monsters from your army. Send one into battle face down.</li>
        <li><b>Bet.</b> Check, bet, call, raise or fold. Every bet or raise is the size of the big blind (max ${CONFIG.maxRaisesPerRound} per round).</li>
        <li><b>Arena.</b> An Arena card is turned over. If it matches your fighter's type, +${CONFIG.arenaBonus}. Then a second round of betting.</li>
        <li><b>Showdown.</b> Total = Power, +${CONFIG.typeAdvantage} if your type beats theirs, +${CONFIG.arenaBonus} for the Arena. Higher total wins the pot. <b>The loser's monster dies</b>${CONFIG.bounty ? ', and its keeper pays the winner a bounty equal to its Power' : ''}. A tie splits the pot and <b>both</b> fighters die.</li>
      </ol>
      <h3>Folding</h3>
      <p>Fold and you lose what you've bet, but your monster lives and nobody sees it. A strong bet can win without a fight — that's the bluff.</p>
      <p class="hint">Both teams are public. What's hidden is which two monsters each keeper was dealt, and which one they sent. The percentage on your cards is your chance to win a showdown against their team, from public information only.</p>
    </div></div>`;
  }

  function overModal() {
    const s = game.s, w = s.winner;
    const t = w === 'draw' ? 'A draw' : w === YOU ? 'Victory!' : 'Defeat';
    return `<div class="modal-bg"><div class="modal small">
      <h2 class="over">${t}</h2><p>${esc(s.endReason)}</p>
      <p>Hands played: ${s.handNo}. Monsters slain — by you: ${game.player(RIVAL).fallen.length}, by the rival: ${game.player(YOU).fallen.length}.</p>
      <div class="btns"><button class="btn primary" data-act="new">New game</button><button class="btn" data-act="view">See the board</button></div></div></div>`;
  }

  // ============================================================ flow
  function newGame(army) {
    game = new OAK.Game({ personality: ui.personality });
    ui.picked = null; ui.hideOver = false; ui.peek = false;
    game.start(army);
    ui.screen = 'game';
    render();
    pump();
  }

  // Let the rival act one move at a time with a short pause.
  async function pump() {
    if (ui.busy) return;
    while (game && game.aiToAct() && game.s.phase === 'bet') {
      ui.busy = true;
      render();
      await sleep(CONFIG.aiDelayMs);
      if (!game) break;
      game.fillAI(true);
    }
    ui.busy = false;
    render();
  }

  function doAct(fn) {
    try { fn(); } catch (e) { toast(e.message); }
    render();
    pump();
  }

  function onAct(act, id, ev) {
    switch (act) {
      case 'quick': return newGame(OAK.AI.buildArmy('tricky', CONFIG, Math.random));
      case 'build': ui.screen = 'build'; ui.army = []; return render();
      case 'rules': ui.rules = true; return render();
      case 'close': ui.rules = false; return render();
      case 'peek': ui.peek = !ui.peek; return render();
      case 'view': ui.hideOver = true; return render();
      case 'new': game = null; ui.screen = 'title'; return render();
      case 'restart':
        if (!game || game.s.phase === 'gameOver' || Date.now() - ui.restartAt < 4000) { game = null; ui.screen = 'title'; return render(); }
        ui.restartAt = Date.now();
        return toast('Press Restart again to abandon this game.');
      case 'toggle': {
        const total = ui.army.reduce((s, d) => s + MONSTERS[d].power, 0);
        if (ui.army.includes(id)) ui.army = ui.army.filter((d) => d !== id);
        else if (ui.army.length >= CONFIG.armySize) toast(`Your army is full (${CONFIG.armySize}).`);
        else if (total + MONSTERS[id].power > CONFIG.armyPowerCap) toast(`That goes over ${CONFIG.armyPowerCap} total Power.`);
        else ui.army.push(id);
        return render();
      }
      case 'random-army': ui.army = OAK.AI.buildArmy(['aggressive', 'cautious', 'tricky'][Math.floor(Math.random() * 3)], CONFIG, Math.random); return render();
      case 'start': return newGame(ui.army.slice());
      case 'pick': ui.picked = id; return render();
      case 'send': {
        const f = ui.picked;
        ui.picked = null;
        return doAct(() => game.submit(YOU, { fighter: f }));
      }
      case 'bet': if (!ui.busy) doAct(() => game.submit(YOU, { action: id })); return;
      case 'next': return doAct(() => game.advance());
    }
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    if (t.dataset.act === 'close' && ev.target.closest('[data-keep]') && !ev.target.closest('.close')) return;
    onAct(t.dataset.act, t.dataset.id, ev);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && ui.rules) { ui.rules = false; render(); }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('.card[data-act]')) { ev.preventDefault(); ev.target.click(); }
  });
  document.addEventListener('change', (ev) => { if (ev.target.name === 'pers') ui.personality = ev.target.value; });

  window.oakdale = { get game() { return game; }, ui };
  render();
})();
