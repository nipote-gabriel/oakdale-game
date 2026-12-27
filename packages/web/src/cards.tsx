import type { Catalog } from '@olj/engine';
import { ClassIcon, MonsterArt, SuitIcon, SUIT_COLOR } from './art';
import { CLASS_NAMES, money, SHOOTOUT_TEXT, SUIT_NAMES } from './text';

export function MonsterPoster({ cards, id, threat, adjusted, bounty, hidden }: { cards: Catalog; id: string; threat: number | null; adjusted: number | null; bounty: number; hidden: boolean }) {
  const m = cards.monsters[id];
  const kws = m.keywords.map((k) => ({ k, text: keywordText(k) }));
  return (
    <article className="poster" aria-label={`Wanted: ${m.name}`}>
      <header><span className="wanted">Wanted</span><span className="size">{m.size}</span></header>
      <MonsterArt id={m.id} cls={m.class} size={m.size} />
      <h2>{m.name}</h2>
      <div className="tags"><ClassIcon cls={m.class} size={22} /><span>{CLASS_NAMES[m.class]}</span></div>
      <div className="stats">
        <div><small>Threat</small><b>{hidden || threat === null ? '??' : adjusted ?? threat}</b>{!hidden && adjusted !== null && adjusted !== threat && <em>printed {threat}</em>}</div>
        <div><small>Bounty</small><b>{money(bounty)}</b></div>
      </div>
      {m.abilityText !== 'None' && <p className="ability">{m.abilityText.replace(/\s*(Bite|Hoard)\.?$/i, '')}</p>}
      {kws.map(({ k, text }) => <p key={k} className="ability"><b>{k[0].toUpperCase() + k.slice(1)}:</b> {text}</p>)}
      <p className="flavor">{m.flavor}</p>
    </article>
  );
}

function keywordText(k: string) {
  if (k === 'bite') return 'if a deal falls short, the hunter who added the least dies.';
  if (k === 'hoard') return 'when caught, every hunter who was paid draws a resource.';
  return k;
}

export function HunterCard({ cards, id, onClick, selected, small, owner }: { cards: Catalog; id: string; onClick?: () => void; selected?: boolean; small?: boolean; owner?: string }) {
  const h = cards.hunters[id];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`hunter${selected ? ' selected' : ''}${small ? ' small' : ''}`} onClick={onClick} style={{ ['--suit' as string]: SUIT_COLOR[h.suit] }} aria-pressed={onClick ? !!selected : undefined}>
      <div className="hunter-top"><SuitIcon suit={h.suit} size={small ? 16 : 20} /><span className="hname">{h.name}</span><span className="power" title="Power">{h.power}</span></div>
      {owner && <div className="owner">{owner}</div>}
      <div className="hits">
        {h.hits.map((r, i) => <span key={i}><small>Roll {i + 1}</small>{r.length ? r.join(' ') : '–'}</span>)}
      </div>
      {!small && h.rulesText !== 'None' && <p>{h.rulesText}</p>}
    </Tag>
  );
}

export function GearCard({ cards, id, value, onClick, selected, flush, faceDown, mini }: { cards: Catalog; id: string; value?: number; onClick?: () => void; selected?: boolean; flush?: boolean; faceDown?: boolean; mini?: boolean }) {
  if (faceDown) return <div className="gear back" aria-label="face-down gear card" />;
  const g = cards.gear[id];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`gear${selected ? ' selected' : ''}${flush ? ' flush' : ''}${mini ? ' mini' : ''}`} onClick={onClick} style={{ ['--suit' as string]: SUIT_COLOR[g.suit] }}
      aria-label={`${SUIT_NAMES[g.suit]} ${g.number}${value !== undefined ? `, counts as ${value}` : ''}`} title={g.shootout ? SHOOTOUT_TEXT[g.shootout] : undefined}>
      <span className="num">{g.number}</span>
      <SuitIcon suit={g.suit} size={22} />
      <span className="suit">{g.shootout ? g.shootout[0].toUpperCase() + g.shootout.slice(1) : SUIT_NAMES[g.suit]}</span>
      {value !== undefined && <span className={`val${value > g.number ? ' up' : value < g.number ? ' down' : ''}`}>{value}</span>}
    </Tag>
  );
}

export function TraitCard({ cards, id, index, faceUp }: { cards: Catalog; id: string | null; index: number; faceUp: boolean }) {
  if (!id) return <div className="trait back"><small>Trait {index}</small><b>Face down</b><span>Revealed when the deal is agreed</span></div>;
  const t = cards.traits[id];
  return <div className={`trait${faceUp ? '' : ' peeked'}`}><small>Trait {index}{faceUp ? '' : ' · you peeked'}</small><b>{t.name}</b><span>{t.rulesText}</span></div>;
}

export function ResourceCard({ cards, id, uses, onClick, label }: { cards: Catalog; id: string; uses?: number; onClick?: () => void; label?: string }) {
  const r = cards.resources[id];
  return (
    <div className="resource">
      <b>{r.name}</b>{uses !== undefined && r.uses > 1 && <small> · {uses} uses</small>}
      <span>{r.rulesText}</span>
      {onClick && <button className="btn small" onClick={onClick}>{label ?? 'Use'}</button>}
    </div>
  );
}
