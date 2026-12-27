import type { Catalog } from '@olj/engine';
import { CLASSES } from '@olj/engine';
import { ClassIcon, MonsterArt, SuitIcon, SUIT_COLOR } from './art';
import { CLASS_NAMES, money, SUIT_NAMES } from './text';

/** A gear card, drawn like a playing card. `value` is what it counts for right now. */
export function GearCard({ cards, id, value, size = 'big', note }: { cards: Catalog; id: string; value?: number; size?: 'big' | 'small'; note?: string }) {
  const g = cards.gear[id];
  const changed = value !== undefined && value !== g.number;
  return (
    <div className={`pcard ${size}${value === 0 ? ' zero' : ''}`} style={{ ['--suit' as string]: SUIT_COLOR[g.suit] }} aria-label={`${SUIT_NAMES[g.suit]} ${g.number}${value !== undefined ? `, counts ${value}` : ''}`}>
      <span className="corner tl"><b>{g.number}</b><SuitIcon suit={g.suit} size={size === 'big' ? 16 : 12} /></span>
      <span className="pip"><SuitIcon suit={g.suit} size={size === 'big' ? 44 : 26} /></span>
      <span className="corner br"><b>{g.number}</b></span>
      {changed && <span className={`counts${value! > g.number ? ' up' : ' down'}`}>{value}</span>}
      {note && <span className="pnote">{note}</span>}
    </div>
  );
}

export const CardBack = ({ size = 'small' }: { size?: 'big' | 'small' | 'tiny' }) => <div className={`pcard back ${size}`} aria-hidden="true" />;

export function MonsterCard({ cards, id, threat, bounty, onClick }: { cards: Catalog; id: string; threat: number; bounty: number; onClick?: () => void }) {
  const m = cards.monsters[id];
  const cls = CLASSES[m.class];
  return (
    <button className="mcard" onClick={onClick} aria-label={`Wanted: ${m.name}. Threat ${threat}, bounty ${money(bounty)}`}>
      <span className="mc-top"><span>Wanted</span><span className="mc-size">{m.size}</span></span>
      <MonsterArt id={m.id} cls={m.class} size={m.size} />
      <b className="mc-name">{m.name}</b>
      <span className="mc-class"><ClassIcon cls={m.class} size={15} /> {CLASS_NAMES[m.class]}</span>
      <span className="mc-stats">
        <span><small>Threat</small><b className={threat !== m.threat ? 'changed' : ''}>{threat}</b></span>
        <span><small>Bounty</small><b className={bounty !== m.bounty ? 'changed' : ''}>{money(bounty)}</b></span>
      </span>
      <span className="mc-rule"><SuitIcon suit={cls.weakTo} size={14} /> +3 <span className="sep" /> <SuitIcon suit={cls.ignores} size={14} /> 0</span>
    </button>
  );
}

export function TraitCard({ cards, id, index }: { cards: Catalog; id: string | null; index: number }) {
  if (!id) return <div className="tcard empty"><small>Trait {index}</small><span>Flips after bid {index}</span></div>;
  const t = cards.traits[id];
  return <div className="tcard flip"><small>Trait {index}</small><b>{t.name}</b><span>{t.rulesText}</span></div>;
}

export function MonsterDetail({ cards, id }: { cards: Catalog; id: string }) {
  const m = cards.monsters[id];
  const cls = CLASSES[m.class];
  return (
    <article className="poster">
      <header><span className="wanted">Wanted</span><span className="size">{m.size}</span></header>
      <MonsterArt id={m.id} cls={m.class} size={m.size} />
      <h2>{m.name}</h2>
      <p className="flavor">{m.flavor}</p>
      <p><b>{CLASS_NAMES[m.class]}.</b> <SuitIcon suit={cls.weakTo} size={16} /> {SUIT_NAMES[cls.weakTo]} cards get +3. <SuitIcon suit={cls.ignores} size={16} /> {SUIT_NAMES[cls.ignores]} cards count 0.</p>
      <p>Printed Threat {m.threat}, bounty {money(m.bounty)}. Catch it with the best hand at or above the Threat.</p>
    </article>
  );
}
