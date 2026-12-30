import { useCallback, useEffect, useMemo, useState } from 'react';
import { CATEGORIES, COLORS, CONDITIONS, OCCASIONS, SEASONS } from './config.js';
import { generate, suggestions, explain, order, occasionOk, weatherOk, slotOf, seasonFor, isComplete, SLOTS, SLOT_LABEL } from './engine.js';
import { loadItems, putItem, putMany, deleteItem, parsePack, mergePack, exportPack, processPhoto, local } from './store.js';
import { fetchWeather } from './weather.js';
import { Icon, Swatch, Wash, Outfit, OccasionChips, Sheet } from './ui.jsx';

const TABS = [['home', 'Today'], ['closet', 'Closet'], ['build', 'Build'], ['surprise', 'Surprise']];
const DEFAULT_WEATHER = { temp: 20, rainy: false, windy: false, label: 'Cloudy', auto: false };

export default function App() {
  const [items, setItems] = useState(null);
  const [tab, setTab] = useState(() => (TABS.some(t => t[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'home'));
  const [weather, setWeather] = useState(() => {
    const w = local.get('weather', DEFAULT_WEATHER);
    // Saved weather goes stale: live readings after 1 hour, manual ones after 12.
    return w.at && Date.now() - w.at > (w.auto ? 36e5 : 432e5) ? { ...DEFAULT_WEATHER, stale: true } : w;
  });
  const [season, setSeason] = useState('');
  const [occasion, setOccasion] = useState('');
  const [build, setBuild] = useState(() => local.get('build', []));
  const [viewing, setViewing] = useState(null);
  const [error, setError] = useState('');
  const [laundryView, setLaundryView] = useState(false);
  const [toast, setToast] = useState(null);

  const refresh = useCallback(() => loadItems().then(setItems).catch(() => { setItems([]); setError('This browser is blocking storage. Turn off private mode and reload.'); }), []);
  useEffect(() => { refresh(); navigator.storage?.persist?.(); }, [refresh]);
  useEffect(() => {
    const on = () => { const h = location.hash.slice(1) || 'home'; if (TABS.some(t => t[0] === h)) setTab(h); };
    addEventListener('hashchange', on); return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { scrollTo(0, 0); }, [tab]);
  useEffect(() => { local.set('build', build); }, [build]);

  const go = t => { location.hash = t; setTab(t); };
  const saveWeather = w => { const next = { ...w, at: Date.now(), stale: false }; setWeather(next); local.set('weather', next); };
  const ctx = useMemo(() => ({ ...weather, season: season || seasonFor(), occasion }), [weather, season, occasion]);
  const byId = useMemo(() => new Map((items || []).map(i => [i.id, i])), [items]);
  const buildItems = order(build.map(id => byId.get(id)).filter(i => i && !i.laundry));
  const available = useMemo(() => (items || []).filter(i => !i.laundry), [items]);
  const laundry = useMemo(() => (items || []).filter(i => i.laundry), [items]);

  // Laundry is a temporary flag on the saved item; nothing is deleted.
  const setLaundry = async (list, value) => {
    try {
      await putMany(list.map(i => ({ ...i, laundry: value })));
      await refresh();
      setError('');
    } catch { setError('Could not save that. The phone may be out of storage.'); }
  };
  const wash = async item => {
    setBuild(b => b.filter(id => id !== item.id));
    await setLaundry([item], true);
    setToast({ text: `${item.name} moved to Laundry`, undo: () => setLaundry([item], false) });
  };
  const unwash = list => { setToast(null); return setLaundry(list, false); };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);

  const importFile = async file => {
    try { await putMany(mergePack(parsePack(await file.text()), await loadItems())); setError(''); await refresh(); }
    catch (e) { setError(e instanceof SyntaxError ? 'That file is not a wardrobe file.' : e.message); }
  };
  const startWith = item => { setBuild([item.id]); history.back(); setTimeout(() => go('build'), 50); };

  if (items === null) return <main className="loading">Opening your closet…</main>;

  const shared = { items: available, laundry, wash, ctx, weather, saveWeather, season, setSeason, occasion, setOccasion, open: setViewing, go };

  return (
    <>
      <header className="top">
        <img src="./brand-icon.png" alt="Omar Osama" width="102" height="34" />
        <span>MY CLOSET</span>
      </header>
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        {!items.length ? <Welcome importFile={importFile} add={() => setViewing({ isNew: true })} />
          : tab === 'closet' ? <Closet {...shared} all={items} unwash={unwash} importFile={importFile} view={laundryView} setView={setLaundryView} />
          : tab === 'build' ? <Builder {...shared} selected={buildItems} setBuild={setBuild} />
          : tab === 'surprise' ? <Surprise {...shared} setBuild={setBuild} />
          : <Home {...shared} setBuild={setBuild} showLaundry={() => { setLaundryView(true); go('closet'); }} />}
      </main>
      <nav className="tabs" aria-label="Main">
        {TABS.map(([id, label]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}><Icon name={id} /><span>{label}</span></button>
        ))}
      </nav>
      {viewing && <ItemSheet key={viewing.id || 'new'} item={viewing} onClose={() => setViewing(null)} onStart={startWith} onSaved={refresh} onWash={wash} onReturn={i => unwash([i])} />}
      {toast && <div className="toast" role="status"><span>{toast.text}</span><button onClick={() => { toast.undo(); setToast(null); }}>Undo</button></div>}
    </>
  );
}

function Welcome({ importFile, add }) {
  return (
    <section className="welcome">
      <img src="./logo-stacked.png" alt="Omar Osama" width="180" />
      <h1>Load your wardrobe</h1>
      <p>Your photos are kept on this phone only. Choose your <b>my-closet-wardrobe.json</b> file once.</p>
      <FilePick label="Choose wardrobe file" accept=".json,application/json" onFile={importFile} primary />
      <button className="btn" onClick={add}>Or add items one by one</button>
    </section>
  );
}

const FilePick = ({ label, accept, onFile, primary }) => (
  <label className={`btn file ${primary ? 'primary' : ''}`}>{label}
    <input type="file" accept={accept} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f); }} />
  </label>
);

