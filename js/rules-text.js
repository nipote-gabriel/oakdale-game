/* Oakdale Bestiary — in-game rules reference (HTML). Numbers come from CONFIG. */
(function (root) {
  const OAK = root.OAK;
  OAK.rulesHTML = function () {
    const C = OAK.CONFIG;
    const mons = Object.values(OAK.MONSTERS).map((m) => `<tr><td>${m.name}</td><td>${m.overall}</td><td>${m.strength}</td><td>${m.type}</td><td>${m.size}</td><td>${m.upkeep}</td><td>${m.favored}</td><td>${m.unfavored}</td><td>${m.abilities.join(', ')}</td></tr>`).join('');
    const abil = Object.entries(OAK.ABILITIES).map(([k, a]) => `<dt>${k}</dt><dd>${a.text}</dd>`).join('');
    const tac = Object.values(OAK.TACTICS).map((t) => `<dt>${t.name}</dt><dd>${t.text}</dd>`).join('');
    const enc = Object.entries(OAK.ENCOUNTERS).map(([k, e]) => `<dt>${k}</dt><dd>${e.text}</dd>`).join('');
    const probs = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => `<td>${d > 0 ? '+' : ''}${d}</td>`).join('');
    const pv = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => `<td>${(OAK.winProbabilityA(d, 0, C) * 100).toFixed(1)}%</td>`).join('');
    return `
<h2>How to play</h2>
<p>Two rival keepers send monsters into ${C.rounds} encounters. Each encounter plays like a hand of poker: information is revealed a little at a time, you commit supplies to raise the stakes, and you can win without fighting if your rival backs down. Win encounters to earn victory points (VP) — but every monster must be fed after rounds ${C.upkeepAfterRounds.join(', ')}.</p>
<p>You start with ${C.rosterSize} monsters, ${C.startingSupplies} supplies and 0 VP. After the last encounter and final upkeep, the surviving keeper with most VP wins (ties: most surviving monsters, then most supplies). A keeper with no surviving monsters loses at once.</p>

<h3>Encounter phases</h3>
<ol>
  <li><b>Terrain.</b> Both keepers draw ${C.tacticalDrawPerEncounter} tactical cards. The terrain is revealed.</li>
  <li><b>Deployment.</b> Secretly deploy 1–${C.maxInitialDeploy} monsters, or pass. Only the <i>number</i> deployed is revealed; previously revealed monsters are deployed face up. If only one side deploys it wins uncontested; if neither does, nobody wins.</li>
  <li><b>Stakes.</b> Battlefield size, reward and encounter type are revealed. Simultaneously commit 0–${C.stakesMaxCommit} supplies, each assigned to a deployed monster (+${C.supplyStrength} strength). Committed supplies go to the central pot and cannot be reclaimed.</li>
  <li><b>Conditions &amp; reinforcements.</b> The condition is revealed. Each keeper may withdraw any deployed monsters, add one reinforcement (max ${C.maxDeployed} deployed) and commit up to ${C.reinforceMaxCommit} more supplies. Supplies on withdrawn monsters stay in the pot. If only one side still has monsters it wins <i>without revealing them</i>; if neither does, the pot is discarded.</li>
  <li><b>Tactical showdown.</b> All remaining monsters are revealed (permanently). Each keeper secretly chooses up to one tactical card (and Confuse targets), then both are revealed. Effective strengths and exact win chances are shown.</li>
  <li><b>Fight or retreat.</b> Secretly choose. Both fight → dice. One retreats → the other wins the pot and reward. Both retreat → pot discarded, no winner. Retreating never costs monsters.</li>
  <li><b>Resolution.</b> The winner gains 1 VP, the reward card and the whole pot. Encounter consequences apply only if both fought.</li>
</ol>

<h3>Combat</h3>
<p>Each monster: base strength + terrain (favored +${C.favoredTerrainBonus}, unfavored ${C.unfavoredTerrainPenalty}) + battlefield size + condition + committed supplies + abilities + tactics, minimum ${C.minMonsterStrength}. Army strength is the sum.</p>
<p>Army A and B alternate each round. <b>Target = ${C.combat.baseTarget} + B − A</b>, clamped to ${C.combat.targetMin}–${C.combat.targetMax}. Roll 2d6: above the target Army A wins, below it Army B wins, equal rerolls.</p>
<table class="rt"><tr><th>A's advantage</th>${probs}</tr><tr><th>A wins</th>${pv}</tr></table>

<h3>Environment</h3>
<dl>
  <dt>Battlefield</dt><dd>Narrow: small +1, large −1. Open: large +1, small −1. Mixed: none.</dd>
  <dt>Condition</dt><dd>Storm: amphibians +1, dragons −1. Heat: reptiles and dragons +1, amphibians −1. Calm: none.</dd>
  <dt>Reward</dt><dd>3–6 supplies to the encounter winner.</dd>
</dl>
<h3>Encounter types</h3><dl>${enc}</dl>
<p>Captured monsters join the captor's roster face up and are available next round (and must be fed).</p>

<h3>Tactical cards</h3>
<p>Private and single-use. Play at most one per encounter; both are discarded at the end.</p>
<dl>${tac}</dl>
<p><b>Order of resolution:</b> Decoy → Confuse declarations → Force Field → other tactics → combat modifiers.</p>

<h3>Abilities</h3>
<dl>${abil}</dl>
<p class="note">Prototype interpretations: Confuse suppresses every ability of its target except Forage (including Force Field, Swarm and Regenerate); a suppressed Swarm monster does not count as a Swarm partner. Simultaneous Confuse declarations all apply. Regenerate triggers automatically if its owner has ${C.regenerateCost} uncommitted supplies. Counter checks supplies after Sabotage.</p>

<h3>Hidden information</h3>
<ul>
  <li>Your own monsters are always visible to you. A small eye marks those your rival has seen.</li>
  <li>Monsters that withdraw before the showdown, or win uncontested, stay hidden.</li>
  <li>Monsters revealed at a showdown, by Forage, or by capture stay face up for the rest of the match.</li>
  <li>In Draft mode the drafted identities are public, but which ones are deployed is not.</li>
</ul>

<h3>Upkeep</h3>
<p>After rounds ${C.upkeepAfterRounds.join(', ')}: every surviving Forage monster yields ${C.forageYield} supply (and is revealed), then each keeper pays every monster's upkeep. If you cannot feed them all, you choose who eats — the rest starve and are gone for good.</p>

<h3>Monsters</h3>
<table class="rt mons"><tr><th>Monster</th><th>Ovr</th><th>Str</th><th>Type</th><th>Size</th><th>Upk</th><th>Favored</th><th>Unfav.</th><th>Abilities</th></tr>${mons}</table>
<p><b>Constructed:</b> choose ${C.rosterSize} distinct monsters with total overall rating ≤ ${C.overallRatingCap}. <b>Draft:</b> snake-draft from a pool of ${Object.keys(OAK.MONSTERS).length * C.monsterCopiesInDraftPool} cards, one of each design per keeper, no cap.</p>
<p class="note">These are experimental rules — the numbers live in <code>js/config.js</code> and <code>js/data.js</code>.</p>`;
  };
})(typeof window !== 'undefined' ? window : globalThis);
