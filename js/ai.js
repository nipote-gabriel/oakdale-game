/*
 * Oakdale Bestiary: Hold'em. Rival AI.
 * Reads only Game.viewFor(): its own dealt monsters, both public teams,
 * the pot, the Arena once shown, and what the opponent has bet.
 */
(function (root) {
  if (typeof module !== 'undefined' && !(root.OAK && root.OAK.Game)) require('./engine.js');
  const OAK = root.OAK;
  const { MONSTERS, TYPES, winChance } = OAK;

  const PERSONALITIES = {
    aggressive: { label: 'Aggressive', raiseAt: 0.56, bluff: 0.16, risk: 0.8, read: 0.06, cheapBait: 0.05 },
    cautious:   { label: 'Cautious',   raiseAt: 0.7,  bluff: 0.04, risk: 1.5, read: 0.12, cheapBait: 0.0 },
    tricky:     { label: 'Tricky',     raiseAt: 0.62, bluff: 0.3,  risk: 1.0, read: 0.08, cheapBait: 0.25 },
  };

  // Opponents usually send the stronger of their two monsters.
  const oppPick = (pair) => {
    if (pair.length === 1) return [{ d: pair[0], w: 1 }];
    const [a, b] = pair.slice().sort((x, y) => MONSTERS[y].power - MONSTERS[x].power);
    return MONSTERS[a].power === MONSTERS[b].power ? [{ d: a, w: 0.5 }, { d: b, w: 0.5 }] : [{ d: a, w: 0.75 }, { d: b, w: 0.25 }];
  };

  function pick(view, P, rng) {
    const opts = view.dealt.map((m) => ({ ...m, e: winChance(MONSTERS[m.defId], view.oppArmy, null, view.cfg, oppPick) }));
    opts.sort((a, b) => b.e - a.e);
    let choice = opts[0];
    // Sometimes send the weaker monster as bait: cheap to lose, good to bluff with.
    if (opts.length > 1 && rng() < P.cheapBait) choice = opts[opts.length - 1];
    // Cautious keepers protect a strong monster when the edge is small.
    if (opts.length > 1 && P.risk > 1.2 && opts[0].e - opts[1].e < 0.08 && MONSTERS[opts[1].defId].power < MONSTERS[opts[0].defId].power) choice = opts[1];
    return { fighter: choice.uid };
  }

  function bet(view, P, rng) {
    const o = view.options;
    const me = MONSTERS[view.fighter];
    let e = winChance(me, view.oppArmy, view.arena, view.cfg, oppPick);
    // Read the opponent: a bet or raise this round usually means strength.
    if (/bet|raise/.test(view.oppLast)) e -= P.read;
    e = Math.max(0, Math.min(1, e));
    const pot = view.pot;
    // Value of monsters at stake in a showdown (in supplies).
    const avgOpp = view.oppArmy.reduce((s, d) => s + MONSTERS[d].power, 0) / Math.max(1, view.oppArmy.length);
    const myLoss = me.power * P.risk * (view.myArmy.length <= 2 ? 2.5 : 1);
    const theirLoss = avgOpp * (view.oppArmy.length <= 2 ? 2.5 : 1);
    const callEV = e * (pot + theirLoss) - (1 - e) * (o.callCost + myLoss);
    const shortStack = view.myChips <= view.bb * 2;
    const bluff = e < 0.35 && rng() < P.bluff;
    const wantRaise = o.canRaise && (e >= P.raiseAt || bluff || (shortStack && e > 0.45));
    if (wantRaise) return { action: 'raise' };
    if (o.canCheck) return { action: 'check' };
    if (callEV > 0 || (shortStack && e > 0.4) || o.callCost <= pot * 0.15) return { action: 'call' };
    return { action: 'fold' };
  }

  function buildArmy(personality, cfg, rng) {
    const P = PERSONALITIES[personality] || PERSONALITIES.tricky;
    const ids = Object.keys(MONSTERS);
    const combos = [];
    const rec = (start, chosen) => {
      if (chosen.length === cfg.armySize) {
        if (chosen.reduce((s, d) => s + MONSTERS[d].power, 0) <= cfg.armyPowerCap) combos.push(chosen.slice());
        return;
      }
      for (let i = start; i < ids.length; i++) { chosen.push(ids[i]); rec(i + 1, chosen); chosen.pop(); }
    };
    rec(0, []);
    const score = (c) => {
      const types = new Set(c.map((d) => MONSTERS[d].type)).size;
      const total = c.reduce((s, d) => s + MONSTERS[d].power, 0);
      const top = Math.max(...c.map((d) => MONSTERS[d].power));
      return total + types * (P.risk > 1.2 ? 2.5 : 1.5) + (P.risk < 1 ? top : 0) + rng() * 8;
    };
    return combos.sort((a, b) => score(b) - score(a))[0];
  }

  function decide(phase, view, personality, rng) {
    const P = PERSONALITIES[personality] || PERSONALITIES.tricky;
    if (phase === 'pick') return pick(view, P, rng);
    if (phase === 'bet') return bet(view, P, rng);
    throw new Error('AI cannot act in ' + phase);
  }

  const AI = { decide, buildArmy, PERSONALITIES, oppPick };
  OAK.AI = AI;
  if (typeof module !== 'undefined') module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);
