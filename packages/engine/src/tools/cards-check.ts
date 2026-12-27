/** npm run cards:check — validate every card in every set. Exits non-zero on any problem. */
import { SETS } from '@olj/cards';
import { checkSets } from '../validate.js';

const verbose = process.argv.includes('--verbose');
const { errors, cards } = checkSets(Object.values(SETS));
if (verbose) {
  for (const c of cards) if (c.effects.length) console.log(`${c.id}\n  text:    ${c.texts.join(' | ')}\n  effects: ${JSON.stringify(c.effects)}`);
}
const byType = cards.reduce<Record<string, number>>((m, c) => ((m[c.type] = (m[c.type] ?? 0) + 1), m), {});
console.log(`Checked ${cards.length} cards: ${Object.entries(byType).map(([t, n]) => `${n} ${t}`).join(', ')}.`);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error('  ✗ ' + e);
  process.exit(1);
}
console.log('All cards pass. Run with --verbose to see each card\'s rules text next to its effects.');
