// The starting wardrobe ships with the site (public/wardrobe). Your changes are saved on this device only (IndexedDB).
import { unlock } from './lock.js';

const DB = 'my-closet', STORE = 'items';
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(out?.result); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}
export const loadItems = () => tx('readonly', s => s.getAll());
export const putItem = item => tx('readwrite', s => s.put(item));
export const deleteItem = id => {
  local.set('removed', [...new Set([...local.get('removed', []), id])]); // so a preloaded item stays deleted
  return tx('readwrite', s => s.delete(id));
};
export const putMany = items => tx('readwrite', s => { items.forEach(i => s.put(i)); });

export function parsePack(text) {
  const data = JSON.parse(text);
  const items = data?.items;
  const ok = i => i && typeof i.id === 'string' && typeof i.name === 'string' && typeof i.category === 'string'
    && [i.thumb, i.image, ...(i.cut ? [i.cut] : [])].every(u => typeof u === 'string' && u.startsWith('data:image/'));
  if (data?.app !== 'my-closet' || !Array.isArray(items) || !items.every(ok)) throw new Error('Not a MY CLOSET wardrobe file.');
  return {
    // A wardrobe file with new cut-out photos updates pictures only. A backup restores everything.
    imagesOnly: data.images === 'transparent',
    items: items.map(i => ({ type: i.category, color: 'Black', warmth: 2, rain: false, seasons: [], occasions: [], ...i })),
  };
}

export function mergePack({ items, imagesOnly }, existing) {
  if (!imagesOnly) return items;
  const mine = new Map(existing.map(i => [i.id, i]));
  return items.map(i => {
    const old = mine.get(i.id);
    if (!old) return i;
    // Your edits win; pictures are replaced. An item you chose to keep is not sent back to review.
    // `was` lists earlier default values: a field you never edited takes the corrected one.
    const fixed = Object.fromEntries(Object.entries(i.was || {}).filter(([k, v]) => old[k] === v).map(([k]) => [k, i[k]]));
    return { ...old, ...fixed, thumb: i.thumb, image: i.image, cut: i.cut, color2: old.color2 ?? i.color2, review: !!i.review && !old.kept };
  });
}

/** Version of the locked wardrobe on the site that this device has not opened yet, or 0. */
export async function pendingWardrobe() {
  try {
    const res = await fetch('./wardrobe/version.json', { cache: 'no-cache' });
    if (!res.ok) return 0;
    const { version } = await res.json();
    return local.get('wardrobe', 0) === version ? 0 : version;
  } catch { return 0; } // offline: use what is already saved
}

/** Decrypt the wardrobe and copy it onto this device, keeping your edits and laundry. */
export async function openWardrobe(password, version) {
  const res = await fetch('./wardrobe/wardrobe.lock', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Could not download your wardrobe. Check the connection and try again.');
  const buffer = await res.arrayBuffer();
  let data;
  try { data = JSON.parse(await unlock(buffer, password)); }
  catch { throw new Error('That password is not right.'); }
  const mine = new Map((await loadItems()).map(i => [i.id, i]));
  const removed = new Set(local.get('removed', []));
  await putMany(data.items.filter(i => !removed.has(i.id)).map(i => {
    const old = mine.get(i.id);
    if (!old) return i;
    const fixed = Object.fromEntries(Object.entries(i.was || {}).filter(([k, v]) => old[k] === v).map(([k]) => [k, i[k]]));
    return { ...old, ...fixed, thumb: i.thumb, image: i.image, cut: i.cut, review: false };
  }));
  local.set('wardrobe', version);
}

export function exportPack(items) {
  const blob = new Blob([JSON.stringify({ app: 'my-closet', version: 1, items })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `my-closet-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Compress a phone photo into a thumbnail and a display size. Transparency is kept. */
export async function processPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const make = (max, q) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0, c.width, c.height);
    const webp = c.toDataURL('image/webp', q);
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
  };
  const out = { thumb: make(420, 0.8), full: make(1000, 0.86) };
  bmp.close();
  return out;
}
export const local = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('mc:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mc:' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
