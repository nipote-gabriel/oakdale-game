/*
 * Cypher of Kingdoms — rules engine (no DOM).
 *
 * Round: ante → gem revealed → opt in or sit out → each player activates a
 * creature face down → 2 battlefield cards → auction 1 → 1 more card →
 * auction 2 → showdown with dice. Randomness comes from a seeded PRNG.
 * AI players decide from viewFor(p), which hides other players' creatures.
 */
(function (root) {
  if (typeof module !== 'undefined' && !(root.OAK && root.OAK.RANKS)) {
    require('./config.js');
    require('./data.js');
  }
  const OAK = root.OAK;
  const { LANDS, GEMS, RANKS, KINGDOMS } = OAK;
  const LAND_NAMES = Object.keys(LANDS);
  const GEM_NAMES = Object.keys(GEMS);

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  // ------------------------------------------------------------ combat maths
  // Target number for a creature given the battlefield cards shown.
  // Lands move the hit range (target); the kill number is always the
  // creature's own number (the Jester's is the number it fights as).
  function target(power, land, board, cfg) {
    const jester = power === cfg.jester;
    const parts = [{ label: jester ? 'Jester fights as' : 'Power', value: jester ? cfg.jesterPlaysAs : power }];
    const match = board.filter((c) => c.kind === 'land' && c.land === land).length;
    if (match) parts.push({ label: `${match} ${land} land${match > 1 ? 's' : ''}`, value: match * cfg.landBonus });
    const opp = LANDS[land].opposite;
    if (board.some((c) => c.kind === 'land' && c.land === opp)) parts.push({ label: `${opp} present (opposite)`, value: cfg.oppositePenalty });
    const rolls = 1 + board.filter((c) => c.kind === 'number' && c.n === power).length;
    return { target: sum(parts.map((p) => p.value)), kill: parts[0].value, parts, rolls };
  }

  // Distribution of the dice total.
  function diceDist(cfg) {
    let dist = [1];
    for (let d = 0; d < cfg.dice; d++) {
      const next = new Array(dist.length + cfg.sides).fill(0);
      dist.forEach((p, s) => { for (let f = 1; f <= cfg.sides; f++) next[s + f] += p / cfg.sides; });
      dist = next;
    }
    return dist;
  }

  // Chances for one creature: kill (any roll exactly on its kill number)
  // and hit (no kill, at least one roll under target), over `rolls` attempts.
  // With `flipped` (a Jester in the showdown) a hit is a roll OVER target.
  function chances(t, rolls, cfg, flipped, kill = t) {
    const dist = diceDist(cfg);
    const pKill1 = kill >= 0 ? dist[kill] || 0 : 0;
    let pUnder1 = 0;
    dist.forEach((p, s) => { if (s !== kill && (flipped ? s > t : s < t)) pUnder1 += p; });
    const pNoKill = Math.pow(1 - pKill1, rolls);
    const pMissAll = Math.pow(1 - pKill1 - pUnder1, rolls);
    return { kill: 1 - pNoKill, hit: pNoKill - pMissAll, miss: pMissAll };
  }

  function rollDice(rng, cfg) {
    const d = [];
    for (let i = 0; i < cfg.dice; i++) d.push(1 + Math.floor(rng() * cfg.sides));
    return d;
  }

  /*
   * Resolve a showdown. entries: [{p, power, land}]. Returns each player's
   * rolls and best outcome, then who wins what:
   *  - one exact roll (kill): that creature slays all others, takes pot + gem
   *  - two or more kills: everyone dies, spoils go to the bank
   *  - otherwise the hit closest to its own number takes the pot and the gem
   *  - nobody hits: spoils go to the bank
   */
  const hasJester = (entries, cfg) => cfg.jester != null && entries.some((e) => e.power === cfg.jester);
  function resolveShowdown(entries, board, cfg, rng) {
    const flipped = hasJester(entries, cfg);
    const res = entries.map((e) => {
      const t = target(e.power, e.land, board, cfg);
      const rolls = [];
      for (let i = 0; i < t.rolls; i++) {
        const dice = rollDice(rng, cfg);
        const total = sum(dice);
        rolls.push({ dice, total, outcome: total === t.kill ? 'kill' : (flipped ? total > t.target : total < t.target) ? 'hit' : 'miss' });
      }
      const kill = rolls.find((r) => r.outcome === 'kill');
      const hits = rolls.filter((r) => r.outcome === 'hit');
      // The closest hit to the creature's number is its best strike.
      const gap = (r) => Math.abs(t.kill - r.total);
      const best = kill || (hits.length ? hits.reduce((a, b) => (gap(b) < gap(a) ? b : a)) : rolls[0]);
      return { ...e, t, rolls, best: best.outcome, bestTotal: best.total, gap: gap(best) };
    });
    const killers = res.filter((r) => r.best === 'kill').map((r) => r.p);
    const hitters = res.filter((r) => r.best === 'hit').map((r) => r.p);
    const out = { res, killers, hitters, dead: [], shares: [], gemTo: null, toBank: false, kind: '', flipped, lambs: [] };
    if (killers.length >= 2) {
      out.kind = 'mutual';
      out.dead = res.map((r) => r.p);
      out.toBank = true;
    } else if (killers.length === 1) {
      out.kind = 'kill';
      out.dead = res.filter((r) => r.p !== killers[0]).map((r) => r.p);
      out.shares = [killers[0]];
      out.gemTo = killers[0];
      // A slain Sacrificial Lamb takes its killer down with it.
      out.lambs = res.filter((r) => r.p !== killers[0] && r.power === cfg.lamb).map((r) => r.p);
      if (out.lambs.length) {
        out.kind = 'lamb';
        out.dead.push(killers[0]);
        out.shares = []; out.gemTo = null; out.toBank = true;
      }
    } else if (hitters.length) {
      out.kind = 'hit';
      // The strike closest to its own number wins.
      const top = Math.min(...res.filter((r) => r.best === 'hit').map((r) => r.gap));
      const atTop = res.filter((r) => r.best === 'hit' && r.gap === top);
      out.top = atTop.map((r) => r.p);
      out.shares = cfg.splitPot ? hitters : out.top;
      out.gemTo = atTop.length === 1 ? atTop[0].p : null;
    } else {
      out.kind = 'miss';
      out.toBank = true;
    }
    return out;
  }

  // Gem points per suit and overall progress (capped at the goal per suit).
  function gemPoints(gems, cfg) {
    const pts = Object.fromEntries(GEM_NAMES.map((g) => [g, 0]));
    for (const g of gems) pts[g.suit] += g.value;
    const progress = sum(GEM_NAMES.map((g) => Math.min(cfg.gemGoal, pts[g])));
    const done = GEM_NAMES.every((g) => pts[g] >= cfg.gemGoal);
    return { pts, progress, done };
  }

  // =================================================================== Game
  class Game {
    constructor(opts = {}) {
      this.cfg = Object.assign({}, OAK.CONFIG, opts.config || {});
      const cfg = this.cfg;
      const seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 2 ** 32) >>> 0;
      this.rng = mulberry32(seed);
      this.aiRng = mulberry32(seed ^ 0x9e3779b9);
      this.ai = opts.ai || OAK.AI;
      this.pending = {};
      this.autoAI = opts.autoAI !== false; // the UI turns this off to pace rival moves
      const n = Math.max(2, Math.min(4, opts.players || cfg.players));
      const ctl = opts.controllers || ['human', 'ai', 'ai', 'ai'];
      const pers = ['bold', 'wary', 'cunning'];
      const s = (this.s = {
        seed, n, round: 0, phase: 'setup', dealer: n - 1,
        players: [], creatures: {}, deck: { draw: [], discard: [] }, gemPile: [],
        bank: 0, r: null, log: [], history: [], winner: null, endReason: '',
      });
      for (let i = 0; i < n; i++) {
        const k = KINGDOMS[i];
        const pl = {
          id: i, name: k.name, controller: ctl[i] || 'ai',
          personality: (opts.personalities && opts.personalities[i]) || pers[(i + Math.floor(this.rng() * 3)) % 3],
          mana: cfg.startingMana, hand: [], dead: [], gems: [], out: false,
        };
        if (pl.controller === 'human') pl.personality = null;
        // A full set 0–12 with random lands.
        for (const rk of RANKS) {
          const id = `c${i}_${rk.power}`;
          s.creatures[id] = { id, owner: i, power: rk.power, land: LAND_NAMES[Math.floor(this.rng() * 4)], alive: true, ready: true, revealed: false };
          pl.hand.push(id);
        }
        s.players.push(pl);
      }
      for (const land of LAND_NAMES) for (let c = 0; c < cfg.terrainCopies; c++) s.deck.draw.push({ kind: 'land', land });
      for (const rk of RANKS) for (let c = 0; c < cfg.numberCopies; c++) s.deck.draw.push({ kind: 'number', n: rk.power });
      shuffle(s.deck.draw, this.rng);
      for (const suit of GEM_NAMES) for (const value of cfg.gemValues) for (let c = 0; c < cfg.gemCopies; c++) s.gemPile.push({ suit, value });
      shuffle(s.gemPile, this.rng);
    }

    // ------------------------------------------------------------- helpers
    log(text, kind = 'info') { this.s.log.push({ round: this.s.round, text, kind }); }
    player(p) { return this.s.players[p]; }
    cr(id) { return this.s.creatures[id]; }
    crName(id) { const c = this.cr(id); return `${c.land} ${RANKS[c.power].name} (${c.power})`; }
    v(p, you, they) { return this.player(p).name === 'You' ? you : they; }
    seats(from) { const out = []; for (let i = 1; i <= this.s.n; i++) out.push((from + i) % this.s.n); return out; }
    live() { return this.s.players.filter((p) => !p.out).map((p) => p.id); }
    points(p) { return gemPoints(this.player(p).gems, this.cfg); }
    ready(p) { return this.player(p).hand.filter((id) => this.cr(id).ready); }
    wakeCost(id) { const c = this.cr(id); return c.power === this.cfg.jester && this.cfg.jesterWakeCost != null ? this.cfg.jesterWakeCost : c.power * this.cfg.wakeCostPerPower; }
    canWake(p) { const ph = this.s.phase; return !this.player(p).out && (ph === 'ante' || ph === 'optin' || ph === 'roundEnd'); }

    // Pay mana (to the bank) to reactivate a used creature.
    reactivate(p, id) {
      const pl = this.player(p), c = this.cr(id);
      if (!this.canWake(p)) throw new Error('Creatures can only be reactivated between battles.');
      if (!c || c.owner !== p || !c.alive || c.ready) throw new Error('That creature does not need reactivating.');
      const cost = this.wakeCost(id);
      if (pl.mana < cost) throw new Error(`Reactivating costs ${cost} mana.`);
      pl.mana -= cost;
      this.s.bank += cost;
      c.ready = true;
      this.log(`${pl.name} pay${this.v(p, '', 's')} ${cost} mana to reactivate ${this.crName(id)}.`);
    }

    draw() {
      const d = this.s.deck;
      if (!d.draw.length) { d.draw = shuffle(d.discard, this.rng); d.discard = []; this.log('The battlefield deck is reshuffled.', 'system'); }
      return d.draw.pop();
    }
    returnGem(g) {
      const pile = this.s.gemPile;
      pile.splice(Math.floor(this.rng() * (pile.length + 1)), 0, g);
    }

    start() {
      this.log(`Darkness falls. ${this.s.n} kingdoms race to unlock the cypher.`, 'header');
      this.startRound();
      if (this.autoAI) this.fillAI();
    }

    // --------------------------------------------------------------- round
    startRound() {
      const s = this.s, cfg = this.cfg;
      s.round += 1;
      // Kingdoms that cannot pay the ante, or have no creatures, are out.
      for (const pl of s.players) {
        if (!pl.out && (pl.mana < cfg.ante || pl.hand.length === 0)) {
          pl.out = true;
          this.log(`${pl.name} ${pl.hand.length ? 'can no longer pay the ante' : 'has no creatures left'} and falls to the darkness.`, 'loss');
        }
      }
      s.phase = 'starting';
      if (this.checkEnd()) return;
      do { s.dealer = (s.dealer + 1) % s.n; } while (s.players[s.dealer].out);
      if (!s.gemPile.length) return this.finish('The gem pile is empty.');
      const r = (s.r = {
        no: s.round, gem: s.gemPile.pop(), gemShown: false, pot: 0,
        playing: [], sitting: [], creature: {}, board: [], auction: 0,
        wager: 0, put: {}, needs: [], toAct: null, raises: 0, last: {}, result: null, outcome: '',
      });
      this.log(`— Round ${s.round} — the next gem is ${r.gem.suit}.`, 'header');
      for (const p of this.live()) {
        this.player(p).mana -= cfg.ante;
        r.pot += cfg.ante;
        r.last[p] = `ante ${cfg.ante}`;
      }
      this.log(`Everyone antes ${cfg.ante} mana.`);
      s.phase = 'ante';
      for (const p of this.live()) {
        if (this.player(p).controller !== 'ai' || !this.ai.reactivate) continue;
        for (const id of this.ai.reactivate(this.viewFor(p), this.player(p).personality, this.aiRng)) this.reactivate(p, id);
      }
      if (cfg.bankFeedsNextPot && s.bank) {
        r.pot += s.bank;
        this.log(`The bank pours ${s.bank} mana into the pot.`, 'system');
        s.bank = 0;
      }
      s.phase = 'ante';
    }

    // Human presses "flip the gem" (AI-only games flip at once).
    flipGem() {
      const s = this.s, r = s.r;
      if (s.phase !== 'ante') return;
      r.gemShown = true;
      this.log(`The gem is revealed: ${r.gem.suit} ${r.gem.value}.`, 'reveal');
      s.phase = 'optin';
      if (this.autoAI) this.fillAI();
    }

    actors() {
      const s = this.s, r = s.r;
      if (!r) return [];
      if (s.phase === 'optin') return this.live().filter((p) => !(p in this.pending));
      if (s.phase === 'activate') return r.playing.filter((p) => !(p in this.pending));
      if (s.phase === 'auction') return [r.toAct];
      return [];
    }

    options(p) {
      const r = this.s.r, cfg = this.cfg, pl = this.player(p);
      const unit = cfg.betUnit[r.auction - 1];
      const owe = r.wager - (r.put[p] || 0);
      const o = { owe, unit, canCheck: owe === 0, canCall: owe > 0 && pl.mana >= owe, canFold: true, canRaise: false, raiseCost: 0, raiseTo: 0 };
      // Table cap: nobody may raise beyond what every other player can still match.
      const next = r.wager + unit;
      const others = r.playing.filter((q) => q !== p);
      if (r.raises < cfg.maxRaisesPerAuction && pl.mana >= next - (r.put[p] || 0) && others.every((q) => this.player(q).mana >= next - (r.put[q] || 0))) {
        o.canRaise = true;
        o.raiseCost = next - (r.put[p] || 0);
        o.raiseTo = next;
        o.isBet = r.wager === 0;
      }
      return o;
    }

    submit(p, x) {
      this._submit(p, x);
      if (this.autoAI) this.fillAI();
    }

    _submit(p, x) {
      const s = this.s, r = s.r;
      x = x || {};
      if (s.phase === 'optin') {
        if (!this.actors().includes(p)) throw new Error('Already decided.');
        if (x.join && this.player(p).mana < this.cfg.optIn) throw new Error('Not enough mana to join.');
        if (x.join && !this.ready(p).length) throw new Error('You have no active creature — reactivate one first.');
        this.pending[p] = { join: !!x.join };
      } else if (s.phase === 'activate') {
        if (!this.actors().includes(p)) throw new Error('Already chosen.');
        if (!this.player(p).hand.includes(x.creature)) throw new Error('Choose one of your living creatures.');
        if (!this.cr(x.creature).ready) throw new Error('That creature is resting — reactivate it first.');
        this.pending[p] = { creature: x.creature };
      } else if (s.phase === 'auction') {
        if (r.toAct !== p) throw new Error('Not your turn.');
        return this.act(p, x.action);
      } else throw new Error('Nothing to do now.');
      if (!this.actors().length) this.resolveSimultaneous();
    }

    // Run AI turns. With `step`, stop after one AI move so the interface
    // can show each rival's move. Returns true if an AI moved.
    fillAI(step) {
      let moved = false;
      for (let guard = 0; guard < 200; guard++) {
        const s = this.s;
        if (s.phase === 'ante' && s.players.every((pl) => pl.controller === 'ai' || pl.out)) { this.flipGem(); continue; }
        const ai = this.actors().filter((p) => this.player(p).controller === 'ai');
        if (!ai.length) return moved;
        const p = ai[0];
        const x = this.ai.decide(s.phase, this.viewFor(p), this.player(p).personality, this.aiRng);
        this._submit(p, x);
        moved = true;
        if (step) return true;
      }
      return moved;
    }
    aiToAct() { return this.actors().some((p) => this.player(p).controller === 'ai'); }

    resolveSimultaneous() {
      const s = this.s, r = s.r, cfg = this.cfg;
      const px = this.pending;
      this.pending = {};
      if (s.phase === 'optin') {
        for (const p of this.live()) {
          const pl = this.player(p);
          if (px[p].join) { pl.mana -= cfg.optIn; r.pot += cfg.optIn; r.playing.push(p); r.last[p] = `in (+${cfg.optIn})`; }
          else { r.sitting.push(p); r.last[p] = 'sits out'; }
        }
        r.playing.sort((a, b) => this.seats(s.dealer).indexOf(a) - this.seats(s.dealer).indexOf(b));
        this.log(`${r.playing.length ? r.playing.map((p) => this.player(p).name).join(', ') : 'Nobody'} ${r.playing.length === 1 ? 'opts' : 'opt'} in${r.sitting.length ? `; ${r.sitting.map((p) => this.player(p).name).join(', ')} sit${r.sitting.length === 1 && r.sitting[0] !== 0 ? 's' : ''} out` : ''}.`);
        if (!r.playing.length) return this.toBank('Nobody opts in.');
        if (r.playing.length === 1) return this.uncontested(r.playing[0]);
        s.phase = 'activate';
        return;
      }
      if (s.phase === 'activate') {
        for (const p of r.playing) r.creature[p] = px[p].creature;
        this.log('Each kingdom activates a creature, face down.');
        this.flip(cfg.boardCards[0]);
        return this.startAuction(1);
      }
    }

    flip(n) {
      const r = this.s.r;
      const cards = [];
      for (let i = 0; i < n; i++) { const c = this.draw(); r.board.push(c); cards.push(c); }
      this.log(`Battlefield: ${cards.map(cardText).join(', ')}.`, 'reveal');
    }

    startAuction(k) {
      const s = this.s, r = s.r;
      r.auction = k;
      r.wager = 0; r.put = {}; r.raises = 0;
      r.needs = this.seats(s.dealer).filter((p) => r.playing.includes(p));
      r.toAct = r.needs[0];
      for (const p of r.playing) r.last[p] = '';
      s.phase = 'auction';
    }

    act(p, action) {
      const s = this.s, r = s.r, pl = this.player(p);
      const o = this.options(p);
      const pay = (n) => { pl.mana -= n; r.pot += n; r.put[p] = (r.put[p] || 0) + n; };
      if (action === 'fold') {
        r.playing = r.playing.filter((q) => q !== p);
        r.needs = r.needs.filter((q) => q !== p);
        r.last[p] = 'retreats';
        this.log(`${pl.name} retreat${this.v(p, '', 's')}.`, 'loss');
        if (r.playing.length === 1) return this.uncontested(r.playing[0]);
      } else if (action === 'check') {
        if (!o.canCheck) throw new Error(`You must call ${o.owe}, raise or retreat.`);
        r.needs = r.needs.filter((q) => q !== p);
        r.last[p] = 'check';
        this.log(`${pl.name} check${this.v(p, '', 's')}.`);
      } else if (action === 'call') {
        if (!o.canCall) throw new Error('Cannot call.');
        pay(o.owe);
        r.needs = r.needs.filter((q) => q !== p);
        r.last[p] = `call ${o.owe}`;
        this.log(`${pl.name} meet${this.v(p, '', 's')} the wager (${o.owe}).`);
      } else if (action === 'raise') {
        if (!o.canRaise) throw new Error('Cannot raise now.');
        pay(o.raiseCost);
        r.wager = o.raiseTo;
        r.raises += 1;
        r.needs = this.seats(p).filter((q) => q !== p && r.playing.includes(q));
        r.last[p] = `${o.isBet ? 'bid' : 'raise to'} ${r.wager}`;
        this.log(`${pl.name} ${o.isBet ? 'bid' : 'raise'}${this.v(p, '', 's')} ${o.isBet ? '' : 'to '}${r.wager} for the gem.`, 'bet');
      } else throw new Error('Unknown action.');
      if (!r.needs.length) return this.endAuction();
      r.toAct = this.seats(p).find((q) => r.needs.includes(q));
    }

    endAuction() {
      const r = this.s.r;
      if (r.auction === 1) {
        this.flip(this.cfg.boardCards[1]);
        return this.startAuction(2);
      }
      this.showdown();
    }

    // ----------------------------------------------------------- outcomes
    uncontested(p) {
      const s = this.s, r = s.r;
      const pl = this.player(p);
      pl.mana += r.pot;
      pl.gems.push(r.gem);
      r.result = { kind: 'uncontested', winner: p, pot: r.pot };
      const msg = `${pl.name} claim${this.v(p, '', 's')} the ${r.gem.suit} ${r.gem.value} and ${r.pot} mana unopposed${r.creature[p] ? ' — creature never revealed' : ''}.`;
      this.log(msg, 'win');
      this.endRound(msg);
    }

    toBank(msg) {
      const s = this.s, r = s.r;
      s.bank += r.pot;
      this.returnGem(r.gem);
      r.result = { kind: 'bank', pot: r.pot };
      const full = `${msg} ${r.pot} mana goes to the bank; the gem returns to the pile.`;
      this.log(full, 'system');
      this.endRound(full);
    }

    showdown() {
      const s = this.s, r = s.r, cfg = this.cfg;
      const entries = r.playing.map((p) => {
        const c = this.cr(r.creature[p]);
        c.revealed = true;
        return { p, power: c.power, land: c.land, id: c.id };
      });
      this.log(`Showdown! ${entries.map((e) => `${this.player(e.p).name}: ${this.crName(e.id)}`).join(' · ')}.`, 'reveal');
      const res = resolveShowdown(entries, r.board, cfg, this.rng);
      if (res.flipped) this.log('A Jester is in the showdown — the rolling flips: everyone must roll OVER their number.', 'reveal');
      for (const x of res.res) {
        this.log(`${this.player(x.p).name} need${this.v(x.p, '', 's')} ${res.flipped ? 'over' : 'under'} ${x.t.target} (exactly ${x.t.kill} kills): rolled ${x.rolls.map((y) => `${y.dice.join('+')}=${y.total}`).join(', ')} → ${x.best.toUpperCase()}.`);
      }
      // Deaths
      for (const p of res.dead) {
        const id = r.creature[p];
        const c = this.cr(id);
        c.alive = false;
        const pl = this.player(p);
        pl.hand = pl.hand.filter((h) => h !== id);
        pl.dead.push(id);
      }
      let msg;
      const names = (ps) => ps.map((p) => this.player(p).name).join(' and ');
      if (res.kind === 'lamb') {
        s.bank += r.pot;
        this.returnGem(r.gem);
        const k = res.killers[0];
        msg = `${this.player(k).name} roll${this.v(k, '', 's')} the exact number — but ${res.lambs.map((q) => (q === 0 ? 'your' : `${this.player(q).name}'s`)).join(' and ')} Sacrificial Lamb takes the killer down with it. Every creature in the showdown is slain; ${r.pot} mana goes to the bank and the gem returns to the pile.`;
      } else if (res.kind === 'mutual') {
        s.bank += r.pot;
        this.returnGem(r.gem);
        msg = `${names(res.killers)} strike true at once — every creature in the showdown is slain. ${r.pot} mana goes to the bank.`;
      } else if (res.kind === 'miss') {
        s.bank += r.pot;
        this.returnGem(r.gem);
        msg = `Every attack misses. ${r.pot} mana goes to the bank; the gem returns to the pile.`;
      } else {
        const share = Math.floor(r.pot / res.shares.length);
        const rem = r.pot - share * res.shares.length;
        for (const p of res.shares) this.player(p).mana += share;
        s.bank += rem;
        if (res.gemTo != null) this.player(res.gemTo).gems.push(r.gem);
        else this.returnGem(r.gem);
        if (res.kind === 'kill') {
          const k = res.killers[0];
          msg = `${this.player(k).name} roll${this.v(k, '', 's')} the exact number! ${res.dead.length ? `${names(res.dead)} lose${res.dead.length === 1 && res.dead[0] !== 0 ? 's' : ''} their creature${res.dead.length > 1 ? 's' : ''}. ` : ''}${this.player(k).name} take${this.v(k, '', 's')} ${r.pot} mana and the ${r.gem.suit} ${r.gem.value}.`;
        } else {
          const gemTxt = res.gemTo != null ? ` and the ${r.gem.suit} ${r.gem.value}` : '';
          const hitTxt = `${names(res.hitters)} hit${res.hitters.length === 1 && res.hitters[0] !== 0 ? 's' : ''}.`;
          if (res.shares.length === 1) msg = `${hitTxt} ${this.player(res.shares[0]).name} land${this.v(res.shares[0], '', 's')} the closest strike and take${this.v(res.shares[0], '', 's')} ${share} mana${gemTxt}.`;
          else msg = `${hitTxt} ${names(res.shares)} ${this.cfg.splitPot ? 'share the pot' : 'tie for the closest strike'}: ${share} mana each${rem ? ` (${rem} to the bank)` : ''}. ${res.gemTo != null ? `${this.player(res.gemTo).name} take${this.v(res.gemTo, '', 's')} the ${r.gem.suit} ${r.gem.value}.` : 'The gem returns to the pile.'}`;
        }
      }
      r.result = { kind: res.kind, showdown: res, pot: r.pot };
      this.log(msg, res.kind === 'miss' || res.kind === 'mutual' || res.kind === 'lamb' ? 'system' : 'win');
      this.endRound(msg);
    }

    endRound(msg) {
      const s = this.s, r = s.r;
      r.outcome = msg;
      // Every creature that was activated this round now rests.
      for (const id of Object.values(r.creature)) { const c = this.cr(id); if (c.alive) c.ready = false; }
      s.deck.discard.push(...r.board);
      s.history.push({ round: r.no, gem: `${r.gem.suit} ${r.gem.value}`, kind: r.result.kind, winner: r.result.winner ?? (r.result.showdown ? r.result.showdown.gemTo : null) });
      s.phase = 'roundEnd';
      this.checkEnd();
    }

    checkEnd() {
      const s = this.s;
      const champ = s.players.find((pl) => !pl.out && gemPoints(pl.gems, this.cfg).done);
      if (champ) {
        s.winner = champ.id;
        s.endReason = `${champ.name} ${this.v(champ.id, 'hold', 'holds')} ${this.cfg.gemGoal} points of every gem and ${this.v(champ.id, 'unlock', 'unlocks')} the cypher!`;
        s.phase = 'gameOver';
        this.log(s.endReason, 'header');
        return true;
      }
      const live = this.live().filter((p) => this.player(p).mana >= this.cfg.ante && this.player(p).hand.length);
      if (s.phase !== 'roundEnd' && live.length <= 1) {
        if (live.length === 1) { s.winner = live[0]; s.endReason = `${this.player(live[0]).name} ${this.v(live[0], 'are', 'is')} the last kingdom standing.`; }
        else { s.winner = 'none'; s.endReason = 'No kingdom survives the darkness.'; }
        s.phase = 'gameOver';
        this.log(s.endReason, 'header');
        return true;
      }
      if (s.round >= this.cfg.maxRounds && s.phase === 'roundEnd') return this.finish('The long night ends.');
      return false;
    }

    finish(reason) {
      const s = this.s;
      const ranked = this.live().sort((a, b) => this.points(b).progress - this.points(a).progress || this.player(b).mana - this.player(a).mana);
      s.winner = ranked.length ? ranked[0] : 'none';
      s.endReason = `${reason} ${ranked.length ? `${this.player(ranked[0]).name} ${this.v(ranked[0], 'are', 'is')} closest to the cypher.` : ''}`;
      s.phase = 'gameOver';
      this.log(s.endReason, 'header');
      return true;
    }

    advance() {
      if (this.s.phase === 'roundEnd') { this.startRound(); if (this.autoAI) this.fillAI(); }
    }

    // ---------------------------------------------------------------- views
    // Everything player p may know: own creatures; others' alive powers
    // (all kingdoms start with 0–12 and every death is revealed) and any
    // lands seen at a showdown. Never another player's active creature.
    viewFor(p) {
      const s = this.s, r = s.r, cfg = this.cfg;
      const me = this.player(p);
      const others = s.players.filter((pl) => pl.id !== p).map((pl) => ({
        id: pl.id, mana: pl.mana, out: pl.out,
        points: gemPoints(pl.gems, cfg).pts,
        alive: pl.hand.map((id) => {
          const c = this.cr(id);
          return { power: c.power, land: c.revealed ? c.land : null, ready: c.ready };
        }),
        playing: r ? r.playing.includes(pl.id) : false,
        put: r ? r.put[pl.id] || 0 : 0,
        last: r ? r.last[pl.id] || '' : '',
      }));
      return {
        me: p, cfg, phase: s.phase, round: s.round, n: s.n,
        mana: me.mana, points: gemPoints(me.gems, cfg).pts,
        hand: me.hand.map((id) => ({ id, power: this.cr(id).power, land: this.cr(id).land, revealed: this.cr(id).revealed, ready: this.cr(id).ready, cost: this.wakeCost(id) })),
        creature: r && r.creature[p] ? { ...this.cr(r.creature[p]) } : null,
        gem: r ? { suit: r.gem.suit, value: r.gemShown ? r.gem.value : null } : null,
        board: r ? r.board.slice() : [],
        cardsToCome: r ? (r.auction === 0 ? cfg.boardCards[0] + cfg.boardCards[1] : r.auction === 1 ? cfg.boardCards[1] : 0) : 0,
        pot: r ? r.pot : 0, bank: s.bank,
        auction: r ? r.auction : 0, wager: r ? r.wager : 0, myPut: r ? r.put[p] || 0 : 0,
        options: s.phase === 'auction' && r.toAct === p ? this.options(p) : null,
        playing: r ? r.playing.slice() : [],
        others,
        deckMix: this.deckMix(),
      };
    }

    // Composition of the battlefield deck as a whole (public knowledge).
    deckMix() {
      const cfg = this.cfg;
      const cards = [];
      for (const land of LAND_NAMES) for (let c = 0; c < cfg.terrainCopies; c++) cards.push({ kind: 'land', land });
      for (const rk of RANKS) for (let c = 0; c < cfg.numberCopies; c++) cards.push({ kind: 'number', n: rk.power });
      return cards;
    }
  }

  function cardText(c) { return c.kind === 'land' ? `${c.land} land` : `number ${c.n}`; }

  const ENGINE = { Game, target, chances, resolveShowdown, hasJester, gemPoints, cardText, mulberry32, shuffle, diceDist, LAND_NAMES, GEM_NAMES };
  Object.assign(OAK, ENGINE);
  if (typeof module !== 'undefined') module.exports = ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
