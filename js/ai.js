/*
 * Cypher of Kingdoms — rival kingdom AI.
 * Reads only Game.viewFor(): its own creatures, the gem, the battlefield,
 * the pot, and public facts about rivals (mana, gems, which powers are still
 * alive, lands seen at past showdowns, their wagers). It never sees another
 * kingdom's active creature; it simulates the possibilities instead.
 */
(function (root) {
  if (typeof module !== 'undefined' && !(root.OAK && root.OAK.Game)) require('./engine.js');
  const OAK = root.OAK;
  const { chances, target, resolveShowdown, LAND_NAMES } = OAK;

  const PERSONALITIES = {
    bold:    { label: 'Bold',    join: 0.75, raiseAt: 0.45, bluff: 0.12, risk: 0.6, noise: 0.15 },
    wary:    { label: 'Wary',    join: 0.35, raiseAt: 0.62, bluff: 0.03, risk: 1.4, noise: 0.1 },
    cunning: { label: 'Cunning', join: 0.55, raiseAt: 0.52, bluff: 0.3,  risk: 1.0, noise: 0.35 },
  };

  const creatureWorth = (power) => 1 + power / 3;

  // How much the current gem is worth to this kingdom, in mana.
  function gemWorth(view) {
    const g = view.gem, cfg = view.cfg;
    const need = Math.max(0, cfg.gemGoal - view.points[g.suit]);
    const value = g.value == null ? 3 : g.value;
    const useful = Math.min(need, value);
    const restDone = Object.keys(view.points).every((s) => s === g.suit || view.points[s] >= cfg.gemGoal);
    let w = useful * 3 + 0.5;
    if (useful && restDone && view.points[g.suit] + value >= cfg.gemGoal) w += 60;
    // Deny a rival who is close to finishing.
    for (const o of view.others) {
      if (o.out) continue;
      const theirNeed = cfg.gemGoal - o.points[g.suit];
      const close = Object.values(o.points).reduce((s, v) => s + Math.min(cfg.gemGoal, v), 0) >= 4 * cfg.gemGoal - 5;
      if (theirNeed > 0 && close) w += 5;
    }
    return w;
  }

  function optin(view, P, rng) {
    const cfg = view.cfg;
    if (view.mana < cfg.optIn) return { join: false };
    const w = gemWorth(view);
    const poor = view.mana <= 4;
    let join = w >= 6 || (w >= 3 && rng() < P.join + 0.2) || (view.pot >= 8 && rng() < P.join) || rng() < P.join * 0.35;
    if (poor && w < 6) join = rng() < 0.15;
    return { join };
  }

  function activate(view, P, rng) {
    const cfg = view.cfg;
    const danger = 0.08 * Math.max(1, view.playing.length - 1);
    let best = null;
    for (const c of view.hand) {
      const ch = chances(c.power, 1, cfg);
      // Keep at least a couple of strong creatures in reserve when few remain.
      const reserve = view.hand.length <= 3 && c.power >= 9 ? 0.2 : 0;
      const score = ch.hit + ch.kill * 2.2 - danger * P.risk * creatureWorth(c.power) - reserve + (rng() - 0.5) * P.noise * 2;
      if (!best || score > best.score) best = { score, id: c.id };
    }
    return { creature: best.id };
  }

  // Monte Carlo estimate of staying in until the showdown.
  function simulate(view, P, rng, n = 160) {
    const cfg = view.cfg;
    const me = view.creature;
    const rivals = view.others.filter((o) => view.playing.includes(o.id));
    const pool = view.deckMix.slice();
    for (const c of view.board) {
      const i = pool.findIndex((x) => x.kind === c.kind && x.land === c.land && x.n === c.n);
      if (i >= 0) pool.splice(i, 1);
    }
    let ev = 0, gain = 0;
    const gw = gemWorth(view);
    for (let k = 0; k < n; k++) {
      const board = view.board.slice();
      for (let i = 0; i < view.cardsToCome; i++) board.push(pool[Math.floor(rng() * pool.length)]);
      const entries = [{ p: view.me, power: me.power, land: me.land }];
      for (const o of rivals) {
        // Rivals that bid are assumed to hold stronger creatures.
        const eager = /bid|raise/.test(o.last) ? 2 : 1;
        const weights = o.alive.map((c) => 1 + (c.power / 4) * eager);
        let x = rng() * weights.reduce((a, b) => a + b, 0), pick = o.alive[0];
        for (let i = 0; i < o.alive.length; i++) { x -= weights[i]; if (x <= 0) { pick = o.alive[i]; break; } }
        entries.push({ p: o.id, power: pick.power, land: pick.land || LAND_NAMES[Math.floor(rng() * 4)] });
      }
      const res = resolveShowdown(entries, board, cfg, rng);
      let pay = 0;
      if (res.shares.includes(view.me)) pay += view.pot / res.shares.length;
      if (res.gemTo === view.me) pay += gw;
      if (res.dead.includes(view.me)) pay -= creatureWorth(me.power) * P.risk;
      if (pay > 0) gain++;
      ev += pay;
    }
    return { ev: ev / n, pWin: gain / n };
  }

  function auction(view, P, rng) {
    const o = view.options;
    const sim = simulate(view, P, rng);
    const bluff = sim.pWin < 0.3 && rng() < P.bluff;
    const value = sim.ev + (rng() - 0.5) * P.noise * 4;
    if (o.canRaise && ((sim.pWin >= P.raiseAt && value > o.raiseCost) || bluff)) return { action: 'raise' };
    if (o.canCheck) return { action: value < -0.5 && !bluff ? 'fold' : 'check' };
    if (o.canCall && value - o.owe > -0.5) return { action: 'call' };
    return { action: 'fold' };
  }

  function decide(phase, view, personality, rng) {
    const P = PERSONALITIES[personality] || PERSONALITIES.cunning;
    if (phase === 'optin') return optin(view, P, rng);
    if (phase === 'activate') return activate(view, P, rng);
    if (phase === 'auction') return auction(view, P, rng);
    throw new Error('AI cannot act in ' + phase);
  }

  const AI = { decide, PERSONALITIES, gemWorth, simulate };
  OAK.AI = AI;
  if (typeof module !== 'undefined') module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);
