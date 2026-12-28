/** The rule book, one screen. */
export function Rules() {
  return (
    <div className="rules">
      <h2>How to play</h2>
      <p>Each hand you hunt one monster with your <b>hunter</b> and <b>2 cards</b>. The best hand that reaches the monster's <b>Threat</b> takes the pot and the bounty.</p>
      <h3>Your hunter</h3>
      <p>At the start you're dealt 2 hunters and keep 1 for the whole game. Its <b>Power</b> is added to every score, your cards in its <b>suit</b> get +1, and most hunters have an <b>ability</b>.</p>
      <h3>A hand</h3>
      <ol>
        <li><b>Ante $5.</b> You're dealt 2 cards. The monster flips.</li>
        <li><b>Bid.</b> Then <b>trait 1</b> flips. <b>Bid.</b> Then <b>trait 2</b> flips. <b>Bid.</b></li>
        <li><b>Showdown.</b> Highest score at or above the Threat wins. Below it, the monster escapes and the pot stays for the next hand.</li>
      </ol>
      <h3>Bidding</h3>
      <ul>
        <li>Everyone picks a bid <b>in secret</b>, then all bids are shown at once.</li>
        <li>The top bid sets the price. Anyone who bid less <b>matches</b> (pays the difference) or <b>folds</b> (loses what they've put in).</li>
        <li>Nobody can bid more than the poorest player still in can match.</li>
        <li>If everyone else folds, the last one in takes the pot and the bounty.</li>
      </ul>
      <h3>Scoring</h3>
      <p>Add your 2 cards and your hunter's Power. The monster is <b>weak to</b> one suit (+3 a card) and <b>ignores</b> another (that card counts 0). Traits add bonuses or change the Threat or the bounty. Your hand always shows its current score.</p>
      <table className="classes">
        <thead><tr><th>Class</th><th>Weak to (+3)</th><th>Ignores (0)</th></tr></thead>
        <tbody>
          <tr><td>Machine</td><td>Pulse</td><td>Blade</td></tr>
          <tr><td>Beast</td><td>Net</td><td>Hack</td></tr>
          <tr><td>Program</td><td>Hack</td><td>Net</td></tr>
          <tr><td>Freak</td><td>Blade</td><td>Pulse</td></tr>
        </tbody>
      </table>
      <h3>Winning</h3>
      <p>Everyone starts with $100. There are 12 hunts, and the last is always a boss. At $0 you're out. Most cash at the end wins.</p>
    </div>
  );
}
