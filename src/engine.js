// Rule-based outfit engine. No network, no AI service: every score is explainable.
import { COLORS } from './config.js';

export const SLOTS = ['top','layer','bottom','shoes','accessory'];
export const SLOT_LABEL = { top:'Top', layer:'Layer', bottom:'Bottom', shoes:'Shoes', accessory:'Accessory' };
const OUTER = new Set(['Jackets','Coats']);
const DRESSY = new Set(['Formal','Dinner','Special Occasion','Smart Casual']);

export function slotOf(item) {
  if (item.category === 'Shoes') return 'shoes';
  if (item.category === 'Accessories') return 'accessory';
  if (['Trousers','Jeans','Shorts'].includes(item.category)) return 'bottom';
  if (OUTER.has(item.category) || item.type === 'Zip hoodie') return 'layer';
  return 'top';
}

export const isAvailable = i => !i.laundry && !i.review;

export function seasonFor(date = new Date()) {
  const m = date.getMonth();
  return m < 2 || m === 11 ? 'Winter' : m < 5 ? 'Spring' : m < 8 ? 'Summer' : 'Autumn';
}

export function band(temp) {
  if (temp >= 28) return 'hot';
  if (temp >= 22) return 'warm';
  if (temp >= 17) return 'mild';
  if (temp >= 11) return 'cool';
  return 'cold';
}
// How much total warmth (top + layer) suits each band.
const TARGET = { hot:1, warm:1.4, mild:3.2, cool:4.8, cold:6.5 };

/** ctx: { temp, rainy, windy, season, occasion } */
export function weatherOk(item, ctx) {
  const b = band(ctx.temp), slot = slotOf(item), w = item.warmth ?? 2;
  if (b === 'hot') {
    if (slot === 'layer') return false;
    if (slot === 'top' && w > 1) return false;
    if (slot === 'bottom' && item.type === 'Sweatpants') return false;
  }
  if (b === 'warm') {
    if (w >= 3 && slot !== 'bottom') return false;
    if (item.type === 'Sweatpants') return false;
  }
  if (b === 'mild' && w >= 4) return false;
  if ((b === 'cold' || b === 'cool') && item.category === 'Shorts') return false;
  if (ctx.rainy && item.type === 'Denim jacket') return false;
  return true;
}

export function occasionOk(item, occasion) {
  if (!occasion || !item.occasions?.length) return true;
  return item.occasions.includes(occasion);
}

function colourScore(items) {
  const worn = items.filter(i => i.category !== 'Accessories');
  const accents = worn.filter(i => COLORS[i.color]?.tone === 'accent').length;
  let s = accents === 0 ? 6 : accents === 1 ? 7 : -12;
  const get = slot => worn.find(i => slotOf(i) === slot);
  const top = get('top'), bottom = get('bottom'), layer = get('layer'), shoes = get('shoes');
  const light = i => COLORS[i.color]?.light ?? 2;
  if (top && bottom) {
    if (Math.abs(light(top) - light(bottom)) >= 2) s += 5;
    else if (top.color === bottom.color) s += top.color === 'Black' ? 1 : -4;
  }
  if (top && layer) s += top.color === layer.color ? -2 : Math.abs(light(top) - light(layer)) >= 1 ? 3 : 0;
  const pair = [top?.color, bottom?.color, layer?.color];
  if (pair.includes('Navy') && pair.includes('Black')) s -= 2;
  if (shoes && light(shoes) === 3) s += 1;
  return s;
}

export function scoreOutfit(items, ctx) {
  let s = 20 + colourScore(items);
  const b = band(ctx.temp);
  const top = items.find(i => slotOf(i) === 'top');
  const layer = items.find(i => slotOf(i) === 'layer');
  const warmth = (top?.warmth ?? 0) + (layer?.warmth ?? 0);
  s -= Math.abs(warmth - TARGET[b]) * 4;
  for (const i of items) {
    if (ctx.season && i.seasons?.length && !i.seasons.includes(ctx.season)) s -= 4;
    if (!weatherOk(i, ctx)) s -= 40;
    if (ctx.occasion && !occasionOk(i, ctx.occasion)) s -= 25;
  }
  if (ctx.rainy) s += layer ? (layer.rain ? 10 : -4) : -8;
  if (ctx.windy && layer) s += 3;
  if (DRESSY.has(ctx.occasion)) {
    if (top?.category === 'Shirts') s += 6;
    if (top?.type === 'Polo') s += 3;
    if (layer?.type === 'Blazer') s += 8;
    if (items.some(i => i.type === 'Running shoes')) s -= 8;
  }
  if (ctx.occasion === 'Sporty' && items.some(i => i.type === 'Running shoes')) s += 6;
  if (layer?.type === 'Blazer' && (top?.category === 'Hoodies' || items.some(i => i.type === 'Sweatpants'))) s -= 30;
  if (top?.category === 'Hoodies' && layer?.category === 'Hoodies') s -= 12;
  if (top?.category === 'Shirts' && items.some(i => i.type === 'Sweatpants')) s -= 20;
  return s;
}

export const keyOf = items => items.map(i => i.id).sort().join('|');
export const isComplete = items => ['top','bottom','shoes'].every(s => items.some(i => slotOf(i) === s));

/**
 * Build a coordinated outfit. `locked` pieces are always kept.
 * `history` is a list of recent outfit keys to avoid repeating.
 * Returns { items, missing, key } — never contains anything outside `wardrobe`.
 */
