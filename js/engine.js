/*
 * Oakdale Bestiary: Hold'em. Rules engine (no DOM).
 *
 * Hand flow: post blinds → deal 2 monsters each → both secretly pick a
 * fighter → betting round 1 → Arena revealed → betting round 2 → showdown.
 * The loser's fighter dies. Folding saves your monster but loses your bets.
 * A player out of supplies or monsters is out of the game.
 *
 * All randomness comes from a seeded PRNG. AI decisions use viewFor(p),
 * which hides the opponent's dealt monsters and chosen fighter.
 */
(function (root) {
  if (typeof module !== 'undefined' && !(root.OAK && root.OAK.MONSTERS)) {
    require('./config.js');
    require('./data.js');
  }
  const OAK = root.OAK;
  const { MONSTERS, TYPES, ARENA_DECK } = OAK;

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

  // Strength of `def` fighting `foe` in `arena`, with a readable breakdown.
  function strength(def, foe, arena, cfg) {
    const parts = [{ label: 'Power', value: def.power }];
    if (foe && TYPES[def.type].beats === foe.type) parts.push({ label: `${def.type} beats ${foe.type}`, value: cfg.typeAdvantage });
    if (arena === def.type) parts.push({ label: `${arena} Arena`, value: cfg.arenaBonus });
    return { total: parts.reduce((s, p) => s + p.value, 0), parts };
  }

  class Game {
    constructor(opts = {}) {
      this.cfg = OAK.CONFIG;
      const seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 2 ** 32) >>> 0;
      this.rng = mulberry32(seed);
      this.aiRng = mulberry32(seed ^ 0x9e3779b9);
      this.ai = opts.ai || OAK.AI;
      const pers = ['aggressive', 'cautious', 'tricky'];
      const pick = (p) => (p && p !== 'random' ? p : pers[Math.floor(this.rng() * pers.length)]);
      const ctl = opts.controllers || ['human', 'ai'];
      this.pending = {};
      this.s = {
        seed,
        phase: 'setup',
        handNo: 0,
        dealer: 1,
        players: [0, 1].map((i) => ({
          id: i,
          name: i === 0 ? 'You' : 'Rival',
          controller: ctl[i],
          personality: ctl[i] === 'ai' ? pick(i === 0 ? opts.personality0 : opts.personality) : null,
          chips: this.cfg.startingSupplies,
          army: [],
          fallen: [],
        })),
        monsters: {},
        nextUid: 1,
        arenaDeck: shuffle(ARENA_DECK.slice(), this.rng),
        arenaDiscard: [],
        hand: null,
        log: [],
        history: [],
        winner: null,
        endReason: '',
      };
    }

    // ------------------------------------------------------------- helpers
    log(text, kind = 'info') { this.s.log.push({ hand: this.s.handNo, text, kind }); }
    player(p) { return this.s.players[p]; }
    mon(uid) { return this.s.monsters[uid]; }
    def(uid) { return MONSTERS[this.s.monsters[uid].defId]; }
    name(uid) { return this.def(uid).name; }
    v(p, you, they) { return this.player(p).name === 'You' ? you : they; }

    blinds(handNo = this.s.handNo) {
      const L = this.cfg.blindLevels;
      const i = Math.min(L.length - 1, Math.floor((handNo - 1) / this.cfg.handsPerLevel));
      const nextIn = i === L.length - 1 ? null : this.cfg.handsPerLevel - ((handNo - 1) % this.cfg.handsPerLevel);
      return { sb: L[i][0], bb: L[i][1], level: i + 1, nextIn, next: L[i + 1] || null };
    }

    validateArmy(defIds) {
      const c = this.cfg;
      if (defIds.length !== c.armySize) return `Choose exactly ${c.armySize} monsters.`;
      if (new Set(defIds).size !== defIds.length) return 'Each monster can only be picked once.';
      if (defIds.some((d) => !MONSTERS[d])) return 'Unknown monster.';
      const total = defIds.reduce((s, d) => s + MONSTERS[d].power, 0);
      if (total > c.armyPowerCap) return `Total Power ${total} is over the cap of ${c.armyPowerCap}.`;
      return null;
    }

    setArmy(p, defIds, opts = {}) {
      const err = opts.skipValidation ? null : this.validateArmy(defIds);
      if (err) throw new Error(err);
      this.player(p).army = defIds.map((d) => {
        const uid = 'm' + this.s.nextUid++;
        this.s.monsters[uid] = { uid, defId: d, owner: p, alive: true };
        return uid;
      });
    }

    start(humanArmy) {
      this.s.players.forEach((pl, i) => {
        if (pl.controller === 'ai') this.setArmy(i, this.ai.buildArmy(pl.personality, this.cfg, this.aiRng));
        else if (humanArmy) this.setArmy(i, humanArmy);
      });
      this.log('Both armies are public. Nobody knows which monsters will be dealt.', 'system');
      this.nextHand();
    }

    // ---------------------------------------------------------------- hand
    nextHand() {
      const s = this.s;
      s.handNo += 1;
      s.dealer = 1 - s.dealer;
      const b = this.blinds();
      const d = s.dealer, o = 1 - d;
      if (!s.arenaDeck.length) { s.arenaDeck = shuffle(s.arenaDiscard, this.rng); s.arenaDiscard = []; }
      const h = {
        no: s.handNo, dealer: d, sb: b.sb, bb: b.bb,
        dealt: [[], []], fighter: [null, null],
        arena: s.arenaDeck.pop(), arenaShown: false,
        pot: 0, bets: [0, 0], committed: [0, 0],
        round: 1, toAct: d, raises: 1, acted: [false, false], allIn: [false, false],
        folded: null, lastAction: ['', ''], result: null,
      };
      s.hand = h;
      if (b.level > 1 && b.level !== this.blinds(s.handNo - 1).level) this.log(`Blinds rise to ${b.sb}/${b.bb}!`, 'bet');
      this.log(`— Hand ${s.handNo} · blinds ${b.sb}/${b.bb} —`, 'header');
      this.postBlind(d, b.sb, 'small blind');
      this.postBlind(o, b.bb, 'big blind');
      for (const p of [0, 1]) {
        const army = shuffle(this.player(p).army.slice(), this.rng);
        h.dealt[p] = army.slice(0, Math.min(this.cfg.dealtPerHand, army.length));
      }
      s.phase = 'pick';
      this.fillAI();
    }

    postBlind(p, amt, label) {
      const h = this.s.hand, pl = this.player(p);
      const a = Math.min(amt, pl.chips);
      this.pay(p, a);
      h.lastAction[p] = `${label} ${a}`;
      this.log(`${pl.name} post${this.v(p, '', 's')} the ${label} (${a})${h.allIn[p] ? ' — all in!' : ''}.`);
    }

    pay(p, amt) {
      const h = this.s.hand, pl = this.player(p);
      pl.chips -= amt;
      h.bets[p] += amt;
      h.committed[p] += amt;
      if (pl.chips === 0) h.allIn[p] = true;
    }

    // Who must act now.
    actors() {
      const s = this.s;
      if (s.phase === 'pick') return [0, 1].filter((p) => !(p in this.pending));
      if (s.phase === 'bet') return [s.hand.toAct];
      return [];
    }

    // Legal betting options for p.
    options(p) {
      const h = this.s.hand, pl = this.player(p), o = 1 - p;
      const toCall = Math.max(0, h.bets[o] - h.bets[p]);
      const opts = {
        toCall, callCost: Math.min(toCall, pl.chips),
        canCheck: toCall === 0, canCall: toCall > 0, canFold: toCall > 0,
        canRaise: false, raiseCost: 0, raiseTo: 0, raiseIsBet: false,
      };
      if (h.raises < this.cfg.maxRaisesPerRound && pl.chips > toCall && !h.allIn[o]) {
        opts.canRaise = true;
        opts.raiseCost = Math.min(pl.chips, toCall + h.bb);
        opts.raiseTo = h.bets[p] + opts.raiseCost;
        opts.raiseIsBet = h.bets[0] === 0 && h.bets[1] === 0;
      }
      return opts;
    }

    submit(p, x) {
      const s = this.s;
      if (s.phase === 'pick') {
        if (p in this.pending) throw new Error('Already picked.');
        if (!s.hand.dealt[p].includes(x.fighter)) throw new Error('Pick one of the monsters you were dealt.');
        this.pending[p] = x;
        if (0 in this.pending && 1 in this.pending) this.resolvePick();
        else this.fillAI();
        return;
      }
      if (s.phase === 'bet') {
        if (s.hand.toAct !== p) throw new Error('Not your turn.');
        this.act(p, x.action);
        return;
      }
      throw new Error('Nothing to do now.');
    }

    // Let AI players act until a human must act. `step` limits it to one AI
    // action so the interface can pace the rival's moves.
    fillAI(step) {
      for (let guard = 0; guard < 60; guard++) {
        const actors = this.actors().filter((p) => this.player(p).controller === 'ai');
        if (!actors.length) return false;
        if (step && this.s.phase === 'bet' && guard > 0) return true;
        const p = actors[0];
        const x = this.ai.decide(this.s.phase, this.viewFor(p), this.player(p).personality, this.aiRng);
        if (this.s.phase === 'pick') {
          this.pending[p] = x;
          if (0 in this.pending && 1 in this.pending) this.resolvePick();
        } else this.act(p, x.action);
        if (step && this.s.phase !== 'pick') return true;
      }
      return false;
    }

    // True when the AI is the next to act (the UI uses this to pace moves).
    aiToAct() {
      return this.actors().some((p) => this.player(p).controller === 'ai') && !(this.s.phase === 'pick' && this.actors().length > 1);
    }

    resolvePick() {
      const h = this.s.hand;
      for (const p of [0, 1]) h.fighter[p] = this.pending[p].fighter;
      this.pending = {};
      this.log('Both fighters step forward, face down.');
      this.startRound(1);
    }

    startRound(r) {
      const s = this.s, h = s.hand;
      h.round = r;
      h.acted = [false, false];
      if (r === 2) {
        h.pot += h.bets[0] + h.bets[1];
        h.bets = [0, 0];
        h.raises = 0;
        h.lastAction = ['', ''];
        h.toAct = 1 - h.dealer; // big blind acts first after the Arena
      } else h.toAct = h.dealer; // small blind acts first before it
      s.phase = 'bet';
      // If someone is all in, the other may only call or fold (if behind).
      if (h.allIn[0] || h.allIn[1]) {
        const behind = [0, 1].find((p) => !h.allIn[p] && h.bets[p] < h.bets[1 - p]);
        if (behind != null) { h.toAct = behind; return; }
        return this.endRound();
      }
    }

    act(p, action) {
      const h = this.s.hand, pl = this.player(p), o = 1 - p;
      const op = this.options(p);
      if (action === 'fold') {
        if (!op.canFold) throw new Error('Nothing to call: check instead.');
        h.folded = p;
        h.lastAction[p] = 'fold';
        this.log(`${pl.name} fold${this.v(p, '', 's')}. Both fighters return to camp unseen.`, 'loss');
        return this.finishHand(o, null);
      }
      if (action === 'check') {
        if (!op.canCheck) throw new Error('You must call, raise or fold.');
        h.lastAction[p] = 'check';
        this.log(`${pl.name} check${this.v(p, '', 's')}.`);
      } else if (action === 'call') {
        if (!op.canCall) throw new Error('Nothing to call.');
        this.pay(p, op.callCost);
        h.lastAction[p] = `call ${op.callCost}`;
        this.log(`${pl.name} call${this.v(p, '', 's')} ${op.callCost}${h.allIn[p] ? ' — all in!' : ''}.`);
      } else if (action === 'raise') {
        if (!op.canRaise) throw new Error('You cannot raise now.');
        this.pay(p, op.raiseCost);
        h.raises += 1;
        h.acted[o] = false;
        const word = op.raiseIsBet ? 'bet' : 'raise';
        h.lastAction[p] = `${word} ${h.bets[p]}`;
        this.log(`${pl.name} ${word}${this.v(p, '', 's')} ${op.raiseIsBet ? '' : 'to '}${h.bets[p]}${h.allIn[p] ? ' — all in!' : ''}.`, 'bet');
      } else throw new Error('Unknown action.');
      h.acted[p] = true;
      const bothActedEven = h.acted[0] && h.acted[1] && h.bets[0] === h.bets[1];
      const calledAllIn = action === 'call' && h.allIn[p];          // short call: nothing more to bet
      const coveredAllIn = h.allIn[o] && h.bets[p] >= h.bets[o];    // opponent can't act again
      if (bothActedEven || calledAllIn || coveredAllIn) return this.endRound();
      h.toAct = o;
    }

    endRound() {
      const s = this.s, h = s.hand;
      // Return any uncalled excess.
      const diff = h.bets[0] - h.bets[1];
      if (diff !== 0) {
        const p = diff > 0 ? 0 : 1;
        const refund = Math.abs(diff);
        h.bets[p] -= refund; h.committed[p] -= refund;
        this.player(p).chips += refund;
        h.allIn[p] = false;
        this.log(`${refund} uncalled suppl${refund === 1 ? 'y' : 'ies'} returned to ${this.player(p).name}.`, 'system');
      }
      h.pot += h.bets[0] + h.bets[1];
      h.bets = [0, 0];
      if (h.round === 1) {
        h.arenaShown = true;
        this.log(`Arena revealed: ${h.arena === 'Calm' ? 'Calm — no bonus' : `${h.arena} — ${h.arena} monsters +${this.cfg.arenaBonus}`}.`, 'reveal');
        if (h.allIn[0] || h.allIn[1]) return this.showdown();
        return this.startRound(2);
      }
      this.showdown();
    }

    showdown() {
      const h = this.s.hand;
      const d = h.fighter.map((u) => this.def(u));
      const st = [0, 1].map((p) => strength(d[p], d[1 - p], h.arena, this.cfg));
      this.log(`Showdown! ${d[0].name} (${st[0].total}) vs ${d[1].name} (${st[1].total}).`, 'reveal');
      const winner = st[0].total > st[1].total ? 0 : st[1].total > st[0].total ? 1 : null;
      this.finishHand(winner, st);
    }

    finishHand(winner, st) {
      const s = this.s, h = s.hand;
      h.pot += h.bets[0] + h.bets[1];
      h.bets = [0, 0];
      let killed = null;
      const slay = (q, uid) => {
        const pl = this.player(q);
        pl.army = pl.army.filter((u) => u !== uid);
        pl.fallen.push(uid);
        this.mon(uid).alive = false;
      };
      let bothKilled = false;
      if (winner == null) {
        const half = Math.floor(h.pot / 2);
        this.player(0).chips += half; this.player(1).chips += half;
        this.player(1 - h.dealer).chips += h.pot - half * 2;
        // A tie at showdown is a mutual kill: both fighters fall.
        slay(0, h.fighter[0]); slay(1, h.fighter[1]);
        bothKilled = true;
        this.log(`A tie! The pot of ${h.pot} is split — and both fighters fall together.`, 'loss');
      } else {
        this.player(winner).chips += h.pot;
        this.log(`${this.player(winner).name} win${this.v(winner, '', 's')} the pot of ${h.pot}.`, 'win');
        if (st) {
          const loser = 1 - winner;
          killed = h.fighter[loser];
          slay(loser, killed);
          if (this.cfg.bounty) {
            const lp = this.player(loser);
            const b = Math.min(lp.chips, this.def(killed).power);
            lp.chips -= b;
            this.player(winner).chips += b;
            h.bounty = b;
            if (b) this.log(`Bounty: ${this.player(winner).name} collect${this.v(winner, '', 's')} ${b} from ${this.player(loser).name}.`, 'win');
          }
          this.log(`${this.v(loser, 'Your', "Rival's")} ${this.name(killed)} is slain.`, 'loss');
        }
      }
      h.result = { winner, st, killed, bothKilled, bounty: h.bounty || 0, pot: h.pot, folded: h.folded };
      s.history.push({ hand: h.no, winner, killed: bothKilled ? 'both fighters' : killed && this.name(killed), loser: killed ? 1 - winner : null, folded: h.folded, pot: h.pot });
      s.arenaDiscard.push(h.arena);
      s.phase = 'handEnd';
      this.checkOut();
    }

    checkOut() {
      const s = this.s;
      const out = [0, 1].map((p) => this.player(p).chips <= 0 || this.player(p).army.length === 0);
      if (!out[0] && !out[1]) return false;
      const why = (p) => {
        const noArmy = this.player(p).army.length === 0;
        if (p === 0 && this.player(0).name === 'You') return noArmy ? 'You have no monsters left.' : 'You are blinded out — no supplies left.';
        return noArmy ? `${this.player(p).name} has no monsters left.` : `${this.player(p).name} is blinded out — no supplies left.`;
      };
      if (out[0] && out[1]) { s.winner = 'draw'; s.endReason = 'Both keepers are out at once. A draw.'; }
      else { const l = out[0] ? 0 : 1; s.winner = 1 - l; s.endReason = why(l); }
      s.phase = 'gameOver';
      this.log(`Game over. ${s.endReason}`, 'header');
      return true;
    }

    advance() { if (this.s.phase === 'handEnd') this.nextHand(); }

    // Everything player p may know. Teams are public; dealt cards are not.
    viewFor(p) {
      const s = this.s, h = s.hand, o = 1 - p;
      const defs = (q) => this.player(q).army.map((u) => this.mon(u).defId);
      return {
        me: p, cfg: this.cfg, phase: s.phase, handNo: s.handNo,
        myChips: this.player(p).chips, oppChips: this.player(o).chips,
        myArmy: defs(p), oppArmy: defs(o),
        dealt: h ? h.dealt[p].map((u) => ({ uid: u, defId: this.mon(u).defId })) : [],
        fighter: h && h.fighter[p] ? this.mon(h.fighter[p]).defId : null,
        arena: h && h.arenaShown ? h.arena : null,
        pot: h ? h.pot + h.bets[0] + h.bets[1] : 0,
        options: s.phase === 'bet' && h.toAct === p ? this.options(p) : null,
        round: h ? h.round : 0, bb: h ? h.bb : 0,
        oppLast: h ? h.lastAction[o] : '',
        myCommitted: h ? h.committed[p] : 0, oppCommitted: h ? h.committed[o] : 0,
        raises: h ? h.raises : 0,
        dealtCount: this.cfg.dealtPerHand,
      };
    }
  }

  // Chance that `def` beats a fighter the opponent picks from `oppArmy`
  // (public team), averaging over random deals and unknown Arena cards.
  // Ties count half. Uses only public information.
  function winChance(def, oppArmy, arena, cfg, oppPick) {
    const arenas = arena ? [arena] : ARENA_DECK;
    const n = oppArmy.length;
    if (!n) return 1;
    const k = Math.min(cfg.dealtPerHand, n);
    const pairs = [];
    if (k === 1) oppArmy.forEach((d) => pairs.push([d]));
    else for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([oppArmy[i], oppArmy[j]]);
    let total = 0;
    for (const pair of pairs) {
      const foes = oppPick ? oppPick(pair) : pair.map((d) => ({ d, w: 1 / pair.length }));
      for (const { d, w } of foes) {
        const foe = MONSTERS[d];
        for (const a of arenas) {
          const me = strength(def, foe, a, cfg).total;
          const them = strength(foe, def, a, cfg).total;
          total += (w * (me > them ? 1 : me === them ? 0.5 : 0)) / arenas.length;
        }
      }
    }
    return total / pairs.length;
  }

  const ENGINE = { Game, strength, winChance, mulberry32, shuffle };
  Object.assign(OAK, ENGINE);
  if (typeof module !== 'undefined') module.exports = ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