function WeatherBar({ weather, saveWeather, season, setSeason, ctx }) {
  const [openPanel, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const locate = async () => {
    setBusy(true); setMsg('');
    try { saveWeather(await fetchWeather()); local.set('useLocation', true); }
    catch (e) { setMsg(e.message); setOpen(true); }
    setBusy(false);
  };
  // Refresh automatically only if location was already granted by an earlier tap.
  useEffect(() => { if (local.get('useLocation', false) && (weather.auto ? Date.now() - weather.at > 18e5 : !weather.at)) locate(); }, []);
  const manual = patch => saveWeather({ ...weather, auto: false, label: weather.auto ? (weather.rainy ? 'Rainy' : 'Cloudy') : weather.label, ...patch });
  const pick = c => {
    if (c === 'Windy') return manual({ windy: !weather.windy });
    manual({ label: c, rainy: c === 'Rainy' });
  };
  return (
    <section className="weather">
      <button className="weather-now" onClick={() => setOpen(!openPanel)} aria-expanded={openPanel}>
        <b>{Math.round(weather.temp)}°</b>
        <span>{weather.label}{weather.windy ? ', windy' : ''}<small>{weather.auto ? `Feels like · air ${Math.round(weather.air)}° · Open-Meteo` : weather.at ? 'Set by you' : 'Not set yet, using 20°'}</small></span>
        <em>{openPanel ? 'Done' : 'Change'}</em>
      </button>
      {!weather.auto && <button className="link" onClick={locate} disabled={busy}>{busy ? 'Getting weather…' : 'Use my location for live weather'}</button>}
      {msg && <p className="error" role="alert">{msg}</p>}
      {openPanel && (
        <div className="weather-panel">
          <label>Temperature: <b>{Math.round(weather.temp)}°C</b>
            <input type="range" min="0" max="45" value={Math.round(weather.temp)} onChange={e => manual({ temp: +e.target.value })} />
          </label>
          <div className="chips wrap">
            <button onClick={() => manual({ temp: 8 })}>Cold</button>
            <button onClick={() => manual({ temp: 33 })}>Hot</button>
            {CONDITIONS.map(c => {
              const on = c === 'Windy' ? weather.windy : !weather.auto && weather.label === c;
              return <button key={c} className={on ? 'on' : ''} aria-pressed={on} onClick={() => pick(c)}>{c}</button>;
            })}
          </div>
          <label>Season
            <select value={season} onChange={e => setSeason(e.target.value)}>
              <option value="">Automatic ({seasonFor()})</option>
              {SEASONS.map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          {weather.auto && <button className="link" onClick={locate}>Refresh live weather</button>}
        </div>
      )}
    </section>
  );
}

/** Keeps one generated outfit per screen and a shared history so results rotate. */
function useOutfit(items, ctx, slotName, spread) {
  const [ids, setIds] = useState(() => local.get(slotName, []));
  const make = useCallback((keep = []) => {
    const history = local.get('history', []);
    const r = generate(items, ctx, { history, spread, locked: keep });
    local.set('history', [...history, r.key].slice(-60));
    local.set(slotName, r.items.map(i => i.id));
    setIds(r.items.map(i => i.id));
  }, [items, ctx, slotName, spread]);
  const stamp = [Math.round(ctx.temp), ctx.rainy, ctx.season, ctx.occasion, new Date().toDateString()].join();
  useEffect(() => {
    const kept = ids.map(id => items.find(i => i.id === id)).filter(Boolean);
    const gap = ['top', 'bottom', 'shoes'].some(s => !kept.some(i => slotOf(i) === s) && items.some(i => slotOf(i) === s && weatherOk(i, ctx)));
    if (local.get(slotName + ':stamp') !== stamp || !ids.length) { local.set(slotName + ':stamp', stamp); make(); }
    else if (kept.length !== ids.length || gap) make(kept);
  }, [stamp, items]);
  return [order(ids.map(id => items.find(i => i.id === id)).filter(Boolean)), make];
}

function Missing({ outfit, ctx }) {
  const miss = ['top', 'bottom', 'shoes'].filter(s => !outfit.some(i => slotOf(i) === s));
  const relaxed = outfit.filter(i => ctx.occasion && !occasionOk(i, ctx.occasion)).map(i => SLOT_LABEL[slotOf(i)].toLowerCase());
  if (!miss.length) return relaxed.length ? <p className="error">You own nothing tagged {ctx.occasion.toLowerCase()} for this weather in: {relaxed.join(', ')}. Showing the closest match.</p> : null;
  return <p className="error">Nothing clean in your closet suits this {ctx.occasion ? `${ctx.occasion.toLowerCase()} ` : ''}weather for: {miss.map(s => SLOT_LABEL[s].toLowerCase()).join(', ')}. Change the occasion or weather.</p>;
}

function Home({ laundry, wash, showLaundry, items, ctx, weather, saveWeather, season, setSeason, occasion, setOccasion, open, go, setBuild }) {
  const [outfit, again] = useOutfit(items, ctx, 'today', 6);
  const now = new Date();
  return (
    <>
      <p className="meta date">{now.toLocaleDateString('en-GB', { weekday: 'long' })} · {now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <h1>What Should I Wear Today?</h1>
      <WeatherBar {...{ weather, saveWeather, season, setSeason, ctx }} />
      <OccasionChips value={occasion} onChange={setOccasion} />
      <Missing outfit={outfit} ctx={ctx} />
      <Outfit items={outfit} onOpen={open} onWash={wash} />
      <p className="why">{explain(outfit, ctx)}</p>
      <button className="btn primary" onClick={() => again()}>Generate Another Outfit</button>
      <button className="btn" onClick={() => { setBuild(outfit.map(i => i.id)); go('build'); }}>Build My Outfit</button>
      <button className="link center" onClick={() => go('closet')}>Open My Closet · {items.length} items</button>
      {laundry.length > 0 && <button className="link center" onClick={showLaundry}>{laundry.length} in Laundry</button>}
    </>
  );
}

function Surprise({ wash, items, ctx, weather, saveWeather, season, setSeason, occasion, setOccasion, open, go, setBuild }) {
  const [outfit, again] = useOutfit(items, ctx, 'surprise', 16);
  return (
    <>
      <h1>Surprise Me</h1>
      <p className="lead">Random, but still matched to colour, season, weather and occasion.</p>
      <WeatherBar {...{ weather, saveWeather, season, setSeason, ctx }} />
      <OccasionChips value={occasion} onChange={setOccasion} />
      <Missing outfit={outfit} ctx={ctx} />
      <Outfit items={outfit} onOpen={open} onWash={wash} />
      <p className="why">{explain(outfit, ctx)}</p>
      <button className="btn primary" onClick={() => again()}>Surprise Me Again</button>
      <button className="btn" onClick={() => { setBuild(outfit.map(i => i.id)); go('build'); }}>Edit in Builder</button>
    </>
  );
}

const Card = ({ item, onClick, note, children }) => (
  <div className="tile">
    <button className="tile-open" onClick={onClick}>
      <span className="tile-art"><img src={item.thumb} alt="" loading="lazy" decoding="async" /></span>
      <strong>{item.name}</strong>
      <span className="meta"><Swatch color={item.color} />{item.color} · {item.type}</span>
      <span className="meta">{item.seasons?.length === 4 ? 'All seasons' : item.seasons?.join(', ')}</span>
      {note && <span className="meta warn">{note}</span>}
    </button>
    {children}
  </div>
);

function Builder({ wash, items, ctx, occasion, setOccasion, open, selected, setBuild }) {
  const [picking, setPicking] = useState(null);
  const put = item => setBuild([...selected.filter(i => slotOf(i) !== slotOf(item)), item].map(i => i.id));
  const remove = item => setBuild(selected.filter(i => i.id !== item.id).map(i => i.id));
  const complete = () => setBuild(generate(items, ctx, { locked: selected, spread: 4 }).items.map(i => i.id));
  const emptySlots = SLOTS.filter(s => !selected.some(i => slotOf(i) === s) && items.some(i => slotOf(i) === s));
  return (
    <>
      <h1>Outfit Builder</h1>
      <p className="lead">{selected.length ? `Suggestions are ranked for ${Math.round(ctx.temp)}°.` : 'Start with any piece. Matches follow.'}</p>
      <OccasionChips value={occasion} onChange={setOccasion} />
      {selected.length > 0 && <Outfit items={selected} onOpen={open} onWash={wash} onReplace={setPicking} onRemove={remove} />}
      <div className="add-row">
        {emptySlots.map(s => <button key={s} className="slot" onClick={() => setPicking(s)}>+ {SLOT_LABEL[s]}</button>)}
      </div>
      {selected.length > 0 && (
        <>
          {isComplete(selected) && <p className="why">{explain(selected, ctx)}</p>}
          <button className="btn primary" onClick={complete} disabled={isComplete(selected)}>{isComplete(selected) ? 'Outfit complete' : 'Complete it for me'}</button>
          <button className="btn" onClick={() => setBuild([])}>Start over</button>
          {emptySlots.filter(s => s !== 'accessory').map(s => (
            <section key={s} className="strip">
              <h2>Goes with it: {SLOT_LABEL[s].toLowerCase()}</h2>
              <div>{suggestions(items, selected, s, ctx).filter(x => x.fits).slice(0, 8).map(x => <Card key={x.item.id} item={x.item} onClick={() => put(x.item)} />)}</div>
            </section>
          ))}
        </>
      )}
      {picking && (
        <Sheet title={`Choose ${SLOT_LABEL[picking].toLowerCase()}`} onClose={() => setPicking(null)}>
          <div className="grid">
            {suggestions(items, selected, picking, ctx).map(x => (
              <Card key={x.item.id} item={x.item} note={x.fits ? '' : 'Not ideal for this weather or occasion'} onClick={() => { put(x.item); history.back(); }} />
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

function Closet({ all, items, laundry, wash, unwash, view, setView, open, importFile }) {
  const [f, setF] = useState({ q: '', category: '', season: '', color: '', occasion: '' });
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const cats = CATEGORIES.filter(c => items.some(i => i.category === c));
  const colors = Object.keys(COLORS).filter(c => items.some(i => i.color === c));
  const q = f.q.trim().toLowerCase();
  const shown = items.filter(i =>
    (!f.category || i.category === f.category) && (!f.season || i.seasons.includes(f.season)) &&
    (!f.color || i.color === f.color) && (!f.occasion || i.occasions.includes(f.occasion)) &&
    (!q || `${i.name} ${i.type} ${i.category} ${i.color}`.toLowerCase().includes(q)));
  const select = (k, label, options) => (
    <select value={f[k]} onChange={set(k)} aria-label={label}><option value="">{label}</option>{options.map(o => <option key={o}>{o}</option>)}</select>
  );
  return (
    <>
      <div className="title-row">
        <h1>{view ? 'Laundry' : 'My Closet'}</h1>
        <button className="add" onClick={() => open({ isNew: true })}>+ Add item</button>
      </div>
      <div className="switch" role="group" aria-label="Show">
        <button aria-pressed={!view} onClick={() => setView(false)}>Closet <span className="meta">{items.length}</span></button>
        <button aria-pressed={view} onClick={() => setView(true)}><Icon name="washer" /> Laundry <span className="meta">{laundry.length}</span></button>
      </div>
      {view ? (
        <>
          {!laundry.length && <p className="lead empty">Nothing in the laundry. Use the washing-machine icon on any item.</p>}
          {laundry.length > 1 && <button className="btn" onClick={() => unwash(laundry)}>Return all to Closet</button>}
          <div className="grid">
            {laundry.map(i => (
              <Card key={i.id} item={i} onClick={() => open(i)}>
                <button className="return" onClick={() => unwash([i])}>Return to Closet</button>
              </Card>
            ))}
          </div>
        </>
      ) : (
        <>
          <input className="search" type="search" placeholder="Search name, colour, type" value={f.q} onChange={set('q')} aria-label="Search" />
          <div className="filters">
            {select('category', 'Category', cats)}{select('season', 'Season', SEASONS)}
            {select('color', 'Colour', colors)}{select('occasion', 'Occasion', OCCASIONS)}
          </div>
          <p className="meta">{shown.length} of {items.length} items</p>
          {cats.map(c => {
            const list = shown.filter(i => i.category === c);
            return list.length > 0 && (
              <section key={c}>
                <h2>{c} <span className="meta">{list.length}</span></h2>
                <div className="grid">{list.map(i => <Card key={i.id} item={i} onClick={() => open(i)}><Wash item={i} onWash={wash} /></Card>)}</div>
              </section>
            );
          })}
          {!shown.length && <p>No items match. <button className="link" onClick={() => setF({ q: '', category: '', season: '', color: '', occasion: '' })}>Clear filters</button></p>}
        </>
      )}
      <section className="manage">
        <h2>Manage</h2>
        <button className="btn" onClick={() => exportPack(all)}>Save a backup file</button>
        <FilePick label="Load a wardrobe or backup file" accept=".json,application/json" onFile={importFile} />
      </section>
    </>
  );
}

const WARMTH = ['', 'Very light', 'Light', 'Medium', 'Warm', 'Very warm'];

function ItemSheet({ item, onClose, onStart, onSaved, onWash, onReturn }) {
  const blank = { name: '', category: 'T-shirts', type: '', color: 'Black', warmth: 2, rain: false, seasons: [...SEASONS], occasions: [] };
  const [d, setD] = useState(item.isNew ? blank : item);
  const [editing, setEditing] = useState(!!item.isNew);
  const [msg, setMsg] = useState('');
  const set = patch => setD({ ...d, ...patch });
  const toggle = (k, v) => set({ [k]: d[k].includes(v) ? d[k].filter(x => x !== v) : [...d[k], v] });
  const photo = async file => {
    try { set(await processPhoto(file)); setMsg(''); }
    catch { setMsg('That photo format could not be read. Use JPG or PNG.'); }
  };
  const save = async () => {
    if (!d.image) return setMsg('Add a photo first.');
    if (!d.name.trim()) return setMsg('Give it a name.');
    const { isNew, ...rest } = d;
    try {
      await putItem({ ...rest, id: d.id || `item-${Date.now()}`, name: d.name.trim(), type: d.type.trim() || d.category });
      await onSaved(); history.back();
    } catch { setMsg('Could not save. The phone may be out of storage.'); }
  };
  const remove = async () => {
    if (!confirm(`Delete “${d.name}” from your closet?`)) return;
    await deleteItem(d.id); await onSaved(); history.back();
  };
  const checks = (k, options) => (
    <div className="chips wrap">{options.map(o => <button key={o} className={d[k].includes(o) ? 'on' : ''} aria-pressed={d[k].includes(o)} onClick={() => toggle(k, o)}>{o}</button>)}</div>
  );
  return (
    <Sheet title={item.isNew ? 'Add item' : d.name} onClose={onClose}>
      {d.image && <img className="hero" src={d.image} alt={d.name} />}
      {!editing ? (
        <>
          <dl>
            <dt>Category</dt><dd>{d.category}</dd><dt>Type</dt><dd>{d.type}</dd>
            <dt>Colour</dt><dd><Swatch color={d.color} />{d.color}</dd>
            <dt>Season</dt><dd>{d.seasons.join(', ') || 'Any'}</dd>
            <dt>Occasions</dt><dd>{d.occasions.join(', ') || 'Any'}</dd>
          </dl>
          {d.laundry ? (
            <button className="btn primary" onClick={async () => { await onReturn(d); history.back(); }}>Return to Closet</button>
          ) : (
            <>
              <button className="btn primary" onClick={() => onStart(d)}>Find matching pieces</button>
              <button className="btn" onClick={async () => { await onWash(d); history.back(); }}><Icon name="washer" />&nbsp;Move to Laundry</button>
            </>
          )}
          <button className="btn" onClick={() => setEditing(true)}>Edit details</button>
        </>
      ) : (
        <div className="form">
          <FilePick label={d.image ? 'Change photo' : 'Take or choose photo'} accept="image/*" onFile={photo} />
          <label>Name<input value={d.name} onChange={e => set({ name: e.target.value })} /></label>
          <label>Category<select value={d.category} onChange={e => set({ category: e.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Type<input value={d.type} placeholder="e.g. Polo, Zip hoodie, Loafers" onChange={e => set({ type: e.target.value })} /></label>
          <label>Main colour<select value={d.color} onChange={e => set({ color: e.target.value })}>{Object.keys(COLORS).map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Warmth<select value={d.warmth} onChange={e => set({ warmth: +e.target.value })}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{WARMTH[n]}</option>)}</select></label>
          <label className="check"><input type="checkbox" checked={d.rain} onChange={e => set({ rain: e.target.checked })} /> Fine in light rain</label>
          <p className="meta">Seasons</p>{checks('seasons', SEASONS)}
          <p className="meta">Occasions (none means any)</p>{checks('occasions', OCCASIONS)}
          {msg && <p className="error" role="alert">{msg}</p>}
          <button className="btn primary" onClick={save}>Save</button>
          {!item.isNew && <button className="link danger center" onClick={remove}>Delete item</button>}
        </div>
      )}
    </Sheet>
  );
}
