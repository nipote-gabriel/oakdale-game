import { SETS } from '@olj/cards';
import { checkSets } from '../index.js';
const errs = checkSets(Object.values(SETS));
const n = Object.values(SETS).reduce((t, s) => t + s.gear.length + s.monsters.length + s.traits.length + s.hunters.length, 0);
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`Checked ${n} cards. All cards pass.`);
