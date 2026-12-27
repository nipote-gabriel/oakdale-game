/** The rule book, short enough to read mid-game. */
export function Rules() {
  return (
    <div className="rules">
      <h2>How to play</h2>
      <p>You're monster hunters. Each hunt, everyone bets into a pot, plays gear face down, then <b>agrees how to split the purse</b> (pot + bounty) before anyone sees the gear. Lie if you like. If the deal falls apart, it's a dice shootout.</p>

      <h3>Winning</h3>
      <ul>
        <li><b>Retire:</b> at the end of a hunt, $200 or more wins (the richest, if several).</li>
        <li><b>Collapse:</b> when the sixth monster escapes, the highest <b>standing</b> wins: cash minus $50 for each blame token.</li>
      </ul>

      <h3>A hunt</h3>
      <ol>
        <li><b>Pay in.</b> Ante $5; small blind $5 and big blind $10 to the dealer's left. They double once everyone has dealt. If you can't pay, you're all in and stay in.</li>
        <li><b>Flip the monster.</b> You get 5 gear cards and secretly pick one hunter from your crew.</li>
        <li><b>Three rounds:</b> a trait (the third is face down), betting (check, call, raise or bail), then everyone plays one gear card face down.</li>
        <li><b>Make a deal</b> in 60 seconds. Everyone still in must accept the same split. Anyone can call it off.</li>
        <li><b>Reveal.</b> If the total reaches the Threat, it's caught and the split is paid. If not, it escapes, nobody is blamed and the pot rolls over.</li>
      </ol>

      <h3>Working out a total</h3>
      <ol>
        <li>Replace values (Underdog, Picky).</li>
        <li>Bonuses: <b>+1</b> for each card in your hunter's suit, <b>+2</b> for the monster's weakness.</li>
        <li>Gear the monster ignores counts as 0.</li>
        <li>"Highest card counts as 0" effects.</li>
        <li><b>Flush:</b> all 3 cards in your hunter's suit, <b>+6</b>. Patterns check printed numbers.</li>
        <li>Add your hunter's Power.</li>
      </ol>
      <table className="classes">
        <thead><tr><th>Class</th><th>Weak to (+2)</th><th>Ignores (0)</th></tr></thead>
        <tbody>
          <tr><td>Machine</td><td>Pulse</td><td>Blade</td></tr>
          <tr><td>Beast</td><td>Net</td><td>Hack</td></tr>
          <tr><td>Program</td><td>Hack</td><td>Net</td></tr>
          <tr><td>Freak</td><td>Blade</td><td>Pulse</td></tr>
        </tbody>
      </table>

      <h3>The shootout</h3>
      <p>Up to 3 rolls. Before each, everyone standing secretly <b>stays and aims</b> or <b>leaves</b>. Those who stay roll two dice: <b>if your total is one of your hunter's hit numbers for that roll, your target dies.</b> Hits are simultaneous.</p>
      <ul>
        <li><b>Gear 1, Armor:</b> block one hit. <b>Gear 2, Weapon:</b> reveal before a roll to also hit on 7 (or 6). <b>Gear 3, Scope:</b> change your total by 1.</li>
        <li><b>Leaving</b> keeps your hunter alive. Before roll 1 it costs one thing; before roll 2, also half your cash; before roll 3, all but $10.</li>
        <li>The <b>last one standing</b> takes one thing from each player they outlasted: a resource, a spare hunter, or $25.</li>
        <li>Two or more still standing after roll 3? The monster wakes and kills them all.</li>
        <li>Before rolls 2 and 3 the survivors get a 15-second <b>last-second deal</b>.</li>
        <li>Unless a deal stops it, the monster escapes and the pot goes to the bank.</li>
      </ul>

      <h3>Blame, loose monsters and going bust</h3>
      <ul>
        <li>If a shootout lets a monster escape, someone gets a <b>blame token</b>: whoever called off the deal, or the vote's choice if time ran out.</li>
        <li>An escaped monster's <b>On the loose</b> effect applies to everyone for the rest of the game. They stack.</li>
        <li>If your hunter dies, you lose all your cash. With $0 at the end of a hunt you're <b>bust</b>: new hunter, $25, no resources. You keep your blame.</li>
        <li>Between hunts, each player may recruit a hunter ($15, crew of 3 at most) and buy one resource ($10, hold 2 at most).</li>
      </ul>
    </div>
  );
}