export function generate(wardrobe, ctx, { history = [], locked = [], spread = 8, rng = Math.random } = {}) {
  // Items in the laundry or awaiting review are never worn, even if passed in as locked.
  wardrobe = wardrobe.filter(isAvailable);
  locked = locked.filter(isAvailable);
  const b = band(ctx.temp);
  const taken = new Set(locked.map(slotOf));
  const recent = new Map();
  history.slice(-6).forEach((k, n) => k.split('|').forEach(id => recent.set(id, n + 1)));
  // If nothing owned fits a required slot, fall back to the closest owned piece and say so.
  const relaxed = [];
  const pool = slot => {
    const mine = wardrobe.filter(i => slotOf(i) === slot);
    const exact = mine.filter(i => weatherOk(i, ctx) && occasionOk(i, ctx.occasion));
    if (exact.length || !ctx.occasion || !['top','bottom','shoes'].includes(slot)) return exact;
    let near = mine.filter(i => occasionOk(i, ctx.occasion) && (i.warmth ?? 2) <= 2 && ['hot','warm'].includes(b));
    if (!near.length) near = mine.filter(i => weatherOk(i, ctx));
    if (near.length) relaxed.push(slot);
    return near;
  };
  const options = slot => {
    if (taken.has(slot)) return [locked.find(i => slotOf(i) === slot)];
    const p = pool(slot);
    if (slot === 'layer') {
      if (b === 'hot') return [null];
      if (b === 'warm' && !ctx.rainy && !ctx.windy) return [null];
      return p.length ? (b === 'mild' ? [null, ...p] : p) : [null];
    }
    return p.length ? p : [null];
  };
  const tops = options('top'), layers = options('layer'), bottoms = options('bottom'), shoes = options('shoes');
  const extra = locked.filter(i => slotOf(i) === 'accessory');
  const all = [];
  for (const t of tops) for (const l of layers) for (const bo of bottoms) for (const sh of shoes) {
    const items = [t, l, bo, sh, ...extra].filter(Boolean);
    let score = scoreOutfit(items, ctx);
    for (const i of items) if (!taken.has(slotOf(i)) && recent.has(i.id)) score -= slotOf(i) === 'shoes' ? 0.5 : 2;
    all.push({ items, score, key: keyOf(items) });
  }
  all.sort((a, z) => z.score - a.score);
  let fresh = all.filter(o => !history.includes(o.key));
  if (!fresh.length) fresh = all.filter(o => o.key !== history.at(-1));
  if (!fresh.length) fresh = all;
  const best = fresh[0]?.score ?? 0;
  // Pick by top first so large categories (e.g. black tees x many jackets) don't dominate.
  const good = fresh.filter(o => o.score >= best - spread);
  const byTop = new Map();
  for (const o of good) {
    const id = o.items.find(i => slotOf(i) === 'top')?.id;
    if (!byTop.has(id)) byTop.set(id, []);
    byTop.get(id).push(o);
  }
  const groups = [...byTop.values()];
  const group = groups[Math.floor(rng() * groups.length)] || [];
  const pick = group[Math.floor(rng() * group.length)] || { items: [], key: '' };
  const missing = ['top','bottom','shoes'].filter(s => !pick.items.some(i => slotOf(i) === s));
  return { items: order(pick.items), missing, relaxed, key: pick.key };
}

export const order = items => [...items].sort((a, z) => SLOTS.indexOf(slotOf(a)) - SLOTS.indexOf(slotOf(z)));

/** Ranked alternatives for one slot, scored against the rest of the outfit. */
export function suggestions(wardrobe, current, slot, ctx) {
  const rest = current.filter(i => slotOf(i) !== slot);
  return wardrobe
    .filter(i => slotOf(i) === slot && isAvailable(i))
    .map(item => ({ item, score: scoreOutfit([...rest, item], ctx), fits: weatherOk(item, ctx) && occasionOk(item, ctx.occasion) }))
    .sort((a, z) => Number(z.fits) - Number(a.fits) || z.score - a.score);
}

export function explain(items, ctx) {
  if (!items.length) return '';
  const get = s => items.find(i => slotOf(i) === s);
  const top = get('top'), layer = get('layer'), bottom = get('bottom'), shoes = get('shoes');
  const low = i => i.color.toLowerCase();
  const out = [];
  const b = band(ctx.temp);
  const feel = { hot:'Hot', warm:'Warm', mild:'Mild', cool:'Cool', cold:'Cold' }[b];
  if (layer) out.push(`${feel} at ${Math.round(ctx.temp)}°, so the ${layer.type.toLowerCase()} goes over the ${top ? top.type.toLowerCase() : 'base'}.`);
  else out.push(`${feel} at ${Math.round(ctx.temp)}°, so no extra layer.`);
  if (top && bottom) {
    const diff = Math.abs((COLORS[top.color]?.light ?? 2) - (COLORS[bottom.color]?.light ?? 2));
    const accent = [top, layer, bottom].filter(Boolean).find(i => COLORS[i.color]?.tone === 'accent');
    if (accent) out.push(`The ${low(accent)} is the one accent; everything else stays neutral.`);
    else if (diff >= 2) out.push(`${top.color} against ${low(bottom)} gives clear contrast.`);
    else out.push(`${top.color} and ${low(bottom)} make a calm, tonal base.`);
  }
  if (shoes) out.push(`Finished with the ${shoes.name}.`);
  if (ctx.rainy) {
    out.push(layer?.rain ? 'The outer layer can take light rain.' : 'Nothing here is marked rain-friendly, so take an umbrella.');
    if (shoes && (COLORS[shoes.color]?.light ?? 0) === 3) out.push('Watch the light shoes on wet ground.');
  }
  return out.join(' ');
}
