import { useEffect, useRef } from 'react';
import { OCCASIONS, COLORS } from './config.js';
import { slotOf, SLOT_LABEL } from './engine.js';

const paths = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  closet: 'M12 7a2 2 0 1 1 2-2m-2 2v3l9 6v2H3v-2l9-6',
  build: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7',
  washer: 'M5 3h14v18H5zM5 7.500h14M8 5.300h.01M11 5.300h.01M12 17.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  surprise: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c2 0 3-1.500 4-3M13 10c1-2 2-3 4-3h3M18 4l3 3-3 3M18 14l3 3-3 3',
};
export const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
);

export const Swatch = ({ color }) => <i className="swatch" style={{ background: COLORS[color]?.hex }} />;

export const Wash = ({ item, onWash }) => (
  <button className="wash" onClick={() => onWash(item)} aria-label={`Move ${item.name} to Laundry`} title="Move to Laundry"><Icon name="washer" /></button>
);

/** Open composition: layer beside top, trousers below, shoes last. Then a plain key to the pieces. */
export function Outfit({ items, onOpen, onWash, onReplace, onRemove }) {
  if (!items.length) return null;
  const by = slot => items.find(i => slotOf(i) === slot);
  const piece = slot => {
    const i = by(slot);
    return i && (
      <button className={`look-${slot}`} onClick={() => onOpen(i)} key={i.id}>
        <img src={i.image} alt={i.name} decoding="async" />
      </button>
    );
  };
  return (
    <>
      <div className="look">
        {(by('layer') || by('top')) && <div className={`look-upper ${by('layer') && by('top') ? 'pair' : ''}`}>{piece('layer')}{piece('top')}</div>}
        {piece('bottom')}
        {(by('shoes') || by('accessory')) && <div className="look-feet">{piece('shoes')}{piece('accessory')}</div>}
      </div>
      <ul className="key">
        {items.map(i => (
          <li key={i.id}>
            <button className="key-name" onClick={() => onOpen(i)}><span className="meta">{SLOT_LABEL[slotOf(i)]}</span><strong>{i.name}</strong></button>
            {onReplace && <>
              <button className="link" onClick={() => onReplace(slotOf(i))} aria-label={`Replace ${i.name}`}>Replace</button>
              <button className="link" onClick={() => onRemove(i)} aria-label={`Remove ${i.name}`}>Remove</button>
            </>}
            <Wash item={i} onWash={onWash} />
          </li>
        ))}
      </ul>
    </>
  );
}

export function OccasionChips({ value, onChange }) {
  return (
    <div className="chips" role="group" aria-label="Occasion">
      {['Any', ...OCCASIONS].map(o => {
        const on = (value || 'Any') === o;
        return <button key={o} className={on ? 'on' : ''} aria-pressed={on} onClick={() => onChange(o === 'Any' ? '' : o)}>{o}</button>;
      })}
    </div>
  );
}

/** Bottom sheet. Android's back button closes it. */
export function Sheet({ title, onClose, children }) {
  const close = useRef(onClose);
  close.current = onClose;
  const ref = useRef(null);
  useEffect(() => {
    history.pushState({ sheet: true }, '');
    const pop = () => close.current();
    const key = e => e.key === 'Escape' && history.back();
    addEventListener('popstate', pop); addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { removeEventListener('popstate', pop); removeEventListener('keydown', key); document.body.style.overflow = ''; };
  }, []);
  return (
    <div className="backdrop" onClick={e => e.target === e.currentTarget && history.back()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header><h2>{title}</h2><button className="link" onClick={() => history.back()}>Close</button></header>
        {children}
      </div>
    </div>
  );
}
