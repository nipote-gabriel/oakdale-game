/** Icons and placeholder art, drawn as SVG. Each suit and class has its own shape and colour. */
export const SUIT_COLOR: Record<string, string> = { blade: '#d9362b', pulse: '#e0a100', net: '#1b8fa6', hack: '#6c4fd8' };
export const CLASS_COLOR: Record<string, string> = { machine: '#5d6b7e', beast: '#9a5a26', program: '#1592b8', freak: '#c2306f' };

export function SuitIcon({ suit, size = 20 }: { suit: string; size?: number }) {
  const c = SUIT_COLOR[suit];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label={suit} role="img" className="icon">
      {suit === 'blade' && <path d="M12 1.5 21 21H3Z" fill={c} />}
      {suit === 'blade' && <path d="M12 7v10" stroke="#fff" strokeWidth="2" strokeLinecap="round" />}
      {suit === 'pulse' && <circle cx="12" cy="12" r="10.5" fill={c} />}
      {suit === 'pulse' && <path d="M4 12h4l2-5 4 10 2-5h4" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />}
      {suit === 'net' && <path d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7Z" fill={c} />}
      {suit === 'net' && <path d="M7 9.5h10M7 14.5h10M10 6.5l-1 11M14 6.5l1 11" stroke="#fff" strokeWidth="1.6" />}
      {suit === 'hack' && <rect x="2" y="2" width="20" height="20" rx="3" fill={c} />}
      {suit === 'hack' && <path d="M9 7 5 12l4 5M15 7l4 5-4 5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

export function ClassIcon({ cls, size = 20 }: { cls: string; size?: number }) {
  const c = CLASS_COLOR[cls];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label={cls} role="img" className="icon">
      {cls === 'machine' && <g fill={c}><circle cx="12" cy="12" r="7.5" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <rect key={a} x="10.5" y="0.8" width="3" height="5" transform={`rotate(${a} 12 12)`} />)}<circle cx="12" cy="12" r="3" fill="#fff" /></g>}
      {cls === 'beast' && <g><path d="M12 1.5 21 5v7c0 5-4 9-9 10.5C7 21 3 17 3 12V5Z" fill={c} /><path d="M8 7l1.5 10M12 6v11M16 7l-1.5 10" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /></g>}
      {cls === 'program' && <g><path d="M12 1 23 12 12 23 1 12Z" fill={c} /><path d="M9 9l-3 3 3 3M15 9l3 3-3 3" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></g>}
      {cls === 'freak' && <g><path d="M1.5 12C5 5 19 5 22.5 12 19 19 5 19 1.5 12Z" fill={c} /><circle cx="12" cy="12" r="4" fill="#fff" /><circle cx="12" cy="12" r="2" fill="#151515" /></g>}
    </svg>
  );
}

function hash(s: string) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

