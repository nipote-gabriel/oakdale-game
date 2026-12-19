/*
 * Oakdale Bestiary — original ink illustrations (inline SVG, viewBox 120×90).
 * Each drawing is a hand-written, stylised bestiary sketch: ink line work
 * over a single watercolour wash.
 */
(function (root) {
  const INK = '#2a1f14';
  const g = (wash, body) => `
    <svg viewBox="0 0 120 90" xmlns="http://www.w3.org/2000/svg" class="art" aria-hidden="true">
      <defs>
        <radialGradient id="w${wash.replace('#', '')}" cx="50%" cy="55%" r="60%">
          <stop offset="0" stop-color="${wash}" stop-opacity=".55"/>
          <stop offset="1" stop-color="${wash}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="50" rx="58" ry="40" fill="url(#w${wash.replace('#', '')})"/>
      <g fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</g>
    </svg>`;

  const ART = {
    mire_stalker: g('#6f8a4a', `
      <path d="M8 80 Q30 74 60 78 T112 76" stroke-width="1"/>
      <path d="M14 80 L16 58 M20 80 L19 62 M102 79 L104 60 M108 78 L106 64" stroke-width="1"/>
      <path d="M30 66 Q34 44 58 42 Q84 40 90 60 Q86 70 60 70 Q38 72 30 66 Z" fill="#a9b77d"/>
      <path d="M44 44 Q44 32 52 34 Q56 36 54 44"/><path d="M66 42 Q68 30 76 33 Q79 36 76 44"/>
      <circle cx="50" cy="38" r="2.2" fill="${INK}"/><circle cx="72" cy="37" r="2.2" fill="${INK}"/>
      <path d="M40 60 Q60 66 82 58" stroke-width="1.2"/>
      <path d="M34 66 L24 74 L18 72 M24 74 L22 79 M86 64 L98 72 L104 70 M98 72 L99 78"/>
      <path d="M46 52 q3 -2 6 0 M60 50 q3 -2 6 0 M72 52 q3 -2 6 0" stroke-width="1"/>`),

    ironback: g('#8a7a5e', `
      <path d="M10 78 L112 78" stroke-width="1"/>
      <path d="M22 62 Q20 34 54 28 Q90 24 98 52 L100 62 Z" fill="#b9a988"/>
      <path d="M34 36 L40 60 M50 30 L54 60 M66 28 L68 60 M82 34 L82 60" stroke-width="1.2"/>
      <path d="M30 44 Q60 36 94 46" stroke-width="1"/>
      <path d="M98 52 Q110 50 112 58 Q110 66 100 64" fill="#b9a988"/>
      <path d="M106 52 L114 44" stroke-width="2"/><circle cx="104" cy="56" r="1.5" fill="${INK}"/>
      <path d="M30 62 L28 78 M44 62 L44 78 M78 62 L78 78 M92 62 L94 78" stroke-width="3"/>
      <path d="M22 58 L12 56" />`),

    ash_drake: g('#b4532a', `
      <path d="M6 82 Q40 76 60 80 T116 80" stroke-width="1"/>
      <path d="M40 60 Q36 44 54 40 Q70 38 74 52 Q76 66 58 68 Q44 68 40 60 Z" fill="#d38a5c"/>
      <path d="M56 42 L44 10 L64 26 L76 6 L78 30 L100 20 L80 46 Z" fill="#e7b98f"/>
      <path d="M52 40 L30 14 L38 36 L16 30 L42 50" fill="#e7b98f"/>
      <path d="M72 50 Q86 44 92 50 L104 46 L96 56 Q86 58 74 58" fill="#d38a5c"/>
      <circle cx="94" cy="50" r="1.4" fill="${INK}"/>
      <path d="M104 46 q6 -4 10 -2 M104 50 q6 0 9 3" stroke-width="1" stroke="#b4532a"/>
      <path d="M40 60 Q24 66 18 76 Q14 80 8 78"/>
      <path d="M48 66 L46 78 M62 68 L64 78"/>`),

    moss_wisp: g('#7fa36b', `
      <circle cx="60" cy="40" r="16" fill="#e6efc9"/>
      <circle cx="60" cy="40" r="24" stroke-dasharray="2 5" stroke-width="1"/>
      <circle cx="55" cy="37" r="1.8" fill="${INK}"/><circle cx="65" cy="37" r="1.8" fill="${INK}"/>
      <path d="M56 45 Q60 48 64 45" stroke-width="1.2"/>
      <path d="M50 54 Q44 66 50 82 M60 56 Q62 70 56 84 M70 54 Q78 66 72 80"/>
      <path d="M50 68 q-6 -2 -8 2 q4 3 8 -2 M58 74 q6 -3 8 1 q-4 4 -8 -1 M72 66 q6 -1 7 3 q-4 2 -7 -3" fill="#a9c58a" stroke-width="1"/>
      <path d="M44 28 q-6 -6 -2 -12 q6 4 2 12 M76 28 q6 -6 2 -12 q-6 4 -2 12" fill="#a9c58a" stroke-width="1"/>`),

    wolf_runner: g('#7b6a58', `
      <path d="M4 80 L116 80" stroke-width="1"/>
      <path d="M24 54 Q36 40 62 42 Q82 42 90 34 L98 30 L104 36 L112 40 L104 46 Q96 50 92 56 Q86 60 70 60 Q50 62 40 60 Z" fill="#b5a48d"/>
      <path d="M98 30 L96 20 L102 28" fill="#b5a48d"/>
      <circle cx="102" cy="37" r="1.4" fill="${INK}"/>
      <path d="M24 54 Q12 50 4 58 Q14 56 22 60"/>
      <path d="M42 60 L30 72 L22 74 M52 60 L60 74 L66 76 M76 58 L88 70 L96 70 M86 56 L80 72 L84 78"/>
      <path d="M48 46 l4 4 M58 44 l4 4 M68 44 l4 4" stroke-width="1"/>
      <path d="M8 66 L20 66 M12 72 L22 72" stroke-width="1" stroke-dasharray="3 3"/>`),

    sand_serpent: g('#c99a4b', `
      <path d="M2 74 Q30 60 56 72 T112 66" stroke-width="1"/>
      <path d="M2 84 Q40 74 70 82 T118 80" stroke-width="1"/>
      <path d="M30 70 Q20 56 36 48 Q56 40 66 52 Q74 62 60 64 Q48 64 52 56" stroke-width="7" stroke="#e2c58e"/>
      <path d="M30 70 Q20 56 36 48 Q56 40 66 52 Q74 62 60 64 Q48 64 52 56"/>
      <path d="M66 52 Q76 40 74 28 Q72 18 82 16 Q94 16 92 26 Q90 32 82 30" fill="#e2c58e"/>
      <circle cx="86" cy="21" r="1.4" fill="${INK}"/>
      <path d="M92 24 L100 22 L104 18 M100 22 L104 26" stroke-width="1" stroke="#9b3b22"/>
      <path d="M38 50 l2 3 M46 46 l2 3 M56 46 l2 3" stroke-width="1"/>`),

    hive_scout: g('#c4a54a', `
      <path d="M50 46 Q34 22 44 18 Q56 20 56 42" fill="#f3e8c4" stroke-width="1.1"/>
      <path d="M66 44 Q82 20 74 16 Q62 18 62 42" fill="#f3e8c4" stroke-width="1.1"/>
      <ellipse cx="46" cy="50" rx="10" ry="8" fill="#d9bf6c"/>
      <ellipse cx="60" cy="50" rx="6" ry="6" fill="#d9bf6c"/>
      <ellipse cx="78" cy="52" rx="14" ry="9" fill="#d9bf6c"/>
      <path d="M72 46 L72 58 M80 44 L80 60 M88 47 L88 57" stroke-width="1.2"/>
      <circle cx="42" cy="48" r="1.8" fill="${INK}"/>
      <path d="M38 44 Q30 34 24 34 M40 44 Q36 32 32 28"/>
      <path d="M56 56 L50 68 M60 56 L60 70 M64 56 L70 68"/>
      <circle cx="22" cy="70" r="1" fill="${INK}"/><circle cx="16" cy="62" r="1" fill="${INK}"/><circle cx="104" cy="30" r="1" fill="${INK}"/>`),

    hive_soldier: g('#a4793a', `
      <path d="M6 80 L114 80" stroke-width="1"/>
      <ellipse cx="34" cy="52" rx="11" ry="9" fill="#c99a5a"/>
      <ellipse cx="54" cy="54" rx="9" ry="8" fill="#c99a5a"/>
      <ellipse cx="82" cy="54" rx="18" ry="12" fill="#c99a5a"/>
      <path d="M76 44 L76 64 M86 43 L86 65 M96 46 L96 62" stroke-width="1.2"/>
      <path d="M24 48 Q12 42 10 50 Q16 50 22 54 M24 56 Q12 62 12 54" fill="#e3c48f"/>
      <circle cx="30" cy="48" r="2" fill="${INK}"/>
      <path d="M30 44 Q28 30 20 26 M36 44 Q40 30 48 26"/>
      <path d="M48 60 L38 72 L34 78 M54 62 L54 78 M60 60 L70 72 L74 78"/>`),

    stone_sentinel: g('#857f73', `
      <path d="M10 82 L110 82" stroke-width="1"/>
      <path d="M40 30 L80 30 L84 66 L36 66 Z" fill="#bdb7a9"/>
      <path d="M48 12 L72 12 L74 30 L46 30 Z" fill="#bdb7a9"/>
      <path d="M54 20 L58 20 M64 20 L68 20" stroke-width="2.4"/>
      <path d="M40 34 L26 38 L22 60 L32 62 L34 44" fill="#bdb7a9"/>
      <path d="M80 34 L94 38 L98 60 L88 62 L86 44" fill="#bdb7a9"/>
      <path d="M44 66 L42 82 L56 82 L56 66 M64 66 L64 82 L78 82 L76 66" fill="#bdb7a9"/>
      <path d="M60 38 L60 58 M52 44 L60 50 L68 44 M54 56 L66 56" stroke="#6b4b2a" stroke-width="1.4"/>
      <path d="M44 40 l6 4 M74 60 l4 -6 M38 62 l3 -4" stroke-width=".8"/>`),

    ember_phoenix: g('#d0662a', `
      <path d="M60 46 Q50 30 22 22 Q30 36 26 44 Q40 44 52 52" fill="#f0b278"/>
      <path d="M62 46 Q72 30 100 22 Q92 36 96 44 Q82 44 70 52" fill="#f0b278"/>
      <path d="M56 50 Q60 34 66 50 Q66 60 61 62 Q56 60 56 50 Z" fill="#e48a4a"/>
      <path d="M58 36 Q60 26 66 28 Q66 34 62 38" fill="#e48a4a"/>
      <circle cx="62" cy="31" r="1.2" fill="${INK}"/>
      <path d="M66 29 L72 30" />
      <path d="M58 62 Q48 74 52 86 M61 63 Q62 76 58 88 M64 62 Q74 72 70 86" stroke="#b4532a"/>
      <path d="M52 86 q-4 -6 0 -10 M70 86 q4 -6 0 -10" stroke="#d0662a" stroke-width="1"/>
      <path d="M30 28 l8 6 M36 24 l6 8 M90 28 l-8 6 M84 24 l-6 8" stroke-width=".9"/>`),
  };

  const BACK = `
    <svg viewBox="0 0 120 170" xmlns="http://www.w3.org/2000/svg" class="back-art" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect x="0" y="0" width="120" height="170" fill="#4a3424"/>
      <rect x="7" y="7" width="106" height="156" rx="6" fill="none" stroke="#c9a66b" stroke-width="1.4"/>
      <rect x="12" y="12" width="96" height="146" rx="4" fill="none" stroke="#c9a66b" stroke-width=".6" stroke-dasharray="2 3"/>
      <g transform="translate(60 85)" fill="none" stroke="#c9a66b" stroke-width="1.6" stroke-linejoin="round">
        <path d="M0 -38 Q14 -30 10 -18 Q22 -20 22 -6 Q32 -2 24 10 Q30 22 14 22 Q8 32 0 26 Q-8 32 -14 22 Q-30 22 -24 10 Q-32 -2 -22 -6 Q-22 -20 -10 -18 Q-14 -30 0 -38 Z" fill="#5b4130"/>
        <path d="M0 -30 L0 34 M0 -10 L12 -16 M0 4 L-14 -2 M0 16 L12 10" stroke-width="1"/>
        <circle cx="0" cy="44" r="5" fill="#c9a66b" stroke="none"/>
      </g>
    </svg>`;

  // Small terrain / condition glyphs for the environment cards.
  const GLYPH = {
    Forest: '<path d="M10 34 L20 10 L30 34 Z M20 34 L20 40 M28 36 L36 18 L44 36 Z M36 36 L36 40"/>',
    Desert: '<path d="M2 36 Q14 24 26 34 T48 32"/><circle cx="34" cy="14" r="6"/>',
    Plains: '<path d="M2 34 Q24 26 48 34"/><path d="M10 34 l2 -8 M16 32 l1 -9 M30 31 l2 -8 M38 33 l1 -7"/>',
    Narrow: '<path d="M6 6 L18 20 L18 40 M44 6 L32 20 L32 40"/>',
    Open: '<path d="M2 38 L48 38"/><path d="M6 30 Q25 4 44 30" stroke-dasharray="3 3"/>',
    Mixed: '<path d="M4 6 L14 20 L14 40 M46 6 L36 20"/><path d="M24 38 L48 38"/>',
    Storm: '<path d="M10 20 Q8 10 18 10 Q22 2 32 8 Q42 6 40 18 Z"/><path d="M22 22 L18 30 L24 30 L20 40"/>',
    Heat: '<circle cx="25" cy="22" r="8"/><path d="M25 6 v4 M25 34 v4 M9 22 h4 M37 22 h4 M14 11 l3 3 M33 30 l3 3 M36 11 l-3 3 M17 30 l-3 3"/>',
    Calm: '<path d="M6 18 Q16 12 26 18 T46 18 M6 28 Q16 22 26 28 T46 28"/>',
    Skirmish: '<path d="M10 38 L38 10 M38 38 L10 10"/><path d="M34 6 L42 6 L42 14 M6 34 L6 42 L14 42" />',
    Hunt: '<path d="M8 40 L40 8"/><path d="M40 8 L30 10 L38 18 Z"/><path d="M8 40 l6 -10 M8 40 l10 -6"/>',
    Raid: '<path d="M10 20 L40 20 L36 40 L14 40 Z"/><path d="M18 20 Q25 4 32 20"/>',
    Capture: '<path d="M6 10 L44 10 M10 10 L10 40 M20 10 L20 40 M30 10 L30 40 M40 10 L40 40 M6 40 L44 40"/>',
    Deathmatch: '<path d="M14 24 Q14 8 25 8 Q36 8 36 24 L32 30 L18 30 Z"/><circle cx="20" cy="20" r="3"/><circle cx="30" cy="20" r="3"/><path d="M20 34 L20 40 M25 34 L25 40 M30 34 L30 40"/>',
    Reward: '<path d="M12 18 L38 18 L34 40 L16 40 Z"/><path d="M12 18 Q25 8 38 18"/><circle cx="25" cy="29" r="4"/>',
  };
  const glyph = (k) => `<svg viewBox="0 0 50 46" class="glyph" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[k] || ''}</g></svg>`;

  root.OAK = root.OAK || {};
  root.OAK.ART = ART;
  root.OAK.CARD_BACK = BACK;
  root.OAK.glyph = glyph;
})(typeof window !== 'undefined' ? window : globalThis);
