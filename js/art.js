/*
 * Cypher of Kingdoms — original ink creature illustrations (inline SVG, 120×90).
 * Each drawing is a hand-written, stylised bestiary sketch: ink line work
 * over a single watercolour wash.
 */
(function (root) {
  const INK = '#2a1f14';
  // Each drawing is ink line work over a wash in the creature's land colour.
  const g = (_defaultWash, body) => (wash) => {
    const id = 'w' + wash.replace('#', '');
    return `
    <svg viewBox="0 0 120 90" xmlns="http://www.w3.org/2000/svg" class="art" aria-hidden="true">
      <defs><radialGradient id="${id}" cx="50%" cy="55%" r="60%">
        <stop offset="0" stop-color="${wash}" stop-opacity=".6"/><stop offset="1" stop-color="${wash}" stop-opacity="0"/>
      </radialGradient></defs>
      <ellipse cx="60" cy="50" rx="58" ry="40" fill="url(#${id})"/>
      <g fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</g>
    </svg>`;
  };

  const ART = {
    jester: g('#8a5ab4', `
      <path d="M10 84 L110 84" stroke-width="1"/>
      <path d="M60 30 Q44 10 30 14 Q40 20 50 32 M60 30 Q60 6 60 4 Q62 16 64 30 M60 30 Q76 10 90 14 Q80 20 70 32" fill="#c7a6e0"/>
      <circle cx="30" cy="14" r="3" fill="#e6c15a"/><circle cx="60" cy="4" r="3" fill="#e6c15a"/><circle cx="90" cy="14" r="3" fill="#e6c15a"/>
      <path d="M48 32 Q60 28 72 32 Q74 46 60 50 Q46 46 48 32 Z" fill="#efe6d2"/>
      <path d="M53 38 q2 -2 4 0 M63 38 q2 -2 4 0" stroke-width="1.2"/>
      <path d="M52 43 Q60 49 68 43" stroke-width="1.2"/>
      <path d="M46 50 L74 50 L80 72 L40 72 Z" fill="#c7a6e0"/>
      <path d="M46 50 L60 61 L74 50 M40 72 L60 61 L80 72" stroke-width="1"/>
      <path d="M46 52 L26 40 M74 52 L96 62" />
      <circle cx="24" cy="38" r="3" fill="#e6c15a"/>
      <path d="M96 62 l4 -6 l4 6 l-4 6 z" fill="#e6c15a"/>
      <path d="M48 72 L42 84 L34 84 M72 72 L80 82 L88 80" />`),

    lamb: g('#e8e0cc', `
      <path d="M8 82 Q60 76 112 82" stroke-width="1"/>
      <path d="M34 50 q-4 -8 4 -12 q2 -8 10 -6 q6 -6 12 0 q8 -4 12 4 q8 0 8 8 q6 6 0 12 q2 8 -6 10 q-4 6 -12 2 q-6 4 -12 0 q-8 2 -10 -4 q-8 -2 -6 -10 z" fill="#f4efe2"/>
      <path d="M80 44 Q92 38 98 46 Q100 56 90 58 Q82 58 80 50 Z" fill="#3b3330"/>
      <path d="M84 42 q-4 -6 -10 -4 M94 42 q4 -6 8 -2" fill="#3b3330"/>
      <circle cx="91" cy="48" r="1.6" fill="#f4efe2"/>
      <path d="M44 66 L42 82 M52 68 L52 82 M66 68 L66 82 M74 66 L76 82" stroke-width="3"/>
      <path d="M30 48 q-6 0 -6 6" />
      <path d="M58 18 L58 26 M54 22 L62 22" stroke="#e6c15a" stroke-width="1.4"/>`),

    wyrm: g('#5a6b7a', `
      <path d="M6 80 Q40 70 60 78 T116 74" stroke-width="1"/>
      <path d="M14 70 Q24 40 44 50 Q60 60 70 40 Q80 20 98 24 Q110 28 106 40 Q100 48 92 42" stroke-width="8" stroke="#c9c2ae"/>
      <path d="M14 70 Q24 40 44 50 Q60 60 70 40 Q80 20 98 24 Q110 28 106 40 Q100 48 92 42"/>
      <path d="M98 24 L102 12 L106 24 M90 22 L90 12 L96 22" fill="#c9c2ae"/>
      <circle cx="100" cy="32" r="1.6" fill="${INK}"/>
      <path d="M30 52 l3 4 M42 50 l3 4 M56 54 l3 -4 M66 46 l4 -2 M74 34 l4 -1" stroke-width="1"/>
      <path d="M106 38 l8 2 M106 40 l7 5" stroke="#8f2f1d" stroke-width="1"/>`),

    colossus: g('#7a6a5a', `
      <path d="M6 84 L114 84" stroke-width="1"/>
      <path d="M44 22 Q60 12 76 22 L80 36 L40 36 Z" fill="#c4b9a2"/>
      <circle cx="53" cy="28" r="2" fill="${INK}"/><circle cx="67" cy="28" r="2" fill="${INK}"/>
      <path d="M36 36 L84 36 L90 64 L30 64 Z" fill="#c4b9a2"/>
      <path d="M36 38 L18 46 L14 70 L24 72 L28 52" fill="#c4b9a2"/>
      <path d="M84 38 L102 46 L106 70 L96 72 L92 52" fill="#c4b9a2"/>
      <path d="M38 64 L36 84 L54 84 L54 64 M66 64 L66 84 L84 84 L82 64" fill="#c4b9a2"/>
      <path d="M48 44 L72 44 M52 52 L68 52 M60 36 L60 64" stroke-width="1"/>
      <path d="M8 30 l6 4 M108 28 l-6 5 M10 16 l5 6" stroke-width=".8"/>`),

    ancient: g('#4b3d6b', `
      <circle cx="60" cy="40" r="30" stroke-dasharray="1 4" stroke-width="1"/>
      <circle cx="60" cy="40" r="22" stroke-width="1"/>
      <path d="M60 14 Q74 26 72 42 Q70 58 60 66 Q50 58 48 42 Q46 26 60 14 Z" fill="#d9d0e8"/>
      <path d="M52 36 Q56 32 58 37 M62 37 Q64 32 68 36" stroke-width="1.4"/>
      <circle cx="55" cy="39" r="1.6" fill="${INK}"/><circle cx="65" cy="39" r="1.6" fill="${INK}"/>
      <path d="M60 44 L60 52 M56 56 Q60 58 64 56" stroke-width="1.2"/>
      <path d="M48 30 L30 14 M72 30 L90 14 M46 46 L22 52 M74 46 L98 52 M54 64 L44 84 M66 64 L76 84"/>
      <path d="M30 14 l-4 -4 M90 14 l4 -4 M22 52 l-6 0 M98 52 l6 0" stroke-width="2.4"/>`),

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
      <rect width="120" height="170" fill="#1e1a2b"/>
      <rect x="7" y="7" width="106" height="156" rx="6" fill="none" stroke="#b9a6e0" stroke-width="1.2" opacity=".7"/>
      <g transform="translate(60 85)" fill="none" stroke="#b9a6e0" stroke-width="1.4" opacity=".85">
        <circle r="30"/><circle r="22" stroke-dasharray="2 4"/>
        <path d="M0 -30 L26 15 L-26 15 Z"/><path d="M0 30 L-26 -15 L26 -15 Z"/>
        <circle r="5" fill="#b9a6e0"/>
      </g>
    </svg>`;

  root.OAK = root.OAK || {};
  root.OAK.ART = ART;
  root.OAK.CARD_BACK = BACK;
})(typeof window !== 'undefined' ? window : globalThis);