/** A wanted-poster creature for a monster, built from its class with small per-card variations. */
export function MonsterArt({ id, cls, size }: { id: string; cls: string; size: string }) {
  const h = hash(id);
  const c = CLASS_COLOR[cls];
  const eyes = 1 + (h % 3);
  const tilt = ((h >> 3) % 9) - 4;
  const scale = size === 'small' ? 0.72 : size === 'standard' ? 0.84 : size === 'big' ? 0.95 : 1.05;
  const dark = '#151515';
  const eyeRow = (cy: number, spread: number, r: number) => Array.from({ length: eyes }, (_, i) => {
    const cx = 100 + (i - (eyes - 1) / 2) * spread;
    return <g key={i}><circle cx={cx} cy={cy} r={r} fill="#f6f1e6" /><circle cx={cx + 1.5} cy={cy + 1} r={r * 0.45} fill={dark} /></g>;
  });
  return (
    <svg viewBox="0 0 200 150" className="monster-art" role="img" aria-label={`${cls} creature`}>
      <defs>
        <pattern id={`dots-${h}`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill={dark} opacity="0.18" /></pattern>
      </defs>
      <rect width="200" height="150" fill={`url(#dots-${h})`} />
      <ellipse cx="100" cy="140" rx={62 * scale} ry="7" fill={dark} opacity="0.22" />
      <g transform={`translate(100 140) scale(${scale}) rotate(${tilt}) translate(-100 -140)`}>
        {cls === 'machine' && <g>
          <path d="M100 6v22" stroke={dark} strokeWidth="4" /><circle cx="100" cy="8" r="6" fill="#ff4f12" />
          <rect x="44" y="28" width="112" height="84" rx="10" fill={c} stroke={dark} strokeWidth="4" />
          <rect x="44" y="28" width="112" height="22" rx="10" fill="#fff" opacity="0.18" />
          <rect x="58" y="48" width="84" height="34" rx="6" fill={dark} />
          {eyeRow(65, 26, 9)}
          <path d="M66 98h68" stroke={dark} strokeWidth="5" strokeDasharray="8 6" />
          <rect x="60" y="112" width="18" height="26" fill={dark} /><rect x="122" y="112" width="18" height="26" fill={dark} />
        </g>}
        {cls === 'beast' && <g>
          <path d="M52 52 40 14l34 24M148 52l12-38-34 24" fill={c} stroke={dark} strokeWidth="4" strokeLinejoin="round" />
          <path d="M100 26c40 0 62 30 62 62 0 28-22 50-62 50s-62-22-62-50c0-32 22-62 62-62Z" fill={c} stroke={dark} strokeWidth="4" />
          <path d="M60 60c10-16 28-24 40-24" stroke="#fff" strokeOpacity="0.3" strokeWidth="8" fill="none" strokeLinecap="round" />
          {eyeRow(74, 28, 10)}
          <path d="M66 104c20 14 48 14 68 0" fill={dark} />
          <path d="M74 106l5 10 5-9M116 107l5 9 5-10" fill="#f6f1e6" />
        </g>}
        {cls === 'program' && <g>
          <rect x="34" y="20" width="132" height="96" rx="6" fill="#f6f1e6" stroke={dark} strokeWidth="4" />
          <rect x="34" y="20" width="132" height="18" rx="6" fill={c} stroke={dark} strokeWidth="4" />
          <circle cx="46" cy="29" r="3.5" fill="#ff4f12" /><circle cx="57" cy="29" r="3.5" fill={dark} />
          {eyeRow(68, 30, 11)}
          <path d="M70 96c10 6 50 6 60 0" stroke={dark} strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M66 116l-10 22M100 116v22M134 116l10 22" stroke={c} strokeWidth="5" strokeLinecap="round" />
        </g>}
        {cls === 'freak' && <g>
          {[-54, -28, 0, 28, 54].map((dx, i) => <path key={i} d={`M${100 + dx} 100q${dx / 3} 22 ${dx / 2 + (i % 2 ? 8 : -8)} 36`} stroke={c} strokeWidth="9" fill="none" strokeLinecap="round" />)}
          <circle cx="100" cy="66" r="52" fill={c} stroke={dark} strokeWidth="4" />
          <circle cx="100" cy="66" r="32" fill="#f6f1e6" stroke={dark} strokeWidth="3" />
          <circle cx="104" cy="68" r="15" fill={dark} /><circle cx="110" cy="62" r="4" fill="#fff" />
          {eyes > 1 && <circle cx="58" cy="34" r="9" fill="#f6f1e6" stroke={dark} strokeWidth="3" />}
          {eyes > 2 && <circle cx="146" cy="36" r="7" fill="#f6f1e6" stroke={dark} strokeWidth="3" />}
        </g>}
      </g>
    </svg>
  );
}

export function Die({ n }: { n: number }) {
  const pips: Record<number, [number, number][]> = { 1: [[12, 12]], 2: [[7, 7], [17, 17]], 3: [[7, 7], [12, 12], [17, 17]], 4: [[7, 7], [17, 7], [7, 17], [17, 17]], 5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]], 6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]] };
  return <svg viewBox="0 0 24 24" className="die" role="img" aria-label={`die showing ${n}`}><rect x="1" y="1" width="22" height="22" rx="4" fill="#f6f1e6" stroke="#151515" strokeWidth="1.5" />{(pips[n] ?? []).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.1" fill="#151515" />)}</svg>;
}
