/*
 * Oakdale Bestiary — interface.
 * Renders the engine state and turns clicks into engine payloads. All
 * hidden-information decisions for display go through `canSee()`.
 */
(function () {
  const OAK = window.OAK;
  const { MONSTERS, TACTICS, ABILITIES, ENCOUNTERS, BATTLEFIELDS, CONDITIONS, TERRAINS, ART, CARD_BACK, glyph, CONFIG } = OAK;
  const $ = (s, el = document) => el.querySelector(s);
  const app = $('#app');
  const modalRoot = $('#modal-root');
  const HUMAN = 0, RIVAL = 1;

  let game = null;
  const ui = {
    screen: 'title', mode: 'constructed', personality: 'random', seed: '', debug: false,
    builder: [], sel: null, selKey: null, anim: null, snap: null, rules: false, lastLogLen: 0,
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fmtPct = (p) => (p * 100).toFixed(1) + '%';
  const signed = (v) => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10);

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function freshSel() {
    return { deploy: [], alloc: {}, withdraw: [], reinforce: null, card: null, target: null, confuse: {}, conseq: null, feed: null };
  }
  function syncSel() {
    const key = game ? `${game.s.round}:${game.s.phase}` : 'none';
    if (key !== ui.selKey) { ui.sel = freshSel(); ui.selKey = key; }
  }

  // --------------------------------------------------------- visibility
  function canSee(uid) {
    const m = game.mon(uid);
    return m.owner === HUMAN || m.revealed || ui.debug;
  }
  const enc = () => game.s.enc;
  const showdownHappened = () => enc() && Object.keys(enc().hiddenBefore).length > 0;

  // ------------------------------------------------------------- cards
  function abilityTitle(d) {
    return d.abilities.map((a) => `${a}: ${ABILITIES[a].text}`).join('\n');
  }
  function cardFace(d, o = {}) {
    const badges = (o.badges || []).map((b) => `<span class="badge ${b.cls || ''}">${esc(b.t)}</span>`).join('');
    const tokens = o.tokens ? `<div class="supply-tokens" title="Committed supplies">${o.tokens}</div>` : '';
    const eff = o.eff != null ? `<span class="c-eff ${o.eff === '?' ? 'q' : ''}" title="Effective strength">${o.eff === '?' ? '?' : Math.round(o.eff * 10) / 10}</span>` : '';
    const title = `${d.name} — ${d.type}, ${d.size}. Upkeep ${d.upkeep}.\nFavored: ${d.favored}. Unfavored: ${d.unfavored}.\n${abilityTitle(d)}\n“${d.flavor}”`;
    return `<div class="card ${o.cls || ''}" ${o.attrs || ''} title="${esc(title)}">
      <div class="c-head"><span class="c-name">${esc(d.name)}</span><span class="c-ovr" title="Overall rating">${d.overall}</span></div>
      <div class="c-art">${ART[d.id] || ''}<span class="c-str" title="Base strength">${d.strength}</span>${eff}</div>
      ${o.copies != null ? `<span class="copies">×${o.copies}</span>` : ''}
      <div class="badges">${badges}</div>${tokens}
      <div class="c-meta"><span>${d.type}</span><span>${d.size}</span><span title="Upkeep">⌂${d.upkeep}</span></div>
      <div class="c-terr"><span class="fav" title="Favored terrain (+2)">▲${d.favored}</span><span class="unf" title="Unfavored terrain (−2)">▼${d.unfavored}</span></div>
      <div class="c-abil">${d.abilities.join(' · ')}</div>
    </div>`;
  }
  function cardBack(o = {}) {
    const badges = (o.badges || []).map((b) => `<span class="badge ${b.cls || ''}">${esc(b.t)}</span>`).join('');
    const tokens = o.tokens ? `<div class="supply-tokens">${o.tokens}</div>` : '';
    return `<div class="card back ${o.cls || ''}" ${o.attrs || ''} title="Hidden monster">${CARD_BACK}<div class="badges">${badges}</div>${tokens}</div>`;
  }
  function tokensHTML(n, pending = 0, sab = 0) {
    let s = '';
    for (let i = 0; i < n; i++) s += `<span class="tok ${i < sab ? 'sab' : ''}"></span>`;
    for (let i = 0; i < pending; i++) s += '<span class="tok pending"></span>';
    return s;
  }
  function monsterCard(uid, o = {}) {
    const m = game.mon(uid);
    const d = MONSTERS[m.defId];
    const badges = (o.badges || []).slice();
    if (m.owner === HUMAN) badges.push(m.revealed ? { t: '👁 known', cls: 'eye' } : { t: 'hidden' });
    if (m.captured) badges.push({ t: 'captured', cls: 'cap' });
    const attrs = o.click ? `data-act="mon" data-uid="${uid}"` : '';
    const cls = [o.cls || '', o.click ? 'clickable' : ''].join(' ');
    if (!canSee(uid)) return cardBack({ ...o, cls, attrs: '', badges });
    const peek = m.owner !== HUMAN && !m.revealed ? ' debug-peek' : '';
    if (peek) badges.push({ t: 'debug peek', cls: 'supp' });
    return cardFace(d, { ...o, cls: cls + peek, attrs, badges });
  }

  // -------------------------------------------------------------- dice
  const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]] };
  const dieSVG = (n, rolling) => `<svg viewBox="0 0 100 100" class="die ${rolling ? 'rolling' : ''}"><rect x="5" y="5" width="90" height="90" rx="16"/>${(PIPS[n] || []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</svg>`;

  // ======================================================== SCREENS
  function render() {
    if (ui.screen === 'title') app.innerHTML = renderTitle();
    else if (ui.screen === 'builder') app.innerHTML = renderBuilder();
    else if (game && game.s.phase === 'draft') app.innerHTML = renderTop() + renderDraft();
    else if (game) { syncSel(); app.innerHTML = renderTop() + renderBoard(); }
    renderModal();
    const log = $('.log');
    if (log && game && game.s.log.length !== ui.lastLogLen) { log.scrollTop = log.scrollHeight; ui.lastLogLen = game.s.log.length; }
    else if (log && ui.logScroll != null) log.scrollTop = ui.logScroll;
  }

  function renderTitle() {
    const pers = [['random', 'Random', 'A surprise temperament.'], ['aggressive', 'Aggressive', 'Commits resources and accepts combat risk.'], ['conservative', 'Conservative', 'Prioritises survival and preserving supplies.'], ['deceptive', 'Deceptive', 'Varies deployments and sometimes bluffs.']];
    const radio = (name, val, cur, label, sub) => `<label class="choice"><input type="radio" name="${name}" value="${val}" ${cur === val ? 'checked' : ''} data-act="${name}"><span><b>${label}</b><small>${sub}</small></span></label>`;
    const samples = ['ash_drake', 'moss_wisp', 'ironback', 'ember_phoenix', 'hive_soldier'].map((id) => cardFace(MONSTERS[id])).join('');
    return `<div class="screen parchment">
      <div class="hero"><h1>Oakdale Bestiary</h1><p class="tag">A game of beasts, bluffs and bread — commit, conceal, or retreat.</p></div>
      <div class="gallery">${samples}</div>
      <div class="opts">
        <div class="opt-group"><h3>Mode</h3>
          ${radio('mode', 'constructed', ui.mode, 'Constructed', `Pick ${CONFIG.rosterSize} distinct monsters, total rating ≤ ${CONFIG.overallRatingCap}. Rival rosters start hidden.`)}
          ${radio('mode', 'draft', ui.mode, 'Draft', `Snake-draft from a public pool of ${Object.keys(MONSTERS).length * CONFIG.monsterCopiesInDraftPool} cards. No cap; identities public, deployments hidden.`)}
        </div>
        <div class="opt-group"><h3>Rival temperament</h3>${pers.map(([v, l, s]) => radio('pers', v, ui.personality, l, s)).join('')}</div>
        <div class="opt-group"><h3>Playtest</h3>
          <label class="choice"><input type="checkbox" data-act="debug-check" ${ui.debug ? 'checked' : ''}><span><b>Debug mode</b><small>Reveal all cards, AI reasoning and true calculations.</small></span></label>
          <label class="choice"><span><b>Seed</b><small>Optional — replays the same shuffles and dice.</small><input id="seed" value="${esc(ui.seed)}" placeholder="random" style="width:9em"></span></label>
          <p class="hint">${CONFIG.rounds} encounters · ${CONFIG.startingSupplies} starting supplies · upkeep after rounds ${CONFIG.upkeepAfterRounds.join(', ')}</p>
        </div>
      </div>
      <div class="start-row">
        <button class="btn primary big" data-act="begin">Begin</button>
        <button class="btn moss big" data-act="quick">Quick start</button>
        <button class="btn big" data-act="rules">Rules</button>
      </div>
    </div>`;
  }

  function renderBuilder() {
    const total = sum(ui.builder.map((d) => MONSTERS[d].overall));
    const over = total > CONFIG.overallRatingCap;
    const cards = Object.keys(MONSTERS).map((id) => {
      const sel = ui.builder.includes(id);
      const would = !sel && (ui.builder.length >= CONFIG.rosterSize || total + MONSTERS[id].overall > CONFIG.overallRatingCap);
      return cardFace(MONSTERS[id], { cls: `clickable ${sel ? 'selected' : ''} ${would ? 'dim' : ''}`, attrs: `data-act="build-toggle" data-def="${id}"` });
    }).join('');
    const ok = ui.builder.length === CONFIG.rosterSize && !over;
    return `${renderTop(true)}<div class="screen parchment">
      <h2>Assemble your bestiary</h2>
      <p>Choose ${CONFIG.rosterSize} distinct monsters with a combined overall rating of at most ${CONFIG.overallRatingCap}. Overall rating is only a budget — it is never used in combat. Hover a card for its abilities.</p>
      <div class="gallery">${cards}</div>
      <div class="builder-bar">
        <span class="meter">Chosen <b>${ui.builder.length}</b> / ${CONFIG.rosterSize}</span>
        <span class="meter ${over ? 'over' : ''}">Rating <b>${total}</b> / ${CONFIG.overallRatingCap}</span>
        <button class="btn" data-act="build-random">Random roster</button>
        <button class="btn" data-act="build-clear">Clear</button>
        <button class="btn primary" data-act="build-start" ${ok ? '' : 'disabled'}>Start match</button>
      </div>
    </div>`;
  }

  function renderDraft() {
    const s = game.s;
    const dr = s.draft;
    const turn = dr.order[dr.pick];
    const mine = game.player(HUMAN).roster.map((u) => game.mon(u).defId);
    const theirs = game.player(RIVAL).roster.map((u) => game.mon(u).defId);
    const myTurn = turn === HUMAN;
    const avail = new Set(game.draftAvailable(HUMAN));
    const cards = Object.keys(MONSTERS).map((id) => {
      const left = dr.pool.filter((u) => game.mon(u).defId === id && game.mon(u).owner == null);
      const can = myTurn && left.some((u) => avail.has(u));
      const owned = mine.includes(id);
      return cardFace(MONSTERS[id], {
        copies: left.length,
        cls: `${can ? 'clickable' : 'dim'} ${owned ? 'selected' : ''}`,
        attrs: can ? `data-act="draft-pick" data-uid="${left.find((u) => avail.has(u))}"` : '',
        badges: [owned ? { t: 'yours', cls: 'eye' } : null, theirs.includes(id) ? { t: 'rival has', cls: 'cap' } : null].filter(Boolean),
      });
    }).join('');
    const order = dr.order.map((p, i) => `<span class="chip" style="${i === dr.pick ? 'background:var(--gold)' : i < dr.pick ? 'opacity:.5' : ''}">${i + 1}. ${p === HUMAN ? 'You' : 'Rival'}</span>`).join('');
    return `<div class="screen parchment">
      <h2>Snake draft</h2>
      <div class="turn">${myTurn ? `<b>Your pick</b> — ${mine.length + 1} of ${CONFIG.rosterSize}` : 'Rival is choosing…'}</div>
      <div class="mini-list" style="justify-content:center">${order}</div>
      <p class="hint" style="text-align:center">Each keeper may draft only one copy of each design. Drafted identities are public knowledge.</p>
      <div class="gallery">${cards}</div>
      <div class="draft-cols">
        <div class="panel"><h3>Your picks</h3><div class="mini-list">${mine.map((d) => `<span class="chip">${MONSTERS[d].name}</span>`).join('') || '<i>none yet</i>'}</div></div>
        <div class="panel"><h3>Rival's picks</h3><div class="mini-list">${theirs.map((d) => `<span class="chip">${MONSTERS[d].name}</span>`).join('') || '<i>none yet</i>'}</div></div>
      </div>
    </div>`;
  }

  const PHASES = [['deploy', 'Deploy'], ['stakes', 'Stakes'], ['reinforce', 'Conditions'], ['tactics', 'Showdown'], ['decision', 'Fight?'], ['resolve', 'Resolve'], ['upkeep', 'Upkeep']];
  function phaseIndex(ph) {
    return { deploy: 0, stakes: 1, reinforce: 2, tactics: 3, decision: 4, consequence: 5, encounterEnd: 5, upkeep: 6, upkeepDone: 6, gameOver: 7 }[ph] ?? -1;
  }
  function renderTop(minimal) {
    let mid = '';
    if (!minimal && game && game.s.phase !== 'draft') {
      const pi = phaseIndex(game.s.phase);
      mid = `<span class="roundinfo">Encounter <b>${Math.min(game.s.round, CONFIG.rounds)}</b> / ${CONFIG.rounds}</span>
        <span class="phase-track">${PHASES.map(([k, l], i) => `<span class="${i === pi ? 'on' : i < pi ? 'done' : ''}">${l}</span>`).join('')}</span>`;
    }
    return `<header class="topbar">
      <span class="title">Oakdale Bestiary${game && !minimal ? `<small>${game.s.mode === 'draft' ? 'Draft' : 'Constructed'} · seed ${game.s.seed}</small>` : ''}</span>
      ${mid}
      <button class="btn ghost small" data-act="rules">Rules</button>
      <button class="btn ghost small ${ui.debug ? 'on' : ''}" data-act="debug">Debug</button>
      <button class="btn ghost small" data-act="restart">Restart</button>
    </header>`;
  }

  // ========================================================= BOARD
  function previewCalc() {
    const e = enc();
    if (!e) return null;
    if (showdownHappened() && e.calc) return { calc: e.calc, final: true };
    return { calc: game.computeArmies({}, ui.debug ? {} : { preview: true, viewer: HUMAN }), final: false };
  }
  function effFor(calc, side, uid) {
    const m = calc && calc[side].monsters.find((x) => x.uid === uid);
    return m ? m.total : null;
  }

  function renderBoard() {
    const s = game.s;
    const e = s.enc;
    const pc = previewCalc();
    return `<div class="layout"><div class="board">
      ${renderOpponent(pc)}
      ${renderCenter(pc)}
      ${renderMine(pc)}
      ${renderActions()}
    </div><aside class="side">${renderLog()}</aside></div>`;
  }

  function displayStat(p, key) {
    if (ui.anim && ui.snap) return ui.snap[key][p];
    return game.player(p)[key];
  }

  function inEncounterView() {
    const ph = game.s.phase;
    return ['deploy', 'stakes', 'reinforce', 'tactics', 'decision', 'consequence', 'encounterEnd', 'gameOver'].includes(ph) && enc() && !enc().inCamp;
  }

  function renderOpponent(pc) {
    const s = game.s, e = s.enc, pl = game.player(RIVAL);
    const side = e && inEncounterView() ? e.sides[RIVAL] : { deployed: [], withdrawn: [], alloc: {} };
    const inField = new Set([...side.deployed, ...side.withdrawn]);
    const rest = pl.roster.filter((u) => !inField.has(u));
    rest.sort((a, b) => (canSee(b) ? 1 : 0) - (canSee(a) ? 1 : 0)); // face-up first: hides which back left
    const ph = s.phase;
    const allVisible = side.deployed.every(canSee);
    const targetable = (u) => {
      if (ph === 'tactics' && ui.sel.card) {
        const t = TACTICS[cardById(ui.sel.card).id];
        return t.target === 'enemy';
      }
      if (ph === 'consequence' && e.winner === HUMAN) return e.consequence.options.includes(u);
      return false;
    };
    const fx = e && e.effects;
    const field = side.deployed.map((u) => {
      let eff = null;
      if (pc && canSee(u)) eff = pc.final || allVisible || ui.debug ? effFor(pc.calc, RIVAL, u) : '?';
      else eff = '?';
      const sab = fx && fx.sabotaged ? fx.sabotaged[u] || 0 : 0;
      const badges = [];
      if (fx && fx.suppressed && fx.suppressed[u]) badges.push({ t: 'confused', cls: 'supp' });
      if (ui.sel && (ui.sel.target === u || ui.sel.conseq === u || Object.values(ui.sel.confuse || {}).includes(u))) badges.push({ t: '◎ target', cls: 'cap' });
      const tg = targetable(u);
      const cls = `${tg ? 'target clickable' : ''} ${ui.sel && (ui.sel.target === u || ui.sel.conseq === u) ? 'targeted' : ''}`;
      const html = canSee(u) ? monsterCard(u, { eff, tokens: tokensHTML(side.alloc[u] || 0, 0, sab), cls, badges, click: tg })
        : cardBack({ tokens: tokensHTML(side.alloc[u] || 0), badges });
      return `<div class="slot">${html}</div>`;
    }).concat(side.withdrawn.map((u) => `<div class="slot">${canSee(u) ? monsterCard(u, { cls: 'withdrawn', badges: [{ t: 'withdrawn', cls: 'wd' }], tokens: tokensHTML(side.alloc[u] || 0) }) : cardBack({ cls: 'withdrawn', badges: [{ t: 'withdrawn', cls: 'wd' }], tokens: tokensHTML(side.alloc[u] || 0) })}</div>`)).join('');
    const known = s.mode === 'draft' || pl.roster.every((u) => game.mon(u).revealed);
    const upkeep = known || ui.debug ? game.upkeepCost(RIVAL) : '?';
    const scout = s.mode === 'draft' ? `<div class="scout"><b>Scouting report</b> (drafted, public): ${pl.roster.map((u) => MONSTERS[game.mon(u).defId].name).join(', ')}</div>` : '';
    const grave = pl.grave.length ? `<div class="scout"><b>Fallen:</b> ${pl.grave.map((u) => (game.mon(u).revealed || s.mode === 'draft' || ui.debug ? MONSTERS[game.mon(u).defId].name : 'unknown')).join(', ')}</div>` : '';
    const hand = ui.debug ? pl.hand.map((c) => `<span class="chip">${TACTICS[c.id].name}</span>`).join(' ') : pl.hand.map(() => '<div class="tcard back">✦</div>').join('');
    return `<section class="zone parchment">
      <div class="zone-head"><span class="who">${esc(pl.name)}</span>
        <span class="stat vp">VP <b>${displayStat(RIVAL, 'vp')}</b></span>
        <span class="stat sup">Supplies <b>${displayStat(RIVAL, 'supplies')}</b></span>
        <span class="stat">Monsters <b>${pl.roster.length}</b></span>
        <span class="stat" title="Upkeep due at each upkeep phase">Upkeep <b>${upkeep}</b></span>
        <span class="stat">Tactics <b>${pl.hand.length}</b></span>
        <div class="hand" style="margin-left:auto">${hand}</div>
      </div>
      <div class="zone-body">
        <div class="zb-field"><div class="row-label">Deployed</div>
          <div class="row field ${field ? '' : 'empty'}" data-empty="No monsters deployed">${field}</div></div>
        <div class="zb-camp"><div class="row-label">In camp</div>
          <div class="row mini">${rest.map((u) => monsterCard(u, {})).join('') || '<span class="hint">— none —</span>'}</div>
          ${scout}${grave}</div>
      </div>
    </section>`;
  }

  function envCard(key, label, value, desc, shown, extraCls = '') {
    if (!shown) return `<div class="env hidden"><div class="lbl">${label}</div><div class="val">?</div><div class="desc">face down</div></div>`;
    const g = key === 'reward' ? glyph('Reward') : glyph(value);
    return `<div class="env ${extraCls}"><div class="lbl">${label}</div>${g}<div class="val">${esc(value)}</div><div class="desc">${esc(desc)}</div></div>`;
  }

  function breakdownTable(calc, side) {
    return `<table class="breakdown">${calc[side].monsters.map((m) => `
      <tr class="mh"><td>${esc(m.name)}${m.suppressed ? ' <span class="badge supp">confused</span>' : ''}</td><td class="v">${m.total}</td></tr>
      ${m.parts.map((p) => `<tr><td>${esc(p.label)}</td><td class="v ${p.value > 0 ? 'pos' : p.value < 0 ? 'neg' : ''}">${p.value === 0 ? '—' : signed(p.value)}</td></tr>`).join('')}
      ${m.rawTotal < 0 ? '<tr><td>Floor (minimum 0)</td><td class="v">0</td></tr>' : ''}`).join('')}
      <tr class="mh"><td>Army total</td><td class="v">${calc[side].total}</td></tr></table>`;
  }

  function renderCenter(pc) {
    const s = game.s, e = s.enc;
    if (!e) return '';
    const sh = e.shown, c = e.cards;
    const inEnc = inEncounterView();
    const env = `<div class="env-row">
      ${envCard('terrain', 'Terrain', c.terrain, TERRAINS[c.terrain].text, sh.terrain)}
      ${envCard('battlefield', 'Battlefield', c.battlefield, BATTLEFIELDS[c.battlefield].text, sh.battlefield)}
      ${envCard('condition', 'Condition', c.condition, CONDITIONS[c.condition].text, sh.condition)}
      ${envCard('reward', 'Reward', `${c.reward} supplies`, 'to the winner', sh.reward)}
      ${envCard('encounter', 'Encounter', c.encounter, ENCOUNTERS[c.encounter].text, sh.encounter)}
      <div class="env pot"><div class="lbl">Pot</div><div class="val">${e.pot}</div><div class="desc">committed supplies<br>You ${e.sides[0].committed} · Rival ${e.sides[1].committed}</div></div>
    </div>`;
    if (!inEnc) return `<section class="center parchment">${env}${renderUpkeepPanel()}</section>`;

    const A = e.armyA;
    const armyLine = `<div class="hint">${A === HUMAN ? '<b>You are Army A</b> — you win if the roll is <b>above</b> the target.' : '<b>You are Army B</b> — you win if the roll is <b>below</b> the target.'} Ties reroll.</div>`;
    let strength = '';
    const myT = pc ? pc.calc[HUMAN].total : 0;
    const theirVisible = pc && (pc.final || ui.debug || e.sides[RIVAL].deployed.every(canSee));
    const theirT = theirVisible ? pc.calc[RIVAL].total : '?';
    const probReady = e.probA != null && ['decision', 'consequence', 'encounterEnd', 'gameOver'].includes(s.phase) && e.effects;
    let prob = '';
    if (probReady) {
      const p = game.winProbability(HUMAN);
      prob = `<div class="probbar"><div class="p" style="width:${p * 100}%"></div></div>
        <div class="probtext"><span>You <b>${fmtPct(p)}</b></span><span>Target <b>${e.target}</b> (7 + B − A, clamped ${CONFIG.combat.targetMin}–${CONFIG.combat.targetMax})</span><span>Rival <b>${fmtPct(1 - p)}</b></span></div>`;
    } else if (ui.debug && pc && e.sides[0].deployed.length && e.sides[1].deployed.length) {
      const pa = OAK.winProbabilityA(pc.calc[A].total, pc.calc[1 - A].total, CONFIG);
      const p = A === HUMAN ? pa : 1 - pa;
      prob = `<div class="debug-box">Debug: true current odds (no tactics yet) — you ${fmtPct(p)}, target ${OAK.combatTarget(pc.calc[A].total, pc.calc[1 - A].total, CONFIG)}</div>`;
    }
    strength = `<div class="panel"><h3>Armies ${pc && pc.final ? '' : '<span class="hint">(known modifiers so far)</span>'}</h3>
      <div class="vs"><span>You<br><span class="num mine">${myT}</span></span><span class="hint">vs</span><span style="text-align:right">Rival<br><span class="num theirs">${theirT}</span></span></div>
      ${armyLine}${prob}</div>`;

    // Tactics & dice panel
    let right = '';
    if (e.effects) {
      const t0 = e.sides[0].tactic, t1 = e.sides[1].tactic;
      right += `<div><b>Tactics revealed:</b> You — ${t0 ? TACTICS[t0].name : 'none'}${e.effects.cancelled[0] ? ' (cancelled)' : ''}; Rival — ${t1 ? TACTICS[t1].name : 'none'}${e.effects.cancelled[1] ? ' (cancelled)' : ''}.</div>
        ${e.effects.notes.length ? `<ul class="notes">${e.effects.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
    }
    if (e.sides[0].decision) right += `<div style="margin-top:.3rem"><b>Choices:</b> You ${e.sides[0].decision.toUpperCase()} · Rival ${e.sides[1].decision.toUpperCase()}</div>`;
    if (e.roll || ui.anim) right += renderDice();
    if (!right) right = `<div class="hint">${hintFor(s.phase)}</div>`;
    const tacticsPanel = `<div class="panel"><h3>Showdown</h3>${right}</div>`;

    // Breakdown
    let breakdown = '';
    if (pc && e.sides[0].deployed.length) {
      const showTheirs = pc.final || ui.debug || e.sides[RIVAL].deployed.every(canSee);
      breakdown = `<details class="panel" style="grid-column:1/-1" ${pc.final ? 'open' : ''}><summary><b>Strength breakdown</b></summary>
        <div class="bd-cols"><div><h3>Your army</h3>${breakdownTable(pc.calc, HUMAN)}</div>
        <div><h3>Rival army</h3>${showTheirs && e.sides[RIVAL].deployed.length ? breakdownTable(pc.calc, RIVAL) : '<p class="hint">Hidden until the showdown.</p>'}</div></div></details>`;
    }

    let outcome = '';
    if (['encounterEnd', 'gameOver'].includes(s.phase) && e.outcome && !ui.anim) {
      const cls = e.winner === HUMAN ? 'win' : e.winner === RIVAL ? 'loss' : 'none';
      outcome = `<div class="outcome ${cls}">${esc(e.outcome)}${e.consequence && e.consequence.result ? `<small>${esc(e.consequence.result)}</small>` : ''}</div>`;
    }
    let debug = '';
    if (ui.debug) {
      const nxt = (k) => s.decks[k].draw.slice(-1)[0];
      debug = `<div class="debug-box">Debug · hidden cards this encounter: battlefield ${c.battlefield}, condition ${c.condition}, reward ${c.reward}, encounter ${c.encounter}. Next terrain: ${nxt('terrain') ?? '(reshuffle)'}. Rival personality: ${game.player(RIVAL).personality}.</div>`;
    }
    return `<section class="center parchment">${env}${outcome}${strength}${tacticsPanel}${breakdown}${debug}</section>`;
  }

  function hintFor(ph) {
    return {
      deploy: 'Deploy one or two monsters face down — or pass. Your rival sees only how many you send.',
      stakes: 'Commit supplies to raise your strength — and to make your rival wonder what you are hiding.',
      reinforce: 'The weather has turned. Withdraw, reinforce, or raise the stakes.',
      tactics: 'All remaining monsters are revealed. Choose a tactical card in secret.',
    }[ph] || '';
  }

  function renderDice() {
    const e = enc();
    const a = ui.anim;
    if (a) {
      return `<div class="dice-tray"><span id="die0">${dieSVG(a.faces[0], a.rolling)}</span><span id="die1">${dieSVG(a.faces[1], a.rolling)}</span><span class="dice-total" id="dice-total">${a.text}</span></div><div class="roll-hist" id="roll-hist">Target ${e.roll.target}</div>`;
    }
    const last = e.roll.rolls[e.roll.rolls.length - 1];
    const hist = e.roll.rolls.length > 1 ? `Ties rerolled: ${e.roll.rolls.slice(0, -1).map((r) => sum(r)).join(', ')}` : '';
    const winTxt = e.roll.winner === HUMAN ? 'You win the roll!' : 'Rival wins the roll.';
    return `<div class="dice-tray">${dieSVG(last[0])}${dieSVG(last[1])}<span class="dice-total">${sum(last)}</span></div>
      <div class="roll-hist">Target ${e.roll.target} · Army A needs above, Army B below · <b>${winTxt}</b>${hist ? '<br>' + hist : ''}</div>`;
  }

  function renderUpkeepPanel() {
    const s = game.s;
    if (!s.upkeep) return '';
    const ph = s.phase;
    const rows = [HUMAN, RIVAL].map((p) => {
      const pl = game.player(p);
      const r = s.upkeep.results[p];
      const cost = ph === 'upkeep' ? game.upkeepCost(p) : r.cost;
      const starved = r && r.starved.length ? ` · <span class="hist-l">starved: ${r.starved.map((u) => (game.mon(u).revealed || p === HUMAN || s.mode === 'draft' || ui.debug ? MONSTERS[game.mon(u).defId].name : 'a hidden monster')).join(', ')}</span>` : '';
      const forage = s.upkeep.forage[p] ? `forage +${s.upkeep.forage[p]} · ` : '';
      return `<tr><td>${esc(pl.name)}</td><td>${forage}${ph === 'upkeep' ? 'due' : 'paid'} ${p === RIVAL && ph === 'upkeep' && !(s.mode === 'draft' || ui.debug) ? '?' : cost}${starved}</td><td>${pl.supplies} left</td></tr>`;
    }).join('');
    return `<div class="panel" style="grid-column:1/-1"><h3>Upkeep after encounter ${s.round}</h3>
      <table class="history">${rows}</table>
      <p class="hint">Every surviving monster must be fed. ${s.round >= CONFIG.rounds ? 'This was the final upkeep.' : `Next upkeep after encounter ${CONFIG.upkeepAfterRounds.find((r) => r > s.round) || '—'}.`}</p></div>`;
  }

  function cardById(cid) { return game.player(HUMAN).hand.find((c) => c.cid === cid); }

  function renderMine(pc) {
    const s = game.s, e = s.enc, pl = game.player(HUMAN), ph = s.phase;
    const sel = ui.sel;
    const inEnc = inEncounterView();
    const side = e && inEnc ? e.sides[HUMAN] : { deployed: [], withdrawn: [], alloc: {} };
    const fx = e && e.effects;
    // Field: deployed (+ pending deploys/reinforcement)
    const pendingDeploy = ph === 'deploy' ? sel.deploy : [];
    const pendingReinf = ph === 'reinforce' && sel.reinforce ? [sel.reinforce] : [];
    const allocPhase = ph === 'stakes' || ph === 'reinforce';
    const maxAlloc = ph === 'stakes' ? CONFIG.stakesMaxCommit : CONFIG.reinforceMaxCommit;
    const allocUsed = sum(Object.values(sel.alloc));
    const canAdd = allocPhase && allocUsed < Math.min(maxAlloc, pl.supplies);
    const allyTarget = ph === 'tactics' && sel.card && TACTICS[cardById(sel.card).id].target === 'ally';
    const slot = (u, extra) => {
      const withdrawing = ph === 'reinforce' && sel.withdraw.includes(u);
      const pending = sel.alloc[u] || 0;
      const sab = fx && fx.sabotaged ? fx.sabotaged[u] || 0 : 0;
      const badges = [];
      if (extra.badge) badges.push(extra.badge);
      if (withdrawing) badges.push({ t: 'withdrawing', cls: 'wd' });
      if (fx && fx.suppressed && fx.suppressed[u]) badges.push({ t: 'confused', cls: 'supp' });
      if (fx && fx.harden && fx.harden[u]) badges.push({ t: 'hardened', cls: 'cap' });
      if (sel.target === u) badges.push({ t: '◎ target', cls: 'cap' });
      const eff = extra.noEff ? null : effFor(pc && pc.calc, HUMAN, u);
      const clickable = extra.click || (ph === 'reinforce' && side.deployed.includes(u)) || allyTarget;
      const cls = `${withdrawing ? 'withdrawn' : ''} ${extra.cls || ''} ${allyTarget ? 'target' : ''} ${sel.target === u ? 'targeted' : ''}`;
      let ctl = '';
      if (allocPhase && !withdrawing) {
        ctl = `<div class="alloc-ctl"><button class="btn small" data-act="alloc-" data-uid="${u}" ${pending ? '' : 'disabled'}>−</button><span title="Supplies to add">${pending ? '+' + pending : '·'}</span><button class="btn small" data-act="alloc+" data-uid="${u}" ${canAdd ? '' : 'disabled'}>+</button></div>`;
      }
      if (ph === 'reinforce' && side.deployed.includes(u)) ctl += `<div class="alloc-ctl"><button class="btn small" data-act="mon" data-uid="${u}">${withdrawing ? 'Keep' : 'Withdraw'}</button></div>`;
      return `<div class="slot">${monsterCard(u, { eff: eff, tokens: tokensHTML(side.alloc[u] || 0, pending, sab), badges, cls, click: clickable })}${ctl}</div>`;
    };
    let field = side.deployed.map((u) => slot(u, {}));
    field = field.concat(pendingDeploy.map((u) => slot(u, { badge: { t: 'deploying', cls: 'cap' }, cls: 'selected', click: true, noEff: true })));
    field = field.concat(pendingReinf.map((u) => slot(u, { badge: { t: 'reinforcing', cls: 'cap' }, cls: 'selected', click: true, noEff: true })));
    field = field.concat(side.withdrawn.map((u) => `<div class="slot">${monsterCard(u, { cls: 'withdrawn', badges: [{ t: 'withdrawn', cls: 'wd' }], tokens: tokensHTML(side.alloc[u] || 0) })}</div>`));
    // Roster in camp
    const inField = new Set([...side.deployed, ...side.withdrawn, ...pendingDeploy, ...pendingReinf]);
    const upkeepPick = ph === 'upkeep' && game.needsInput(HUMAN);
    const rest = pl.roster.filter((u) => !inField.has(u));
    const roster = rest.map((u) => {
      let click = false, cls = '', badges = [];
      if (ph === 'deploy' && game.needsInput(HUMAN)) { click = true; if (sel.deploy.length >= CONFIG.maxInitialDeploy) cls = 'dim'; }
      if (ph === 'reinforce' && game.needsInput(HUMAN)) {
        const activeCount = side.deployed.length - sel.withdraw.length;
        click = activeCount < CONFIG.maxDeployed || !!sel.reinforce;
        if (!click) cls = 'dim';
      }
      if (upkeepPick) {
        click = true;
        const fed = (sel.feed || []).includes(u);
        cls = fed ? 'selected' : 'dim';
        badges.push(fed ? { t: 'fed', cls: 'eye' } : { t: 'starves', cls: 'wd' });
      }
      return monsterCard(u, { click, cls, badges });
    }).join('');
    const hand = pl.hand.map((c) => {
      const t = TACTICS[c.id];
      const clickable = ph === 'tactics' && game.needsInput(HUMAN);
      return `<div class="tcard ${clickable ? 'clickable' : ''} ${sel.card === c.cid ? 'selected' : ''}" ${clickable ? `data-act="card" data-cid="${c.cid}"` : ''}><span class="tn">${t.name}</span><span>${t.text}</span></div>`;
    }).join('');
    const played = e && side.tactic && inEnc ? `<div class="tcard spent"><span class="tn">${TACTICS[side.tactic].name}</span><span>played</span></div>` : '';
    const forage = pl.roster.filter((u) => MONSTERS[game.mon(u).defId].abilities.includes('Forage')).length;
    const grave = pl.grave.length ? `<div class="scout"><b>Fallen:</b> ${pl.grave.map((u) => MONSTERS[game.mon(u).defId].name).join(', ')}</div>` : '';
    return `<section class="zone parchment">
      <div class="zone-body">
        <div class="zb-field"><div class="row-label">Your deployed monsters</div>
          <div class="row field ${field.length ? '' : 'empty'}" data-empty="${ph === 'deploy' ? 'Click monsters in your camp to deploy them' : 'No monsters deployed'}">${field.join('')}</div></div>
        <div class="zb-camp"><div class="row-label">Your camp</div>
          <div class="row ${upkeepPick ? '' : 'mini'}">${roster || '<span class="hint">— all deployed —</span>'}</div>
          ${grave}</div>
      </div>
      <div class="zone-head" style="margin-top:.4rem"><span class="who">You</span>
        <span class="stat vp">VP <b>${displayStat(HUMAN, 'vp')}</b></span>
        <span class="stat sup">Supplies <b>${displayStat(HUMAN, 'supplies')}</b>${allocUsed && allocPhase ? ` (−${allocUsed})` : ''}</span>
        <span class="stat">Monsters <b>${pl.roster.length}</b></span>
        <span class="stat" title="Upkeep due at each upkeep phase; Forage monsters produce supplies first">Upkeep <b>${game.upkeepCost(HUMAN)}</b>${forage ? ` · forage +${forage}` : ''}</span>
        <span class="hint">Next upkeep after encounter ${CONFIG.upkeepAfterRounds.find((r) => r >= s.round) || '—'}</span>
      </div>
      <div class="row-label">Tactical hand</div>
      <div class="hand">${hand || (played ? '' : '<span class="hint">No cards in hand.</span>')}${played}</div>
    </section>`;
  }

  // ------------------------------------------------------------- actions
  function renderActions() {
    const s = game.s, e = s.enc, ph = s.phase, sel = ui.sel, pl = game.player(HUMAN);
    let prompt = '', btns = '';
    if (ui.anim) {
      return `<div class="actions"><span class="prompt"><b>The dice are rolling…</b></span></div>`;
    }
    switch (ph) {
      case 'deploy':
        prompt = `<b>Deployment.</b> Select up to ${CONFIG.maxInitialDeploy} monsters from your camp, or pass.<span class="sub">Terrain is ${e.cards.terrain}. Favored monsters gain +2, unfavored −2. Your rival will only see how many you send${pl.roster.some((u) => game.mon(u).revealed) ? ' (known monsters go face up)' : ''}.</span>`;
        btns = `<button class="btn primary" data-act="deploy" ${sel.deploy.length ? '' : 'disabled'}>Deploy ${sel.deploy.length || ''}</button><button class="btn" data-act="pass">Pass</button>`;
        break;
      case 'stakes': {
        const used = sum(Object.values(sel.alloc));
        prompt = `<b>Stakes.</b> Assign 0–${CONFIG.stakesMaxCommit} supplies to deployed monsters (+1 strength each). Rival deployed <b>${e.sides[RIVAL].deployed.length}</b>.<span class="sub">Committed supplies go into the pot and cannot be reclaimed. You have ${pl.supplies}; upkeep due ${game.upkeepCost(HUMAN)}.</span>`;
        btns = `<button class="btn primary" data-act="commit">Commit ${used}</button>`;
        break;
      }
      case 'reinforce': {
        const used = sum(Object.values(sel.alloc));
        prompt = `<b>Conditions: ${e.cards.condition}.</b> Withdraw monsters, add one reinforcement from camp, and/or commit up to ${CONFIG.reinforceMaxCommit} more supplies.<span class="sub">Rival committed ${e.sides[RIVAL].committed} so far. Withdrawing everyone concedes the pot. Max ${CONFIG.maxDeployed} deployed.</span>`;
        btns = `<button class="btn primary" data-act="confirm-reinforce">Confirm${used ? ` (+${used})` : ''}</button>
          <button class="btn" data-act="withdraw-all">Withdraw all</button>`;
        break;
      }
      case 'tactics': {
        const card = sel.card ? cardById(sel.card) : null;
        const t = card ? TACTICS[card.id] : null;
        const needs = t && t.target && !sel.target;
        const confusers = e.sides[HUMAN].deployed.filter((u) => MONSTERS[game.mon(u).defId].abilities.includes('Confuse'));
        const foes = e.sides[RIVAL].deployed;
        const confSel = confusers.map((src) => {
          const cur = sel.confuse[src] || foes[0];
          sel.confuse[src] = cur;
          return `<label>${MONSTERS[game.mon(src).defId].name} confuses <select data-act="confuse" data-src="${src}">${foes.map((f) => `<option value="${f}" ${f === cur ? 'selected' : ''}>${MONSTERS[game.mon(f).defId].name}</option>`).join('')}</select></label>`;
        }).join(' ');
        prompt = `<b>Tactical showdown.</b> ${card ? `Playing <b>${t.name}</b>${t.target ? (sel.target ? ` → ${MONSTERS[game.mon(sel.target).defId].name}` : ` — click ${t.target === 'ally' ? 'one of your' : 'an opposing'} monster`) : ''}.` : 'Choose a tactical card from your hand, or play none.'}
          <span class="sub">Both choices are revealed simultaneously. Decoy resolves first, then Confuse, Force Field, other tactics.</span>${confSel ? `<span class="sub">${confSel}</span>` : ''}`;
        btns = `<button class="btn primary" data-act="reveal-tactics" ${needs ? 'disabled' : ''}>Reveal ${card ? t.name : 'no tactic'}</button>${card ? '<button class="btn" data-act="card-clear">Clear</button>' : ''}`;
        break;
      }
      case 'decision': {
        const p = game.winProbability(HUMAN);
        prompt = `<b>Fight or retreat?</b> Your chance of victory: <b>${fmtPct(p)}</b>. Pot ${e.pot} + reward ${e.cards.reward}. Encounter: ${e.cards.encounter}.<span class="sub">${ENCOUNTERS[e.cards.encounter].text} Retreating never costs monsters — if your rival fights, they win the pot and reward.</span>`;
        btns = `<button class="btn primary big" data-act="fight">FIGHT</button><button class="btn big" data-act="retreat">RETREAT</button>`;
        break;
      }
      case 'consequence':
        prompt = `<b>${e.consequence.type}!</b> Choose one of the rival's deployed monsters to ${e.consequence.type === 'Capture' ? 'capture' : 'eliminate'}.${e.consequence.type === 'Deathmatch' ? '<span class="sub">An Ember Phoenix regenerates if its owner can spend 2 supplies.</span>' : '<span class="sub">Captured monsters join your camp face up — and must be fed.</span>'}`;
        btns = `<button class="btn primary" data-act="conseq" ${sel.conseq ? '' : 'disabled'}>Confirm</button>`;
        break;
      case 'encounterEnd': {
        const up = CONFIG.upkeepAfterRounds.includes(s.round);
        prompt = `<b>${esc(e.outcome)}</b>${e.consequence && e.consequence.result ? `<span class="sub">${esc(e.consequence.result)}</span>` : ''}`;
        btns = `<button class="btn primary" data-act="next">${up ? 'Proceed to upkeep' : s.round >= CONFIG.rounds ? 'Final tally' : 'Next encounter'}</button>`;
        break;
      }
      case 'upkeep': {
        const feed = sel.feed || [];
        const cost = sum(feed.map((u) => MONSTERS[game.mon(u).defId].upkeep));
        prompt = `<b>Famine!</b> Feeding everyone costs ${game.upkeepCost(HUMAN)} but you have ${pl.supplies}. Choose who eats (${cost}/${pl.supplies}).<span class="sub">Unfed monsters starve and are gone for the rest of the match.</span>`;
        btns = `<button class="btn primary" data-act="feed" ${cost <= pl.supplies ? '' : 'disabled'}>Feed selected</button>`;
        break;
      }
      case 'upkeepDone':
        prompt = '<b>Upkeep paid.</b> The bestiaries rest and resupply.';
        btns = `<button class="btn primary" data-act="next">${s.round >= CONFIG.rounds ? 'Final tally' : 'Next encounter'}</button>`;
        break;
      case 'gameOver':
        prompt = `<b>Game over.</b> ${esc(s.endReason)}`;
        btns = '<button class="btn primary" data-act="show-over">Results</button><button class="btn" data-act="restart-now">New game</button>';
        break;
    }
    return `<div class="actions"><span class="prompt">${prompt}</span><span class="btns">${btns}</span></div>`;
  }

  function renderLog() {
    const s = game.s;
    const items = s.log.filter((l) => !l.debug || ui.debug).map((l) => `<li class="${l.debug ? 'debug' : l.kind}">${esc(l.text)}</li>`).join('');
    const hist = s.history.map((h) => `<tr><td>${h.round}</td><td>${h.terrain}</td><td>${h.encounter}</td><td class="${h.winner === HUMAN ? 'hist-w' : h.winner === RIVAL ? 'hist-l' : ''}">${h.winner === HUMAN ? 'You' : h.winner === RIVAL ? 'Rival' : '—'}</td><td>${h.bothFought ? '⚔' : ''}</td></tr>`).join('');
    return `<section class="parchment zone"><h3>Encounters</h3>
      <table class="history"><tr><th>#</th><th>Terrain</th><th>Type</th><th>Winner</th><th></th></tr>${hist || '<tr><td colspan="5" class="hint">None yet</td></tr>'}</table>
      <div class="hint" style="margin-top:.3rem">VP: You ${displayStat(HUMAN, 'vp')} — Rival ${displayStat(RIVAL, 'vp')}</div></section>
      <section class="parchment log"><h3>Chronicle</h3><ol>${items}</ol></section>`;
  }

  // ------------------------------------------------------------ modals
  function renderModal() {
    let html = '';
    if (ui.rules) {
      html = `<div class="modal-bg" data-act="close-modal"><div class="modal parchment" data-stop="1"><button class="btn small close" data-act="close-modal">Close ✕</button>${OAK.rulesHTML()}</div></div>`;
    } else if (game && game.s.phase === 'gameOver' && ui.showOver && !ui.anim) {
      const s = game.s;
      const w = s.winner;
      const title = w === 'draw' ? 'A draw' : w === HUMAN ? 'Victory!' : 'Defeat';
      const row = (p) => { const pl = game.player(p); return `<tr><td>${esc(pl.name)}</td><td>${pl.vp}</td><td>${pl.roster.length}</td><td>${pl.supplies}</td></tr>`; };
      html = `<div class="modal-bg"><div class="modal parchment" style="max-width:560px">
        <div class="gameover-title">${title}</div><p style="text-align:center">${esc(s.endReason)}</p>
        <table class="rt" style="margin:0 auto"><tr><th></th><th>VP</th><th>Monsters</th><th>Supplies</th></tr>${row(HUMAN)}${row(RIVAL)}</table>
        <p class="hint" style="text-align:center">Rival temperament: ${game.player(RIVAL).personality}. Seed ${s.seed}.</p>
        <div class="start-row"><button class="btn primary" data-act="restart-now">New game</button><button class="btn" data-act="hide-over">View board</button></div></div></div>`;
    }
    modalRoot.innerHTML = html;
  }

  // ------------------------------------------------------------ flow
  function newGame(mode, quick) {
    const seedVal = ($('#seed') && $('#seed').value.trim()) || '';
    ui.seed = seedVal;
    const seed = seedVal ? (/^\d+$/.test(seedVal) ? +seedVal : [...seedVal].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)) : undefined;
    game = new OAK.Game({ mode, personality: ui.personality, seed });
    ui.showOver = true;
    ui.lastLogLen = 0;
    if (quick) {
      const roster = OAK.AI.buildRoster(['aggressive', 'conservative', 'deceptive'][Math.floor(Math.random() * 3)], CONFIG, Math.random);
      game.startConstructed(roster);
      ui.screen = 'game';
    } else if (mode === 'draft') {
      game.startDraft();
      ui.screen = 'game';
    } else {
      ui.screen = 'builder';
      ui.builder = [];
    }
    render();
  }

  function submit(payload) {
    const before = game.s.phase;
    ui.snap = { vp: game.s.players.map((p) => p.vp), supplies: game.s.players.map((p) => p.supplies) };
    try {
      game.submit(HUMAN, payload);
    } catch (err) {
      toast(err.message);
      return;
    }
    if (before === 'decision' && game.s.enc.roll) animateDice();
    else render();
  }

  async function animateDice() {
    const roll = game.s.enc.roll;
    ui.anim = { faces: [1, 1], rolling: true, text: '…' };
    render();
    const set = () => {
      const a = ui.anim;
      const d0 = $('#die0'), d1 = $('#die1'), t = $('#dice-total');
      if (d0) d0.innerHTML = dieSVG(a.faces[0], a.rolling);
      if (d1) d1.innerHTML = dieSVG(a.faces[1], a.rolling);
      if (t) t.textContent = a.text;
    };
    const ms = CONFIG.diceAnimationMs;
    for (let i = 0; i < roll.rolls.length; i++) {
      const r = roll.rolls[i];
      ui.anim.rolling = true; ui.anim.text = '…';
      const t0 = performance.now();
      while (performance.now() - t0 < (i === 0 ? ms : ms * 0.6)) {
        ui.anim.faces = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
        set();
        await sleep(70);
      }
      ui.anim.rolling = false;
      ui.anim.faces = r;
      const tot = sum(r);
      ui.anim.text = tot === roll.target ? `${tot} — tie! Reroll` : `${tot}`;
      set();
      await sleep(tot === roll.target ? 900 : 500);
    }
    ui.anim = null;
    render();
  }

  // ------------------------------------------------------------ events
  function onMonsterClick(uid) {
    const s = game.s, ph = s.phase, sel = ui.sel, e = s.enc;
    const m = game.mon(uid);
    if (ph === 'deploy' && m.owner === HUMAN) {
      if (sel.deploy.includes(uid)) sel.deploy = sel.deploy.filter((u) => u !== uid);
      else if (sel.deploy.length < CONFIG.maxInitialDeploy) sel.deploy.push(uid);
      else toast(`At most ${CONFIG.maxInitialDeploy} monsters in the initial deployment.`);
    } else if (ph === 'reinforce' && m.owner === HUMAN) {
      if (e.sides[HUMAN].deployed.includes(uid)) {
        if (sel.withdraw.includes(uid)) sel.withdraw = sel.withdraw.filter((u) => u !== uid);
        else { sel.withdraw.push(uid); delete sel.alloc[uid]; }
      } else if (sel.reinforce === uid) { sel.reinforce = null; delete sel.alloc[uid]; }
      else {
        const active = e.sides[HUMAN].deployed.length - sel.withdraw.length;
        if (active >= CONFIG.maxDeployed) return toast(`No more than ${CONFIG.maxDeployed} deployed monsters.`);
        if (sel.reinforce) delete sel.alloc[sel.reinforce];
        sel.reinforce = uid;
      }
    } else if (ph === 'tactics' && sel.card) {
      const t = TACTICS[cardById(sel.card).id];
      const side = t.target === 'ally' ? HUMAN : RIVAL;
      if (e.sides[side].deployed.includes(uid)) sel.target = uid;
    } else if (ph === 'consequence') {
      if (e.consequence.options.includes(uid)) sel.conseq = uid;
    } else if (ph === 'upkeep' && m.owner === HUMAN) {
      sel.feed = sel.feed || [];
      if (sel.feed.includes(uid)) sel.feed = sel.feed.filter((u) => u !== uid);
      else sel.feed.push(uid);
    }
    render();
  }

  function initUpkeepSel() {
    if (game && game.s.phase === 'upkeep' && game.needsInput(HUMAN)) {
      syncSel();
      if (!ui.sel.feed) {
        // Default: feed greedily by overall rating within budget.
        const pl = game.player(HUMAN);
        let left = pl.supplies;
        ui.sel.feed = pl.roster.slice().sort((a, b) => MONSTERS[game.mon(b).defId].overall - MONSTERS[game.mon(a).defId].overall)
          .filter((u) => { const c = MONSTERS[game.mon(u).defId].upkeep; if (c <= left) { left -= c; return true; } return false; });
      }
    }
  }

  document.addEventListener('change', (ev) => {
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'mode') ui.mode = t.value;
    else if (act === 'pers') ui.personality = t.value;
    else if (act === 'debug-check') ui.debug = t.checked;
    else if (act === 'confuse') { ui.sel.confuse[t.dataset.src] = t.value; render(); }
  });

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    if (t.matches('input, select')) return;
    if (t.dataset.act === 'close-modal' && ev.target.closest('[data-stop]') && !ev.target.closest('.close')) return;
    const act = t.dataset.act;
    const sel = ui.sel;
    switch (act) {
      case 'begin': return newGame(ui.mode, false);
      case 'quick': return newGame('constructed', true);
      case 'rules': ui.rules = true; return renderModal();
      case 'close-modal': ui.rules = false; return renderModal();
      case 'debug': ui.debug = !ui.debug; return render();
      case 'restart':
        // Two clicks instead of confirm(), which sandboxed frames refuse.
        if (!game || game.s.phase === 'gameOver' || (ui.restartArmed && Date.now() - ui.restartArmed < 4000)) { ui.restartArmed = 0; ui.screen = 'title'; game = null; render(); }
        else { ui.restartArmed = Date.now(); toast('Click Restart again to abandon this match.'); }
        return;
      case 'restart-now': ui.screen = 'title'; game = null; return render();
      case 'show-over': ui.showOver = true; return renderModal();
      case 'hide-over': ui.showOver = false; return renderModal();
      case 'build-toggle': {
        const d = t.dataset.def;
        if (ui.builder.includes(d)) ui.builder = ui.builder.filter((x) => x !== d);
        else if (ui.builder.length >= CONFIG.rosterSize) toast(`Your roster is full (${CONFIG.rosterSize}).`);
        else if (sum(ui.builder.map((x) => MONSTERS[x].overall)) + MONSTERS[d].overall > CONFIG.overallRatingCap) toast(`That would exceed the rating cap of ${CONFIG.overallRatingCap}.`);
        else ui.builder.push(d);
        return render();
      }
      case 'build-random': ui.builder = OAK.AI.buildRoster(['aggressive', 'conservative', 'deceptive'][Math.floor(Math.random() * 3)], CONFIG, Math.random); return render();
      case 'build-clear': ui.builder = []; return render();
      case 'build-start': {
        const err = game.validateRoster(ui.builder);
        if (err) return toast(err);
        game.startConstructed(ui.builder.slice());
        ui.screen = 'game';
        return render();
      }
      case 'draft-pick':
        try { game.submit(HUMAN, { uid: t.dataset.uid }); } catch (err) { toast(err.message); }
        return render();
      case 'mon': return onMonsterClick(t.dataset.uid);
      case 'alloc+': {
        const u = t.dataset.uid;
        sel.alloc[u] = (sel.alloc[u] || 0) + 1;
        return render();
      }
      case 'alloc-': {
        const u = t.dataset.uid;
        sel.alloc[u] = Math.max(0, (sel.alloc[u] || 0) - 1);
        if (!sel.alloc[u]) delete sel.alloc[u];
        return render();
      }
      case 'deploy': return submit({ deploy: sel.deploy.slice() });
      case 'pass': return submit({ deploy: [] });
      case 'commit': return submit({ alloc: { ...sel.alloc } });
      case 'withdraw-all':
        sel.withdraw = game.s.enc.sides[HUMAN].deployed.slice();
        sel.reinforce = null; sel.alloc = {};
        return render();
      case 'confirm-reinforce': {
        const act = game.s.enc.sides[HUMAN].deployed.filter((u) => !sel.withdraw.includes(u)).concat(sel.reinforce ? [sel.reinforce] : []);
        const alloc = Object.fromEntries(Object.entries(sel.alloc).filter(([u]) => act.includes(u)));
        return submit({ withdraw: sel.withdraw.slice(), reinforce: sel.reinforce, alloc });
      }
      case 'card': {
        if (sel.card === t.dataset.cid) { sel.card = null; sel.target = null; }
        else {
          sel.card = t.dataset.cid; sel.target = null;
          const tt = TACTICS[cardById(sel.card).id];
          const side = tt.target === 'ally' ? HUMAN : tt.target === 'enemy' ? RIVAL : null;
          if (side != null && game.s.enc.sides[side].deployed.length === 1) sel.target = game.s.enc.sides[side].deployed[0];
        }
        return render();
      }
      case 'card-clear': sel.card = null; sel.target = null; return render();
      case 'reveal-tactics': return submit({ card: sel.card, target: sel.target, confuse: { ...sel.confuse } });
      case 'fight': return submit({ choice: 'fight' });
      case 'retreat': return submit({ choice: 'retreat' });
      case 'conseq': return submit({ target: sel.conseq });
      case 'feed': return submit({ feed: (sel.feed || []).slice() });
      case 'next':
        game.advance();
        initUpkeepSel();
        return render();
    }
  });

  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && ui.rules) { ui.rules = false; renderModal(); } });

  // Expose for playtesting from the console.
  window.oakdale = { get game() { return game; }, ui, render };
  render();
})();
