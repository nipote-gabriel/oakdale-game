/*
 * Oakdale Bestiary — rules engine.
 *
 * A deterministic state machine. All randomness (shuffles, dice) comes from a
 * seeded PRNG so a match can be replayed from its seed. The engine never
 * touches the DOM. Players submit payloads for the current phase; once every
 * required actor has submitted, the phase resolves. AI payloads are computed
 * from `viewFor(player)`, which strips hidden information, BEFORE the
 * opponent's payload for the same phase is applied (true simultaneity).
 */
(function (root) {
  if (typeof module !== 'undefined' && !(root.OAK && root.OAK.MONSTERS)) {
    require('./config.js');
    require('./data.js');
  }
  const OAK = root.OAK;
  const { MONSTERS, ABILITIES, TACTICS, BATTLEFIELDS, CONDITIONS, SIZE_RANK, DECKS } = OAK;

  // ---------------------------------------------------------------- utilities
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
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  // ------------------------------------------------------------ combat maths
  // Distribution of the sum of N dice with S sides.
  function diceDistribution(n, sides) {
    let dist = [1];
    for (let d = 0; d < n; d++) {
      const next = new Array(dist.length + sides).fill(0);
      dist.forEach((p, s) => { for (let f = 1; f <= sides; f++) next[s + f] += p / sides; });
      dist = next;
    }
    return dist; // index = total
  }

  function combatTarget(strA, strB, cfg) {
    const c = cfg.combat;
    return clamp(c.baseTarget + Math.round((strB - strA) * c.probabilityScaling), c.targetMin, c.targetMax);
  }

  // Exact probability that Army A wins (ties are rerolled).
  function winProbabilityA(strA, strB, cfg) {
    const t = combatTarget(strA, strB, cfg);
    const dist = diceDistribution(cfg.combat.dice, cfg.combat.sides);
    let gt = 0, lt = 0;
    dist.forEach((p, s) => { if (s > t) gt += p; else if (s < t) lt += p; });
    return gt / (gt + lt);
  }

  /*
   * Strength of a single monster from its definition and a (possibly partial)
   * environment. Unknown environment cards contribute their expected value
   * when `expectUnknown` is set (used by the AI); otherwise zero.
   */
  function envModifiers(def, env, opts = {}) {
    const cfg = OAK.CONFIG;
    const parts = [];
    const adapt = opts.adapt;
    const harden = opts.harden;
    const avg = (table, key) => sum(Object.keys(table).map((k) => table[k].mods[key] || 0)) / Object.keys(table).length;
    // Terrain
    if (env.terrain) {
      if (def.favored === env.terrain) parts.push({ label: `Favored terrain (${env.terrain})`, value: cfg.favoredTerrainBonus });
      else if (def.unfavored === env.terrain) {
        if (adapt) parts.push({ label: `Unfavored terrain ignored (Adapt)`, value: 0 });
        else parts.push({ label: `Unfavored terrain (${env.terrain})`, value: cfg.unfavoredTerrainPenalty });
      }
    } else if (opts.expectUnknown) {
      const v = (cfg.favoredTerrainBonus + (adapt ? 0 : cfg.unfavoredTerrainPenalty)) / 3;
      if (v) parts.push({ label: 'Terrain (expected)', value: v });
    }
    // Battlefield size
    if (env.battlefield) {
      const v = BATTLEFIELDS[env.battlefield].mods[def.size] || 0;
      if (v < 0 && harden) parts.push({ label: `${env.battlefield} battlefield ignored (Harden)`, value: 0 });
      else if (v) parts.push({ label: `${env.battlefield} battlefield (${def.size})`, value: v });
    } else if (opts.expectUnknown) {
      const v = avg(BATTLEFIELDS, def.size);
      if (v) parts.push({ label: 'Battlefield (expected)', value: v });
    }
    // Condition
    if (env.condition) {
      const v = CONDITIONS[env.condition].mods[def.type] || 0;
      if (v < 0 && harden) parts.push({ label: `${env.condition} ignored (Harden)`, value: 0 });
      else if (v) parts.push({ label: `${env.condition} (${def.type})`, value: v });
    } else if (opts.expectUnknown) {
      const v = avg(CONDITIONS, def.type);
      if (v) parts.push({ label: 'Condition (expected)', value: v });
    }
    return parts;
  }

  // ------------------------------------------------------------------- Game
  class Game {
    constructor(opts = {}) {
      this.cfg = OAK.CONFIG;
      const seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 2 ** 32) >>> 0;
      this.rng = mulberry32(seed);
      this.aiRng = mulberry32(seed ^ 0x9e3779b9);
      this.listeners = [];
      this.pending = {};
      this.ai = opts.ai || OAK.AI;
      const personalities = ['aggressive', 'conservative', 'deceptive'];
      const pers = (p) => (p && p !== 'random' ? p : personalities[Math.floor(this.rng() * 3)]);
      this.s = {
        seed,
        mode: opts.mode || 'constructed',
        round: 0,
        phase: 'setup',
        players: [0, 1].map((i) => {
          const ctl = (opts.controllers || ['human', 'ai'])[i];
          return {
            id: i,
            name: i === 0 ? (opts.humanName || 'You') : 'Rival',
            controller: ctl,
            personality: ctl === 'ai' ? pers(i === 0 ? opts.personality0 : opts.personality) : null,
            supplies: this.cfg.startingSupplies,
            vp: 0,
            roster: [],
            grave: [],
            hand: [],
            drafted: [],
          };
        }),
        monsters: {},
        nextUid: 1,
        nextCid: 1,
        decks: {},
        enc: null,
        log: [],
        history: [],
        draft: null,
        upkeep: null,
        winner: null,
        endReason: '',
      };
      if (this.s.players[1].controller === 'ai') {
        this.s.players[1].name = `Rival (${cap(this.s.players[1].personality)})`;
      }
      this.buildDecks();
    }

    // ---------------------------------------------------------- bookkeeping
    on(fn) { this.listeners.push(fn); }
    emit() { this.listeners.forEach((fn) => fn(this)); }
    log(text, opts = {}) {
      this.s.log.push({ round: this.s.round, text, debug: !!opts.debug, kind: opts.kind || 'info' });
    }
    player(i) { return this.s.players[i]; }
    poss(i) { const n = this.player(i).name; return n === 'You' ? 'Your' : `${n}'s`; }
    mon(uid) { return this.s.monsters[uid]; }
    def(uid) { return MONSTERS[this.s.monsters[uid].defId]; }

    createMonster(defId, owner) {
      const uid = 'm' + this.s.nextUid++;
      this.s.monsters[uid] = { uid, defId, owner, revealed: false, alive: true, captured: false };
      return uid;
    }

    buildDecks() {
      const d = this.s.decks;
      for (const name of Object.keys(DECKS)) {
        const cards = [];
        for (let c = 0; c < this.cfg.environmentDeckCopies; c++) cards.push(...DECKS[name]);
        d[name] = { draw: shuffle(cards, this.rng), discard: [] };
      }
      const tac = [];
      for (const id of Object.keys(TACTICS)) {
        for (let c = 0; c < this.cfg.tacticalDeckCopies; c++) tac.push({ cid: 'c' + this.s.nextCid++, id });
      }
      d.tactics = { draw: shuffle(tac, this.rng), discard: [] };
    }

    draw(name) {
      const deck = this.s.decks[name];
      if (!deck.draw.length) {
        deck.draw = shuffle(deck.discard, this.rng);
        deck.discard = [];
        this.log(`The ${name} deck is reshuffled.`, { kind: 'system' });
      }
      return deck.draw.pop();
    }

    // ----------------------------------------------------------- setup
    validateRoster(defIds) {
      const cfg = this.cfg;
      if (defIds.length !== cfg.rosterSize) return `Choose exactly ${cfg.rosterSize} monsters.`;
      if (new Set(defIds).size !== defIds.length) return 'Monsters must be distinct.';
      if (defIds.some((d) => !MONSTERS[d])) return 'Unknown monster.';
      const total = sum(defIds.map((d) => MONSTERS[d].overall));
      if (total > cfg.overallRatingCap) return `Overall rating ${total} exceeds the cap of ${cfg.overallRatingCap}.`;
      return null;
    }

    setRoster(p, defIds, opts = {}) {
      const err = opts.skipValidation ? null : this.validateRoster(defIds);
      if (err) throw new Error(err);
      const pl = this.player(p);
      pl.roster = defIds.map((d) => this.createMonster(d, p));
    }

    // Constructed: human (or AI) rosters, then start.
    startConstructed(humanDefIds) {
      this.s.mode = 'constructed';
      this.s.players.forEach((pl, i) => {
        if (pl.controller === 'ai') this.setRoster(i, this.ai.buildRoster(pl.personality, this.cfg, this.aiRng));
        else this.setRoster(i, humanDefIds);
      });
      this.log('Rosters are chosen in secret. Both bestiaries begin face down.', { kind: 'system' });
      this.startMatch();
    }

    startDraft() {
      this.s.mode = 'draft';
      const pool = [];
      for (const id of Object.keys(MONSTERS)) {
        for (let c = 0; c < this.cfg.monsterCopiesInDraftPool; c++) pool.push(this.createMonster(id, null));
      }
      const first = this.rng() < 0.5 ? 0 : 1;
      const order = [];
      // Snake: A B B A A B B A A B
      for (let i = 0; i < this.cfg.rosterSize * 2; i++) {
        const pair = Math.floor((i + 1) / 2);
        order.push(pair % 2 === 0 ? first : 1 - first);
      }
      this.s.draft = { pool, order, pick: 0 };
      this.s.phase = 'draft';
      this.log(`Draft begins. ${this.player(first).name} picks first (snake order).`, { kind: 'system' });
      this.fillAI();
      this.emit();
    }

    draftAvailable(p) {
      const owned = new Set(this.player(p).roster.map((u) => this.mon(u).defId));
      return this.s.draft.pool.filter((u) => this.mon(u).owner == null && !owned.has(this.mon(u).defId));
    }

    resolveDraft(p, payload) {
      const uid = payload.uid;
      const m = this.mon(uid);
      const pl = this.player(p);
      m.owner = p;
      pl.roster.push(uid);
      pl.drafted.push(m.defId);
      this.log(`${pl.name} drafts ${MONSTERS[m.defId].name}.`);
      this.s.draft.pick++;
      if (this.s.draft.pick >= this.s.draft.order.length) {
        this.log('Draft complete. Drafted identities are public; deployments stay hidden.', { kind: 'system' });
        this.startMatch();
      }
    }

    startMatch() {
      this.s.round = 1;
      this.beginEncounter();
    }

    // -------------------------------------------------------- encounter
    beginEncounter() {
      const s = this.s;
      const newSide = () => ({
        deployed: [], withdrawn: [], alloc: {}, committed: 0, passed: false,
        tactic: null, tacticTarget: null, confuse: {}, decision: null, reinforced: null,
      });
      s.enc = {
        round: s.round,
        armyA: s.round % 2 === 1 ? 0 : 1,
        cards: {
          terrain: this.draw('terrain'),
          battlefield: this.draw('battlefield'),
          condition: this.draw('condition'),
          reward: this.draw('reward'),
          encounter: this.draw('encounter'),
        },
        shown: { terrain: true, battlefield: false, condition: false, reward: false, encounter: false },
        sides: [newSide(), newSide()],
        pot: 0,
        hiddenBefore: {},
        effects: null,
        calc: null,
        probA: null,
        roll: null,
        winner: null,
        bothFought: false,
        outcome: '',
        consequence: null,
        notes: [],
      };
      for (const pl of s.players) {
        pl.hand = [];
        for (let i = 0; i < this.cfg.tacticalDrawPerEncounter; i++) pl.hand.push(this.draw('tactics'));
      }
      s.phase = 'deploy';
      this.log(`— Encounter ${s.round} of ${this.cfg.rounds} — Terrain: ${s.enc.cards.terrain}.`, { kind: 'header' });
      this.log(`${this.player(s.enc.armyA).name} ${s.enc.armyA === 0 && this.player(0).controller === 'human' ? 'are' : 'is'} Army A this round.`, { kind: 'system' });
      this.fillAI();
    }

    active(p) { return this.s.enc.sides[p].deployed; }
    available(p) {
      const side = this.s.enc.sides[p];
      return this.player(p).roster.filter((u) => !side.deployed.includes(u) && !side.withdrawn.includes(u));
    }

    // Which players must submit in the current phase.
    actors() {
      const s = this.s;
      switch (s.phase) {
        case 'draft': return [s.draft.order[s.draft.pick]];
        case 'deploy': case 'stakes': case 'reinforce': case 'tactics': case 'decision': return [0, 1];
        case 'consequence': return [s.enc.winner];
        case 'upkeep': return s.upkeep.short;
        default: return [];
      }
    }

    needsInput(p) { return this.actors().includes(p) && !(p in this.pending); }

    submit(p, payload) {
      if (!this.actors().includes(p)) throw new Error(`Player ${p} cannot act in phase ${this.s.phase}.`);
      const err = this.validate(p, payload);
      if (err) throw new Error(err);
      this.pending[p] = payload;
      this.fillAI();
      this.emit();
    }

    // Compute AI payloads (from their legal view) and resolve when complete.
    fillAI() {
      let guard = 0;
      while (guard++ < 200) {
        const actors = this.actors();
        if (!actors.length) return;
        for (const p of actors) {
          if (p in this.pending) continue;
          if (this.player(p).controller !== 'ai') continue;
          const view = this.viewFor(p);
          const payload = this.ai.decide(this.s.phase, view, this.player(p).personality, this.aiRng);
          const err = this.validate(p, payload);
          if (err) throw new Error(`AI produced invalid ${this.s.phase} payload: ${err} ${JSON.stringify(payload)}`);
          this.pending[p] = payload;
          if (payload && payload._debug) this.log(`[AI ${this.player(p).name}] ${payload._debug}`, { debug: true });
        }
        if (!actors.every((p) => p in this.pending)) return;
        const payloads = this.pending;
        this.pending = {};
        this.resolvePhase(payloads);
      }
    }

    validate(p, x) {
      const s = this.s;
      const enc = s.enc;
      const cfg = this.cfg;
      x = x || {};
      switch (s.phase) {
        case 'draft': {
          if (!this.draftAvailable(p).includes(x.uid)) return 'That card cannot be drafted.';
          return null;
        }
        case 'deploy': {
          const uids = x.deploy || [];
          if (uids.length > cfg.maxInitialDeploy) return `Deploy at most ${cfg.maxInitialDeploy}.`;
          if (new Set(uids).size !== uids.length) return 'Duplicate monster.';
          const avail = this.available(p);
          if (uids.some((u) => !avail.includes(u))) return 'Monster not available.';
          return null;
        }
        case 'stakes': {
          return this.validateAlloc(p, x.alloc || {}, this.active(p), cfg.stakesMaxCommit);
        }
        case 'reinforce': {
          const side = enc.sides[p];
          const wd = x.withdraw || [];
          if (wd.some((u) => !side.deployed.includes(u))) return 'Can only withdraw deployed monsters.';
          let act = side.deployed.filter((u) => !wd.includes(u));
          if (x.reinforce) {
            if (!this.available(p).includes(x.reinforce)) return 'Reinforcement not available.';
            act = act.concat([x.reinforce]);
          }
          if (act.length > cfg.maxDeployed) return `No more than ${cfg.maxDeployed} deployed monsters.`;
          return this.validateAlloc(p, x.alloc || {}, act, cfg.reinforceMaxCommit);
        }
        case 'tactics': {
          const pl = this.player(p);
          if (x.card) {
            const card = pl.hand.find((c) => c.cid === x.card);
            if (!card) return 'Card not in hand.';
            const t = TACTICS[card.id];
            if (t.target === 'ally' && !this.active(p).includes(x.target)) return `${t.name} needs an allied target.`;
            if (t.target === 'enemy' && !this.active(1 - p).includes(x.target)) return `${t.name} needs an opposing target.`;
          }
          const conf = x.confuse || {};
          for (const [src, tgt] of Object.entries(conf)) {
            if (!this.active(p).includes(src) || !this.def(src).abilities.includes('Confuse')) return 'Invalid Confuse source.';
            if (!this.active(1 - p).includes(tgt)) return 'Invalid Confuse target.';
          }
          return null;
        }
        case 'decision':
          return x.choice === 'fight' || x.choice === 'retreat' ? null : 'Choose fight or retreat.';
        case 'consequence':
          return enc.consequence.options.includes(x.target) ? null : 'Choose an opposing deployed monster.';
        case 'upkeep': {
          const feed = x.feed || [];
          const pl = this.player(p);
          if (feed.some((u) => !pl.roster.includes(u))) return 'Can only feed your own monsters.';
          const cost = sum(feed.map((u) => this.def(u).upkeep));
          if (cost > pl.supplies) return `Feeding those costs ${cost} but you have ${pl.supplies}.`;
          return null;
        }
      }
      return 'Nothing to do now.';
    }

    validateAlloc(p, alloc, allowed, max) {
      const total = sum(Object.values(alloc));
      if (Object.values(alloc).some((n) => n < 0 || !Number.isInteger(n))) return 'Invalid supply amount.';
      if (total > max) return `Commit at most ${max} supplies now.`;
      if (total > this.player(p).supplies) return 'Not enough supplies.';
      if (Object.keys(alloc).some((u) => alloc[u] > 0 && !allowed.includes(u))) return 'Supplies must go to a deployed monster.';
      return null;
    }

    resolvePhase(px) {
      const ph = this.s.phase;
      if (ph === 'draft') {
        const p = this.actors()[0];
        this.resolveDraft(p, px[p]);
      } else if (ph === 'deploy') this.resolveDeploy(px);
      else if (ph === 'stakes') this.resolveStakes(px);
      else if (ph === 'reinforce') this.resolveReinforce(px);
      else if (ph === 'tactics') this.resolveTacticsPhase(px);
      else if (ph === 'decision') this.resolveDecision(px);
      else if (ph === 'consequence') this.resolveConsequence(px[this.s.enc.winner]);
      else if (ph === 'upkeep') this.resolveUpkeep(px);
    }

    describeDeploy(p) {
      const side = this.s.enc.sides[p];
      const faceUp = side.deployed.filter((u) => this.mon(u).revealed).map((u) => this.def(u).name);
      const hidden = side.deployed.length - faceUp.length;
      const bits = [];
      if (faceUp.length) bits.push(faceUp.join(', '));
      if (hidden) bits.push(`${hidden} hidden`);
      return bits.join(' + ');
    }

    resolveDeploy(px) {
      const enc = this.s.enc;
      for (const p of [0, 1]) {
        const uids = px[p].deploy || [];
        enc.sides[p].deployed = uids.slice();
        enc.sides[p].passed = uids.length === 0;
        const pl = this.player(p);
        this.log(uids.length ? `${pl.name} deploy${p === 0 ? '' : 's'} ${uids.length}: ${this.describeDeploy(p)}.` : `${pl.name} pass${p === 0 ? '' : 'es'}.`);
      }
      const n = [0, 1].map((p) => enc.sides[p].deployed.length);
      if (!n[0] && !n[1]) {
        enc.shown.reward = enc.shown.encounter = true;
        return this.endEncounter(null, 'Neither side deployed. No winner.');
      }
      if (!n[0] || !n[1]) {
        const w = n[0] ? 0 : 1;
        enc.shown.reward = enc.shown.encounter = true;
        this.award(w, false);
        return this.endEncounter(w, `${this.player(w).name} win${w === 0 ? '' : 's'} uncontested.`);
      }
      enc.shown.battlefield = enc.shown.reward = enc.shown.encounter = true;
      this.log(`Battlefield: ${enc.cards.battlefield}. Reward: ${enc.cards.reward} supplies. Encounter: ${enc.cards.encounter}.`, { kind: 'reveal' });
      this.s.phase = 'stakes';
    }

    applyAlloc(p, alloc) {
      const side = this.s.enc.sides[p];
      const pl = this.player(p);
      let total = 0;
      for (const [u, n] of Object.entries(alloc || {})) {
        if (!n) continue;
        side.alloc[u] = (side.alloc[u] || 0) + n;
        total += n;
      }
      pl.supplies -= total;
      side.committed += total;
      this.s.enc.pot += total;
      return total;
    }

    allocText(p, alloc) {
      const parts = Object.entries(alloc || {}).filter(([, n]) => n > 0).map(([u, n]) => {
        const m = this.mon(u);
        const nm = m.revealed ? this.def(u).name : `hidden #${this.s.enc.sides[p].deployed.indexOf(u) + 1}`;
        return `${n} on ${nm}`;
      });
      return parts.join(', ');
    }

    resolveStakes(px) {
      const enc = this.s.enc;
      for (const p of [0, 1]) {
        const t = this.applyAlloc(p, px[p].alloc);
        this.log(`${this.player(p).name} commit${p === 0 ? '' : 's'} ${t} suppl${t === 1 ? 'y' : 'ies'}${t ? ' (' + this.allocText(p, px[p].alloc) + ')' : ''}.`);
      }
      enc.shown.condition = true;
      this.log(`Condition: ${enc.cards.condition}. Pot: ${enc.pot}.`, { kind: 'reveal' });
      this.s.phase = 'reinforce';
    }

    resolveReinforce(px) {
      const enc = this.s.enc;
      for (const p of [0, 1]) {
        const side = enc.sides[p];
        const x = px[p];
        const pl = this.player(p);
        const wd = x.withdraw || [];
        for (const u of wd) {
          side.deployed = side.deployed.filter((d) => d !== u);
          side.withdrawn.push(u);
        }
        if (wd.length) {
          const names = wd.map((u) => (this.mon(u).revealed ? this.def(u).name : 'a hidden monster'));
          this.log(`${pl.name} withdraw${p === 0 ? '' : 's'} ${names.join(', ')}.`);
        }
        if (x.reinforce) {
          side.deployed.push(x.reinforce);
          side.reinforced = x.reinforce;
          this.log(`${pl.name} reinforce${p === 0 ? '' : 's'} with ${this.mon(x.reinforce).revealed ? this.def(x.reinforce).name : 'a hidden monster'}.`);
        }
        const t = this.applyAlloc(p, x.alloc);
        if (t) this.log(`${pl.name} commit${p === 0 ? '' : 's'} ${t} more (${this.allocText(p, x.alloc)}).`);
      }
      const n = [0, 1].map((p) => enc.sides[p].deployed.length);
      if (!n[0] && !n[1]) {
        const pot = enc.pot;
        enc.pot = 0;
        return this.endEncounter(null, `Both sides withdrew. The pot of ${pot} is discarded.`);
      }
      if (!n[0] || !n[1]) {
        const w = n[0] ? 0 : 1;
        this.award(w, false);
        return this.endEncounter(w, `${this.player(1 - w).name} withdrew everything. ${this.player(w).name} win${w === 0 ? '' : 's'} without revealing.`);
      }
      // Showdown: reveal everything that remains.
      for (const p of [0, 1]) {
        for (const u of enc.sides[p].deployed) {
          enc.hiddenBefore[u] = !this.mon(u).revealed;
          this.mon(u).revealed = true;
        }
      }
      this.log(`Showdown! ${this.player(0).name}: ${enc.sides[0].deployed.map((u) => this.def(u).name).join(', ')}. ${this.player(1).name}: ${enc.sides[1].deployed.map((u) => this.def(u).name).join(', ')}.`, { kind: 'reveal' });
      enc.calc = this.computeArmies({});
      this.s.phase = 'tactics';
    }

    // ------------------------------------------------- tactics & strength
    /*
     * Resolution order: Decoy → Confuse declarations → Force Field → other
     * tactics → combat modifiers.
     */
    resolveTactics(plays) {
      const enc = this.s.enc;
      const fx = {
        played: [null, null], cancelled: [false, false], suppressed: {}, forceField: {},
        buff: {}, harden: {}, sabotaged: {}, rally: [false, false], notes: [],
      };
      const card = [0, 1].map((p) => (plays[p] && plays[p].card ? plays[p].card : null));
      fx.played = card.map((c, p) => (c ? { ...c, target: plays[p].target || null } : null));
      // 1. Decoy
      const isDecoy = card.map((c) => c && TACTICS[c.id].kind === 'cancel');
      if (isDecoy[0] && isDecoy[1]) {
        fx.cancelled = [true, true];
        fx.notes.push('Two Decoys cancel each other.');
      } else {
        for (const p of [0, 1]) {
          if (isDecoy[p]) {
            if (card[1 - p]) {
              fx.cancelled[1 - p] = true;
              fx.notes.push(`${this.poss(p)} Decoy cancels ${TACTICS[card[1 - p].id].name}.`);
            } else fx.notes.push(`${this.poss(p)} Decoy has nothing to cancel.`);
          }
        }
      }
      // 2. Confuse declarations (all simultaneous; they don't cancel each other).
      for (const p of [0, 1]) {
        for (const [src, tgt] of Object.entries((plays[p] && plays[p].confuse) || {})) {
          fx.suppressed[tgt] = src;
          fx.notes.push(`${this.def(src).name} confuses ${this.def(tgt).name}: its abilities are suppressed.`);
        }
      }
      // 3. Force Field protections
      for (const p of [0, 1]) {
        for (const u of enc.sides[p].deployed) {
          const d = this.def(u);
          if (d.abilities.some((a) => ABILITIES[a].blocksHostileTactic) && !fx.suppressed[u]) fx.forceField[u] = true;
        }
      }
      // 4. Remaining tactics
      for (const p of [0, 1]) {
        const c = fx.played[p];
        if (!c || fx.cancelled[p]) continue;
        const t = TACTICS[c.id];
        if (t.kind === 'cancel') continue;
        if (t.hostile && c.target && fx.forceField[c.target]) {
          fx.forceField[c.target] = false; // first hostile effect consumed
          fx.notes.push(`${this.def(c.target).name}'s Force Field blocks ${t.name}.`);
          continue;
        }
        if (t.kind === 'buff') {
          fx.buff[c.target] = (fx.buff[c.target] || 0) + t.amount;
          fx.notes.push(`${t.name}: ${this.def(c.target).name} ${t.amount > 0 ? '+' : ''}${t.amount}.`);
        } else if (t.kind === 'harden') {
          fx.harden[c.target] = true;
          fx.notes.push(`Harden: ${this.def(c.target).name} ignores negative size and condition modifiers.`);
        } else if (t.kind === 'rally') {
          fx.rally[p] = t.amount;
          fx.notes.push(`Rally: ${this.poss(p)} monsters +${t.amount}.`);
        } else if (t.kind === 'sabotage') {
          const on = enc.sides[1 - p].alloc[c.target] || 0;
          const n = Math.min(t.amount, on);
          fx.sabotaged[c.target] = n;
          fx.notes.push(`Sabotage strips ${n} supply bonus${n === 1 ? '' : 'es'} from ${this.def(c.target).name}.`);
        }
      }
      return fx;
    }

    /*
     * Compute per-monster and total strength for both sides given an effects
     * object (fx may be {} before tactics). Unrevealed environment cards are
     * treated as absent (no modifier).
     */
    computeArmies(fx, opts = {}) {
      const enc = this.s.enc;
      const cfg = this.cfg;
      fx = fx || {};
      // Preview mode (before the showdown) from one player's perspective:
      // hidden enemies are invisible to ability checks, and Ambush assumes
      // the monster stays hidden until the showdown.
      const viewer = opts.preview ? opts.viewer : null;
      const sup = fx.suppressed || {};
      const env = {};
      for (const k of ['terrain', 'battlefield', 'condition']) if (enc.shown[k]) env[k] = enc.cards[k];
      const inst = [0, 1].map((p) => enc.sides[p].deployed.map((u) => ({ uid: u, def: this.def(u), side: p })));
      const has = (i, ab) => i.def.abilities.includes(ab) && !sup[i.uid];
      const suppliesOn = (i) => Math.max(0, (enc.sides[i.side].alloc[i.uid] || 0) - ((fx.sabotaged || {})[i.uid] || 0));
      const out = [0, 1].map((p) => {
        const monsters = inst[p].map((i) => {
          const d = i.def;
          const parts = [{ label: 'Base strength', value: d.strength }];
          parts.push(...envModifiers(d, env, { adapt: has(i, 'Adapt'), harden: (fx.harden || {})[i.uid] }));
          const s = suppliesOn(i);
          const raw = enc.sides[p].alloc[i.uid] || 0;
          if (raw) parts.push({ label: `Committed supplies (${raw})`, value: s * cfg.supplyStrength });
          if ((fx.sabotaged || {})[i.uid]) parts.push({ label: `Sabotaged (−${fx.sabotaged[i.uid]} bonus)`, value: 0 });
          const visibleEnemies = viewer === p ? inst[1 - p].filter((e) => this.mon(e.uid).revealed) : inst[1 - p];
          const ctx = {
            self: i, allies: inst[p], enemies: visibleEnemies, has, suppliesOn,
            hiddenBefore: (x) => (opts.preview ? !this.mon(x.uid).revealed : !!enc.hiddenBefore[x.uid]),
          };
          for (const ab of d.abilities) {
            const A = ABILITIES[ab];
            if (!A.strength) continue;
            if (sup[i.uid]) { parts.push({ label: `${ab} (suppressed)`, value: 0 }); continue; }
            const v = A.strength(ctx);
            if (v) parts.push({ label: opts.preview && ab === 'Ambush' ? 'Ambush (if still hidden)' : ab, value: v });
            else if (opts.preview && visibleEnemies.length < inst[1 - p].length && ab === 'Predator') parts.push({ label: 'Predator (foes unknown)', value: 0 });
          }
          if ((fx.buff || {})[i.uid]) {
            const v = fx.buff[i.uid];
            parts.push({ label: v > 0 ? 'Blood Rush' : 'Smoke Powder', value: v });
          }
          if ((fx.rally || [])[p]) parts.push({ label: 'Rally', value: fx.rally[p] });
          const rawTotal = sum(parts.map((x) => x.value));
          const total = Math.max(cfg.minMonsterStrength, rawTotal);
          return { uid: i.uid, defId: d.id, name: d.name, parts, total, rawTotal, suppressed: !!sup[i.uid] };
        });
        return { monsters, total: sum(monsters.map((m) => m.total)) };
      });
      return out;
    }

    resolveTacticsPhase(px) {
      const enc = this.s.enc;
      const plays = [0, 1].map((p) => {
        const x = px[p] || {};
        const pl = this.player(p);
        const card = x.card ? pl.hand.find((c) => c.cid === x.card) : null;
        return { card, target: x.target || null, confuse: x.confuse || {} };
      });
      for (const p of [0, 1]) {
        const c = plays[p].card;
        enc.sides[p].tactic = c ? c.id : null;
        enc.sides[p].tacticTarget = plays[p].target;
        enc.sides[p].confuse = plays[p].confuse;
        const pl = this.player(p);
        if (c) {
          pl.hand = pl.hand.filter((h) => h.cid !== c.cid);
          this.s.decks.tactics.discard.push(c);
        }
        this.log(`${pl.name} reveal${p === 0 ? '' : 's'} ${c ? TACTICS[c.id].name + (plays[p].target ? ' → ' + this.def(plays[p].target).name : '') : 'no tactic'}.`, { kind: 'reveal' });
      }
      const fx = this.resolveTactics(plays);
      enc.effects = fx;
      fx.notes.forEach((n) => this.log(n));
      enc.calc = this.computeArmies(fx);
      const A = enc.armyA, B = 1 - A;
      enc.target = combatTarget(enc.calc[A].total, enc.calc[B].total, this.cfg);
      enc.probA = winProbabilityA(enc.calc[A].total, enc.calc[B].total, this.cfg);
      const p0 = A === 0 ? enc.probA : 1 - enc.probA;
      this.log(`Strength — ${this.player(0).name}: ${enc.calc[0].total}, ${this.player(1).name}: ${enc.calc[1].total}. Target ${enc.target}. ${this.player(0).name} win chance ${(p0 * 100).toFixed(1)}%.`, { kind: 'reveal' });
      this.s.phase = 'decision';
    }

    winProbability(p) {
      const enc = this.s.enc;
      if (enc.probA == null) return null;
      return p === enc.armyA ? enc.probA : 1 - enc.probA;
    }

    rollDice() {
      const c = this.cfg.combat;
      const d = () => 1 + Math.floor(this.rng() * c.sides);
      const rolls = [];
      let total;
      do {
        const r = [];
        for (let i = 0; i < c.dice; i++) r.push(d());
        rolls.push(r);
        total = sum(r);
      } while (total === this.s.enc.target && rolls.length < 100);
      return { rolls, total };
    }

    resolveDecision(px) {
      const enc = this.s.enc;
      for (const p of [0, 1]) {
        enc.sides[p].decision = px[p].choice;
        this.log(`${this.player(p).name} choose${p === 0 ? '' : 's'} ${px[p].choice.toUpperCase()}.`, { kind: 'reveal' });
      }
      const f = [0, 1].map((p) => enc.sides[p].decision === 'fight');
      if (f[0] && f[1]) {
        enc.bothFought = true;
        const r = this.rollDice();
        const A = enc.armyA;
        const winner = r.total > enc.target ? A : 1 - A;
        enc.roll = { ...r, target: enc.target, winner };
        r.rolls.forEach((x, i) => this.log(`Roll ${i + 1}: ${x.join(' + ')} = ${sum(x)}${sum(x) === enc.target ? ' (tie — reroll)' : ''} vs target ${enc.target}.`));
        this.award(winner, true);
        const enctype = enc.cards.encounter;
        const loser = 1 - winner;
        if ((enctype === 'Capture' || enctype === 'Deathmatch') && enc.sides[loser].deployed.length) {
          enc.consequence = { type: enctype, options: enc.sides[loser].deployed.slice() };
          this.s.phase = 'consequence';
          enc.pendingOutcome = `${this.player(winner).name} win${winner === 0 ? '' : 's'} the battle!`;
          return;
        }
        return this.endEncounter(winner, `${this.player(winner).name} win${winner === 0 ? '' : 's'} the battle!`);
      }
      if (!f[0] && !f[1]) {
        const pot = enc.pot;
        enc.pot = 0;
        return this.endEncounter(null, `Both retreat. The pot of ${pot} is discarded.`);
      }
      const w = f[0] ? 0 : 1;
      this.award(w, false);
      return this.endEncounter(w, `${this.player(1 - w).name} retreat${1 - w === 0 ? '' : 's'}. ${this.player(w).name} win${w === 0 ? '' : 's'}.`);
    }

    award(w, bothFought) {
      const enc = this.s.enc;
      const pl = this.player(w);
      const lo = this.player(1 - w);
      const reward = enc.cards.reward;
      const pot = enc.pot;
      pl.vp += 1;
      pl.supplies += reward + pot;
      enc.pot = 0;
      enc.winner = w;
      this.log(`${pl.name} gain${w === 0 ? '' : 's'} 1 VP, ${reward} reward + ${pot} pot supplies.`, { kind: 'win' });
      if (!bothFought) return;
      const t = enc.cards.encounter;
      if (t === 'Hunt') {
        pl.supplies += this.cfg.huntBonusSupplies;
        this.log(`Hunt: ${pl.name} gain${w === 0 ? '' : 's'} ${this.cfg.huntBonusSupplies} extra supplies.`, { kind: 'win' });
      } else if (t === 'Raid') {
        const n = Math.min(this.cfg.raidStealSupplies, lo.supplies);
        lo.supplies -= n; pl.supplies += n;
        this.log(`Raid: ${pl.name} steal${w === 0 ? '' : 's'} ${n} supplies from ${lo.name}.`, { kind: 'win' });
      }
    }

    resolveConsequence(x) {
      const enc = this.s.enc;
      const w = enc.winner, l = 1 - w;
      const u = x.target;
      const m = this.mon(u);
      const d = this.def(u);
      const lo = this.player(l), wi = this.player(w);
      if (enc.consequence.type === 'Capture') {
        lo.roster = lo.roster.filter((r) => r !== u);
        wi.roster.push(u);
        m.owner = w; m.captured = true; m.revealed = true;
        enc.consequence.result = `${wi.name} capture${w === 0 ? '' : 's'} ${d.name}!`;
      } else {
        const regen = d.abilities.some((a) => ABILITIES[a].regenerate) && !(enc.effects && enc.effects.suppressed[u]);
        if (regen && lo.supplies >= this.cfg.regenerateCost) {
          lo.supplies -= this.cfg.regenerateCost;
          enc.consequence.result = `${d.name} is struck down… and rises from the ashes (Regenerate, −${this.cfg.regenerateCost} supplies).`;
        } else {
          lo.roster = lo.roster.filter((r) => r !== u);
          lo.grave.push(u);
          m.alive = false;
          enc.consequence.result = `${wi.name} eliminate${w === 0 ? '' : 's'} ${d.name}${regen ? ' (not enough supplies to Regenerate)' : ''}.`;
        }
      }
      enc.consequence.target = u;
      this.log(enc.consequence.result, { kind: 'win' });
      this.endEncounter(w, enc.pendingOutcome);
    }

    endEncounter(winner, outcome) {
      const s = this.s;
      const enc = s.enc;
      enc.winner = winner;
      enc.outcome = outcome;
      this.log(outcome, { kind: winner == null ? 'system' : 'win' });
      for (const k of Object.keys(enc.cards)) s.decks[k].discard.push(enc.cards[k]);
      for (const pl of s.players) { s.decks.tactics.discard.push(...pl.hand); pl.hand = []; }
      s.history.push({
        round: s.round, winner, outcome, terrain: enc.cards.terrain, encounter: enc.shown.encounter ? enc.cards.encounter : '?',
        reward: enc.cards.reward, bothFought: enc.bothFought,
        consequence: enc.consequence && enc.consequence.result,
      });
      s.phase = 'encounterEnd';
      this.checkElimination();
    }

    checkElimination() {
      const s = this.s;
      const dead = [0, 1].filter((p) => this.player(p).roster.length === 0);
      if (!dead.length) return false;
      if (dead.length === 2) this.finish('Both bestiaries have been wiped out.');
      else {
        s.winner = 1 - dead[0];
        s.endReason = `${this.player(dead[0]).name} ha${dead[0] === 0 ? 've' : 's'} no surviving monsters.`;
        s.phase = 'gameOver';
        this.log(`Game over: ${s.endReason}`, { kind: 'header' });
      }
      return true;
    }

    // Called by the UI after it has shown the encounter result.
    advance() {
      const s = this.s;
      if (s.phase === 'encounterEnd') {
        if (this.cfg.upkeepAfterRounds.includes(s.round)) return this.startUpkeep();
        return this.nextRound();
      }
      if (s.phase === 'upkeepDone') return this.nextRound();
    }

    upkeepCost(p) { return sum(this.player(p).roster.map((u) => this.def(u).upkeep)); }

    startUpkeep() {
      const s = this.s;
      this.log(`— Upkeep after round ${s.round} —`, { kind: 'header' });
      if (s.enc) s.enc.inCamp = true; // monsters have returned to camp
      const forage = [0, 0];
      for (const p of [0, 1]) {
        const pl = this.player(p);
        for (const u of pl.roster) {
          if (this.def(u).abilities.some((a) => ABILITIES[a].forage)) {
            pl.supplies += this.cfg.forageYield;
            forage[p] += this.cfg.forageYield;
            if (!this.mon(u).revealed) {
              this.mon(u).revealed = true;
              this.log(`${this.poss(p)} ${this.def(u).name} forages and is revealed.`, { kind: 'reveal' });
            }
          }
        }
        if (forage[p]) this.log(`${pl.name} forage${p === 0 ? '' : 's'} ${forage[p]} suppl${forage[p] === 1 ? 'y' : 'ies'}.`);
      }
      const short = [0, 1].filter((p) => this.upkeepCost(p) > this.player(p).supplies);
      s.upkeep = { short, forage, results: [null, null] };
      s.phase = 'upkeep';
      if (!short.length) this.resolveUpkeep({});
      else this.fillAI();
    }

    resolveUpkeep(px) {
      const s = this.s;
      for (const p of [0, 1]) {
        const pl = this.player(p);
        const feed = s.upkeep.short.includes(p) ? px[p].feed : pl.roster.slice();
        const cost = sum(feed.map((u) => this.def(u).upkeep));
        pl.supplies -= cost;
        const starved = pl.roster.filter((u) => !feed.includes(u));
        for (const u of starved) {
          this.mon(u).alive = false;
          pl.grave.push(u);
        }
        pl.roster = pl.roster.filter((u) => feed.includes(u));
        s.upkeep.results[p] = { cost, starved };
        this.log(`${pl.name} pay${p === 0 ? '' : 's'} ${cost} upkeep (${pl.supplies} left).`);
        if (starved.length) {
          const names = starved.map((u) => (this.mon(u).revealed || s.mode === 'draft' || p === 0 ? this.def(u).name : 'a hidden monster'));
          this.log(`${pl.name} could not feed ${names.join(', ')} — starved.`, { kind: 'loss' });
        }
      }
      s.phase = 'upkeepDone';
      if (this.checkElimination()) return;
      if (s.round >= this.cfg.rounds) this.finish('All encounters complete.');
    }

    nextRound() {
      const s = this.s;
      if (s.round >= this.cfg.rounds) return this.finish('All encounters complete.');
      s.round += 1;
      this.beginEncounter();
    }

    finish(reason) {
      const s = this.s;
      const [a, b] = s.players;
      const alive = [a.roster.length > 0, b.roster.length > 0];
      let w;
      let why;
      if (alive[0] !== alive[1]) { w = alive[0] ? 0 : 1; why = 'only survivor'; }
      else if (a.vp !== b.vp) { w = a.vp > b.vp ? 0 : 1; why = 'most victory points'; }
      else if (a.roster.length !== b.roster.length) { w = a.roster.length > b.roster.length ? 0 : 1; why = 'tiebreak: most surviving monsters'; }
      else if (a.supplies !== b.supplies) { w = a.supplies > b.supplies ? 0 : 1; why = 'tiebreak: most supplies'; }
      else { w = 'draw'; why = 'complete tie'; }
      s.winner = w;
      s.endReason = `${reason} ${w === 'draw' ? 'The match is a draw' : this.player(w).name + (w === 0 ? ' win' : ' wins')} (${why}).`;
      s.phase = 'gameOver';
      this.log(`Game over: ${s.endReason}`, { kind: 'header' });
    }

    // ------------------------------------------------------------ views
    /*
     * Everything player p is allowed to know. The AI reads ONLY this.
     * Opponent monsters that are not permanently revealed appear without
     * identity (def: null).
     */
    viewFor(p) {
      const s = this.s;
      const o = 1 - p;
      const enc = s.enc;
      const me = this.player(p), op = this.player(o);
      const pub = (u) => {
        const m = this.mon(u);
        return { uid: u, defId: m.revealed ? m.defId : null, revealed: m.revealed };
      };
      const view = {
        me: p, opp: o, mode: s.mode, round: s.round, rounds: this.cfg.rounds, phase: s.phase, cfg: this.cfg,
        self: {
          supplies: me.supplies, vp: me.vp,
          roster: me.roster.map((u) => ({ uid: u, defId: this.mon(u).defId, revealed: this.mon(u).revealed })),
          hand: me.hand.map((c) => ({ ...c })),
          upkeep: this.upkeepCost(p),
        },
        opponent: {
          supplies: op.supplies, vp: op.vp,
          rosterCount: op.roster.length,
          roster: op.roster.map(pub),
          // Draft identities are public; constructed rosters are not.
          knownDefs: s.mode === 'draft' ? op.roster.map((u) => this.mon(u).defId) : op.roster.filter((u) => this.mon(u).revealed).map((u) => this.mon(u).defId),
          handSize: op.hand.length,
        },
        history: s.history.slice(),
      };
      if (s.phase === 'draft') {
        view.draft = {
          available: this.draftAvailable(p).map((u) => ({ uid: u, defId: this.mon(u).defId })),
          myPicks: me.roster.map((u) => this.mon(u).defId),
          oppPicks: op.roster.map((u) => this.mon(u).defId),
          picksLeft: s.draft.order.slice(s.draft.pick).filter((x) => x === p).length,
        };
      }
      if (enc) {
        const cards = {};
        for (const k of Object.keys(enc.cards)) if (enc.shown[k]) cards[k] = enc.cards[k];
        const ms = enc.sides[p], os = enc.sides[o];
        view.enc = {
          cards, pot: enc.pot, armyA: enc.armyA,
          mine: { deployed: ms.deployed.slice(), withdrawn: ms.withdrawn.slice(), alloc: { ...ms.alloc }, available: this.available(p) },
          theirs: {
            deployed: os.deployed.map(pub),
            withdrawnCount: os.withdrawn.length,
            alloc: Object.fromEntries(os.deployed.map((u) => [u, os.alloc[u] || 0])),
            committed: os.committed,
          },
          calc: s.phase === 'decision' || s.phase === 'tactics' ? enc.calc : null,
          probMine: s.phase === 'decision' ? this.winProbability(p) : null,
          effects: s.phase === 'decision' ? enc.effects : null,
          oppTactic: s.phase === 'decision' ? os.tactic : null,
          winner: enc.winner,
          consequence: enc.consequence ? { ...enc.consequence } : null,
        };
      }
      if (s.phase === 'upkeep') view.upkeep = { short: s.upkeep.short.includes(p) };
      // At the tactical showdown every active monster, allocation and the
      // environment are public, so a what-if simulator leaks nothing hidden.
      if (s.phase === 'tactics') {
        view.simulate = (plays) => {
          const fx = this.resolveTactics(plays.map((x) => x || {}));
          return this.computeArmies(fx);
        };
      }
      return view;
    }
  }

  function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

  const ENGINE = { Game, mulberry32, shuffle, winProbabilityA, combatTarget, diceDistribution, envModifiers, clamp, sum };
  Object.assign(OAK, ENGINE);
  if (typeof module !== 'undefined') module.exports = ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
