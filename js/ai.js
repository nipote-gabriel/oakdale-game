/*
 * Oakdale Bestiary — AI opponent.
 *
 * The AI only ever receives `view` objects from Game.viewFor(), which hide the
 * identities of unrevealed opposing monsters, the opponent's hand and the
 * opponent's simultaneous choices. Hidden monsters are estimated from the
 * public candidate pool (draft identities, or the whole bestiary in
 * constructed mode minus what has already been seen).
 */
(function (root) {
  if (typeof module !== 'undefined' && !(root.OAK && root.OAK.Game)) require('./engine.js');
  const OAK = root.OAK;
  const { MONSTERS, ABILITIES, TACTICS, SIZE_RANK, envModifiers, winProbabilityA, clamp, sum } = OAK;

  const PERSONALITIES = {
    aggressive:   { label: 'Aggressive',   commit: 1.35, withdrawAt: 0.14, risk: 0.6, bluff: 0.12, reserve: 0, noise: 0.6, fightBias: 2.5 },
    conservative: { label: 'Conservative', commit: 0.7,  withdrawAt: 0.3,  risk: 1.7, bluff: 0.03, reserve: 3, noise: 0.4, fightBias: -1.5 },
    deceptive:    { label: 'Deceptive',    commit: 1.0,  withdrawAt: 0.22, risk: 1.0, bluff: 0.35, reserve: 1, noise: 1.4, fightBias: 0 },
  };

  const D = (id) => MONSTERS[id];
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

  // ------------------------------------------------------------- estimates
  function envStrength(def, env, opts = {}) {
    return def.strength + sum(envModifiers(def, env, { expectUnknown: true, adapt: def.abilities.includes('Adapt'), harden: opts.harden }).map((x) => x.value));
  }

  // Candidate identities for one hidden opposing monster.
  function hiddenCandidates(view) {
    const op = view.opponent;
    const revealedDefs = op.roster.filter((m) => m.defId).map((m) => m.defId);
    if (view.mode === 'draft') {
      const pool = op.knownDefs.slice();
      for (const d of revealedDefs) { const i = pool.indexOf(d); if (i >= 0) pool.splice(i, 1); }
      return pool.length ? pool : Object.keys(MONSTERS);
    }
    // Constructed rosters are distinct designs: exclude what we've seen.
    const seen = new Set(revealedDefs.concat(op.knownDefs));
    const pool = Object.keys(MONSTERS).filter((d) => !seen.has(d));
    return pool.length ? pool : Object.keys(MONSTERS);
  }

  // Expected strength of a hidden opposing monster in this environment.
  // Opponents tend to deploy monsters that suit the terrain, so blend mean & max.
  function hiddenEstimate(view, env) {
    const c = hiddenCandidates(view);
    const vals = c.map((d) => envStrength(D(d), env) + (D(d).abilities.includes('Ambush') ? 1 : 0) + 0.3);
    const mean = sum(vals) / vals.length;
    const max = Math.max(...vals);
    return 0.55 * mean + 0.45 * max;
  }

  /*
   * Estimate an army's strength. `mine` = array of {defId, alloc, hidden}
   * `foes` = array of {defId|null, alloc}.
   */
  function estimateArmy(mine, foes, env) {
    let total = 0;
    const swarmers = mine.filter((m) => D(m.defId).abilities.includes('Swarm')).length;
    for (const m of mine) {
      const d = D(m.defId);
      let v = envStrength(d, env) + (m.alloc || 0);
      for (const ab of d.abilities) {
        if (ab === 'Ambush' && m.hidden) v += 1;
        if (ab === 'Last Stand' && mine.length === 1) v += 2;
        if (ab === 'Swarm' && swarmers >= 2) v += 1;
        if (ab === 'Counter' && foes.some((f) => (f.alloc || 0) > 0)) v += 1;
        if (ab === 'Predator') {
          if (foes.some((f) => f.defId && SIZE_RANK[D(f.defId).size] < SIZE_RANK[d.size])) v += 1;
          else if (foes.some((f) => !f.defId) && d.size !== 'Small') v += 0.5;
        }
      }
      total += Math.max(0, v);
    }
    return total;
  }

  function oppArmyEstimate(view, env, myDefs) {
    const th = view.enc.theirs;
    let total = 0;
    const known = th.deployed.filter((m) => m.defId).map((m) => ({ defId: m.defId, alloc: th.alloc[m.uid] || 0 }));
    total += estimateArmy(known, myDefs.map((d) => ({ defId: d, alloc: 0 })), env);
    const hidden = th.deployed.filter((m) => !m.defId);
    const he = hiddenEstimate(view, env);
    for (const m of hidden) total += he + (th.alloc[m.uid] || 0);
    // Heavy commitments hint at strength (or a bluff). Read them a little.
    total += Math.max(0, th.committed - 2) * 0.3;
    return total;
  }

  function probMine(view, mine, opp) {
    const cfg = view.cfg;
    const a = view.enc.armyA === view.me;
    // Use continuous strengths: interpolate between integer targets.
    const diff = mine - opp;
    const lo = Math.floor(diff), fr = diff - lo;
    const pAt = (d) => winProbabilityA(d, 0, cfg);
    const p = pAt(lo) * (1 - fr) + pAt(lo + 1) * fr;
    return a ? p : p; // symmetric: P(A wins | A-B = d) = P(B wins | B-A = d)
  }

  function vpValue(view) {
    const lead = view.self.vp - view.opponent.vp;
    const left = view.rounds - view.round + 1;
    let v = 6;
    if (left <= 2 && lead <= 0) v += 3;   // must win now
    if (left <= 2 && lead >= left) v -= 3; // protect the lead
    return v;
  }

  function monsterValue(defId) {
    const d = D(defId);
    return d.overall + d.strength * 0.5 - d.upkeep;
  }

  function reserveNeeded(view, P) {
    const forage = view.self.roster.filter((m) => D(m.defId).abilities.includes('Forage')).length;
    const nextUpkeepSoon = view.cfg.upkeepAfterRounds.includes(view.round);
    const need = view.self.upkeep - forage + P.reserve;
    return nextUpkeepSoon ? need : need - 2;
  }

  function myEntries(view, uids, extraAlloc = {}) {
    const mine = view.enc.mine;
    const roster = Object.fromEntries(view.self.roster.map((m) => [m.uid, m]));
    return uids.map((u) => ({ uid: u, defId: roster[u].defId, alloc: (mine.alloc[u] || 0) + (extraAlloc[u] || 0), hidden: !roster[u].revealed }));
  }

  // Spread n supplies over uids (strongest first), round robin.
  function spread(n, uids) {
    const alloc = {};
    for (let i = 0; i < n && uids.length; i++) {
      const u = uids[i % uids.length];
      alloc[u] = (alloc[u] || 0) + 1;
    }
    return alloc;
  }

  // ---------------------------------------------------------------- phases
  function deploy(view, P, rng) {
    const env = view.enc.cards;
    const avail = view.enc.mine.available;
    if (!avail.length) return { deploy: [], _debug: 'no monsters available' };
    const rosterById = Object.fromEntries(view.self.roster.map((m) => [m.uid, m]));
    const scored = avail.map((u) => {
      const d = D(rosterById[u].defId);
      let s = envStrength(d, env) + (d.abilities.includes('Ambush') && !rosterById[u].revealed ? 0.8 : 0);
      s += (rng() - 0.5) * P.noise;
      return { u, s, d };
    }).sort((a, b) => b.s - a.s);
    let chosen;
    let note;
    if (rng() < P.bluff && scored.length >= 2) {
      // Bluff: send out a weak, unknown monster and keep the strong ones home.
      const hidden = scored.filter((x) => !rosterById[x.u].revealed);
      const weak = (hidden.length ? hidden : scored).slice(-1)[0];
      chosen = [weak.u];
      if (rng() < 0.5 && scored[0].u !== weak.u) chosen.push(scored[0].u);
      note = 'bluff deployment';
    } else {
      chosen = [scored[0].u];
      const second = scored[1];
      // Swarm pairs, or a decent second monster, join in. Keep one in reserve to reinforce.
      const swarmPair = second && scored[0].d.abilities.includes('Swarm') && second.d.abilities.includes('Swarm');
      const reserveLeft = scored.length - 2 >= 1;
      if (second && (swarmPair || (second.s >= 2.8 && (reserveLeft || P.commit > 1.2)) || P.commit > 1.2 && second.s >= 1.5)) chosen.push(second.u);
      // Last Stand prefers to fight alone.
      if (chosen.length === 2 && scored[0].d.abilities.includes('Last Stand') && !swarmPair && scored[1].s < 3.5) chosen = [scored[0].u];
      note = `best fit ${scored.slice(0, 3).map((x) => x.d.name + ' ' + x.s.toFixed(1)).join(', ')}`;
    }
    return { deploy: chosen, _debug: `deploy ${chosen.length} (${note})` };
  }

  function commitAmount(view, P, rng, p, max, budget) {
    let n;
    if (p >= 0.72) n = max;
    else if (p >= 0.55) n = Math.ceil(max * 0.66);
    else if (p >= 0.42) n = Math.round(max * 0.33);
    else n = 0;
    n = Math.round(n * P.commit + (rng() - 0.5) * P.noise * 0.6);
    let bluffed = false;
    if (p < 0.45 && rng() < P.bluff) { n = max; bluffed = true; }
    n = clamp(n, 0, Math.min(max, view.self.supplies, Math.max(0, budget)));
    return { n, bluffed };
  }

  function stakes(view, P, rng) {
    const env = view.enc.cards;
    const dep = view.enc.mine.deployed;
    const mine = myEntries(view, dep);
    const opp = oppArmyEstimate(view, env, mine.map((m) => m.defId));
    const my = estimateArmy(mine, view.enc.theirs.deployed.map((m) => ({ defId: m.defId, alloc: 0 })), env);
    const p = probMine(view, my, opp);
    const budget = view.self.supplies - reserveNeeded(view, P);
    const { n, bluffed } = commitAmount(view, P, rng, p, view.cfg.stakesMaxCommit, budget);
    const order = mine.slice().sort((a, b) => envStrength(D(b.defId), env) - envStrength(D(a.defId), env)).map((m) => m.uid);
    return { alloc: spread(n, order), _debug: `est ${my.toFixed(1)} vs ${opp.toFixed(1)}, P≈${(p * 100).toFixed(0)}%, budget ${budget}, commit ${n}${bluffed ? ' (bluff)' : ''}` };
  }

  function subsets(arr) {
    const out = [];
    for (let mask = 0; mask < 1 << arr.length; mask++) out.push(arr.filter((_, i) => mask & (1 << i)));
    return out;
  }

  function consequenceStakes(view, myUids) {
    const t = view.enc.cards.encounter;
    const lose = myUids.length ? Math.max(...myUids.map((u) => monsterValue(view.self.roster.find((m) => m.uid === u).defId))) : 0;
    const lastOne = view.self.roster.length <= 1;
    if (t === 'Capture') return { gain: 7, loss: lastOne ? 60 : lose * 1.6 };
    if (t === 'Deathmatch') return { gain: 5, loss: lastOne ? 60 : lose };
    if (t === 'Hunt') return { gain: view.cfg.huntBonusSupplies, loss: view.cfg.huntBonusSupplies };
    if (t === 'Raid') return { gain: Math.min(2, view.opponent.supplies), loss: Math.min(2, view.self.supplies) };
    return { gain: 0, loss: 0 };
  }

  function reinforce(view, P, rng) {
    const env = view.enc.cards;
    const dep = view.enc.mine.deployed;
    const avail = view.enc.mine.available;
    const max = view.cfg.maxDeployed;
    const W = vpValue(view) + view.enc.cards.reward + view.enc.pot;
    const foesPub = view.enc.theirs.deployed.map((m) => ({ defId: m.defId, alloc: view.enc.theirs.alloc[m.uid] || 0 }));
    let best = null;
    for (const keep of subsets(dep)) {
      const withdraw = dep.filter((u) => !keep.includes(u));
      for (const r of [null, ...avail]) {
        const act = r ? keep.concat([r]) : keep;
        if (!act.length || act.length > max) continue;
        const mine = myEntries(view, act);
        const my = estimateArmy(mine, foesPub, env);
        const opp = oppArmyEstimate(view, env, mine.map((m) => m.defId));
        const p = probMine(view, my, opp);
        const cs = consequenceStakes(view, act);
        // Exposure: deploying more monsters reveals them and risks consequences.
        const exposure = (r ? 0.6 : 0) + cs.loss * (1 - p) * 0.35 * P.risk;
        // Supplies on withdrawn monsters are wasted strength.
        const wasted = sum(withdraw.map((u) => view.enc.mine.alloc[u] || 0)) * 0.5;
        const score = p * W - (1 - p) * W * 0.5 - exposure - wasted + (rng() - 0.5) * P.noise;
        if (!best || score > best.score) best = { score, withdraw, reinforce: r, act, p, my, opp };
      }
    }
    // Option: withdraw everything and concede (cuts losses vs. capture/deathmatch).
    const concede = -W * 0.5 - 0.5;
    let concedeNow = best.p < P.withdrawAt && concede > best.score && rng() > P.bluff;
    if (best.p < P.withdrawAt * 0.7 && rng() > P.bluff) concedeNow = true;
    if (concedeNow) return { withdraw: dep.slice(), reinforce: null, alloc: {}, _debug: `concede: best P≈${(best.p * 100).toFixed(0)}%` };
    const budget = view.self.supplies - reserveNeeded(view, P);
    const { n, bluffed } = commitAmount(view, P, rng, best.p, view.cfg.reinforceMaxCommit, budget);
    const alloc = spread(n, best.act);
    return {
      withdraw: best.withdraw, reinforce: best.reinforce, alloc,
      _debug: `keep ${best.act.length}${best.reinforce ? ' (+reinforce)' : ''}, est ${best.my.toFixed(1)} vs ${best.opp.toFixed(1)}, P≈${(best.p * 100).toFixed(0)}%, add ${n}${bluffed ? ' (bluff)' : ''}`,
    };
  }

  function tactics(view, P, rng) {
    const me = view.me, op = view.opp;
    const myAct = view.enc.mine.deployed;
    const theirAct = view.enc.theirs.deployed.map((m) => m.uid);
    const rosterById = Object.fromEntries(view.self.roster.map((m) => [m.uid, m]));
    const confusers = myAct.filter((u) => D(rosterById[u].defId).abilities.includes('Confuse'));
    // My options: card × target × confuse assignment.
    const cardOpts = [{ card: null, target: null }];
    for (const c of view.self.hand) {
      const t = TACTICS[c.id];
      if (t.target === 'ally') myAct.forEach((u) => cardOpts.push({ card: c, target: u }));
      else if (t.target === 'enemy') theirAct.forEach((u) => cardOpts.push({ card: c, target: u }));
      else cardOpts.push({ card: c, target: null });
    }
    let confOpts = [{}];
    for (const src of confusers) {
      const next = [];
      for (const co of confOpts) for (const tgt of theirAct) next.push({ ...co, [src]: tgt });
      confOpts = next;
    }
    // Opponent model: plays one of each tactic type (best target for them) or nothing.
    const oppOpts = [{ w: 0.2, play: {} }];
    for (const id of Object.keys(TACTICS)) {
      const t = TACTICS[id];
      const targets = t.target === 'ally' ? theirAct : t.target === 'enemy' ? myAct : [null];
      oppOpts.push({ w: 0.8 / Object.keys(TACTICS).length, id, targets });
    }
    const pFor = (calc) => {
      const A = view.enc.armyA;
      const pa = winProbabilityA(calc[A].total, calc[1 - A].total, view.cfg);
      return A === me ? pa : 1 - pa;
    };
    const sim = (mine, theirs) => {
      const plays = [];
      plays[me] = mine; plays[op] = theirs;
      return pFor(view.simulate(plays));
    };
    let best = null;
    for (const co of cardOpts) {
      for (const cf of confOpts) {
        const mine = { card: co.card, target: co.target, confuse: cf };
        let ev = 0;
        for (const o of oppOpts) {
          if (!o.id) { ev += o.w * sim(mine, {}); continue; }
          // Opponent picks the target that is worst for us.
          let worst = 1;
          for (const tg of o.targets) worst = Math.min(worst, sim(mine, { card: { id: o.id, cid: 'x' }, target: tg }));
          ev += o.w * worst;
        }
        const score = ev + (rng() - 0.5) * 0.02 * P.noise;
        if (!best || score > best.score) best = { score, ev, mine };
      }
    }
    const m = best.mine;
    return {
      card: m.card ? m.card.cid : null, target: m.target, confuse: m.confuse,
      _debug: `tactic ${m.card ? TACTICS[m.card.id].name : 'none'}, expected P≈${(best.ev * 100).toFixed(0)}%`,
    };
  }

  function decision(view, P, rng) {
    const p = view.enc.probMine;
    const W = vpValue(view) + view.enc.cards.reward + view.enc.pot;
    const cs = consequenceStakes(view, view.enc.mine.deployed);
    // Guess how likely the opponent is to fight: confident opponents fight.
    const q = clamp(0.35 + (1 - p) * 0.75, 0.25, 0.97);
    const lossFight = W + cs.loss * P.risk;
    const gainFight = W + cs.gain;
    const evFight = q * (p * gainFight - (1 - p) * lossFight) + (1 - q) * W + P.fightBias * 0.3;
    const evRetreat = q * -W;
    let choice = evFight >= evRetreat ? 'fight' : 'retreat';
    // Deceptive players occasionally call a bluff or fold a winner to stay unreadable.
    if (P.bluff > 0.3 && Math.abs(evFight - evRetreat) < 1.5 && rng() < 0.3) choice = choice === 'fight' ? 'retreat' : 'fight';
    return { choice, _debug: `P=${(p * 100).toFixed(1)}%, EV fight ${evFight.toFixed(1)} vs retreat ${evRetreat.toFixed(1)}` };
  }

  function consequence(view, P, rng) {
    const opts = view.enc.consequence.options;
    const type = view.enc.consequence.type;
    const byUid = Object.fromEntries(view.enc.theirs.deployed.map((m) => [m.uid, m]));
    const score = (u) => {
      const d = D(byUid[u].defId);
      let s = monsterValue(d.id);
      if (type === 'Capture') s -= d.upkeep * (view.self.supplies < view.self.upkeep + 3 ? 2 : 0.5);
      if (type === 'Deathmatch' && d.abilities.includes('Regenerate') && view.opponent.supplies >= view.cfg.regenerateCost) s -= 6;
      return s;
    };
    const target = opts.slice().sort((a, b) => score(b) - score(a))[0];
    return { target, _debug: `${type}: chose ${D(byUid[target].defId).name}` };
  }

  function upkeep(view, P, rng) {
    const roster = view.self.roster;
    let best = { v: -1, feed: [] };
    for (const set of subsets(roster)) {
      const cost = sum(set.map((m) => D(m.defId).upkeep));
      if (cost > view.self.supplies) continue;
      const v = sum(set.map((m) => monsterValue(m.defId) + 4));
      if (v > best.v) best = { v, feed: set.map((m) => m.uid) };
    }
    return { feed: best.feed, _debug: `feed ${best.feed.length}/${roster.length}` };
  }

  function draftPick(view, P, rng) {
    const avail = view.draft.available;
    const myDefs = view.draft.myPicks.map(D);
    const terrains = ['Forest', 'Desert', 'Plains'];
    const score = (defId) => {
      const d = D(defId);
      let s = d.strength * 1.4 + d.overall * 0.3;
      s -= d.upkeep * (P.reserve > 1 ? 1.6 : 0.8);
      // Terrain coverage
      const cover = terrains.filter((t) => myDefs.some((m) => m.favored === t)).length;
      if (!myDefs.some((m) => m.favored === d.favored)) s += 1.2;
      if (cover < 2 && myDefs.some((m) => m.favored === d.favored)) s -= 0.4;
      if (d.abilities.includes('Swarm') && myDefs.some((m) => m.abilities.includes('Swarm'))) s += 2;
      if (d.abilities.includes('Forage')) s += P.reserve > 1 ? 1.5 : 0.6;
      if (P.bluff > 0.3 && (d.abilities.includes('Ambush') || d.abilities.includes('Confuse'))) s += 1;
      // Deny the opponent a strong pick it lacks
      if (!view.draft.oppPicks.includes(defId) && d.overall >= 8) s += 0.5;
      return s + (rng() - 0.5) * P.noise;
    };
    const seen = new Set();
    let best = null;
    for (const a of avail) {
      if (seen.has(a.defId)) continue;
      seen.add(a.defId);
      const s = score(a.defId);
      if (!best || s > best.s) best = { s, uid: a.uid, defId: a.defId };
    }
    return { uid: best.uid, _debug: `draft ${D(best.defId).name} (${best.s.toFixed(1)})` };
  }

  function buildRoster(personality, cfg, rng) {
    const P = PERSONALITIES[personality] || PERSONALITIES.deceptive;
    const ids = Object.keys(MONSTERS);
    const combos = [];
    const rec = (start, chosen) => {
      if (chosen.length === cfg.rosterSize) {
        const total = sum(chosen.map((d) => D(d).overall));
        if (total <= cfg.overallRatingCap) combos.push(chosen.slice());
        return;
      }
      for (let i = start; i < ids.length; i++) { chosen.push(ids[i]); rec(i + 1, chosen); chosen.pop(); }
    };
    rec(0, []);
    const terrains = ['Forest', 'Desert', 'Plains'];
    const score = (c) => {
      const ds = c.map(D);
      let s = sum(ds.map((d) => d.strength)) * 1.2;
      s -= sum(ds.map((d) => d.upkeep)) * (P.reserve > 1 ? 1.5 : 0.7);
      s += terrains.filter((t) => ds.filter((d) => d.favored === t).length >= 1).length * 1.5;
      if (ds.filter((d) => d.abilities.includes('Swarm')).length >= 2) s += 2;
      s += ds.filter((d) => d.abilities.includes('Forage')).length * (P.reserve > 1 ? 1.2 : 0.4);
      if (P.bluff > 0.3) s += ds.filter((d) => d.abilities.includes('Ambush') || d.abilities.includes('Confuse')).length * 0.8;
      return s + rng() * 2.5;
    };
    combos.sort((a, b) => score(b) - score(a));
    return combos[0];
  }

  const HANDLERS = { deploy, stakes, reinforce, tactics, decision, consequence, upkeep, draft: draftPick };

  function decide(phase, view, personality, rng) {
    const P = PERSONALITIES[personality] || PERSONALITIES.deceptive;
    const h = HANDLERS[phase];
    if (!h) throw new Error('AI has no handler for ' + phase);
    return h(view, P, rng);
  }

  const AI = { decide, buildRoster, PERSONALITIES, estimateArmy, hiddenEstimate };
  OAK.AI = AI;
  if (typeof module !== 'undefined') module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);
