import test from 'node:test';
import assert from 'node:assert';
import { generate, slotOf, suggestions, weatherOk, isComplete } from '../src/engine.js';

// Fake fixtures: the real wardrobe is private and never committed.
const mk = (id, category, type, color, warmth, extra = {}) => ({ id, name: id, category, type, color, warmth, seasons: [], occasions: [], ...extra });
const W = [
  mk('tee', 'T-shirts', 'T-shirt', 'White', 1), mk('tee2', 'T-shirts', 'T-shirt', 'Black', 1),
  mk('hoodie', 'Hoodies', 'Pullover hoodie', 'Navy', 3), mk('puffer', 'Jackets', 'Puffer jacket', 'Black', 5),
  mk('shell', 'Jackets', 'Windbreaker', 'Black', 2, { rain: true }), mk('jeans', 'Jeans', 'Jeans', 'Denim', 2),
  mk('chino', 'Trousers', 'Chinos', 'Beige', 2), mk('shoe', 'Shoes', 'Sneakers', 'White', 1),
];

test('outfits are complete, use only owned pieces, one per slot', () => {
  for (const temp of [5, 14, 19, 25, 35]) for (let n = 0; n < 40; n++) {
    const { items } = generate(W, { temp, season: 'Winter' });
    assert.ok(isComplete(items), `incomplete at ${temp}`);
    assert.ok(items.every(i => W.includes(i)));
    assert.strictEqual(new Set(items.map(slotOf)).size, items.length);
  }
});
test('no heavy clothing in heat, warm layer in cold', () => {
  for (let n = 0; n < 50; n++) {
    assert.ok(generate(W, { temp: 36 }).items.every(i => i.warmth <= 2 && slotOf(i) !== 'layer'));
    assert.ok(generate(W, { temp: 6 }).items.some(i => i.id === 'puffer' || i.id === 'hoodie'));
  }
});
test('rain prefers the rain-friendly layer', () => {
  assert.ok(generate(W, { temp: 19, rainy: true }, { spread: 0 }).items.some(i => i.id === 'shell'));
});
test('locked pieces stay and recent outfits do not repeat', () => {
  let history = [];
  for (let n = 0; n < 2; n++) {
    const r = generate(W, { temp: 25 }, { history, locked: [W[6]] });
    assert.ok(r.items.includes(W[6]));
    assert.ok(!history.includes(r.key));
    history.push(r.key);
  }
});
test('suggestions rank only the requested slot; occasion filter is optional', () => {
  assert.ok(suggestions(W, [W[0]], 'bottom', { temp: 25 }).every(x => slotOf(x.item) === 'bottom'));
  assert.ok(isComplete(generate(W, { temp: 25, occasion: 'Dinner' }).items));
  assert.strictEqual(weatherOk(W[3], { temp: 34 }), false);
});
test('missing categories are reported, never invented', () => {
  assert.deepStrictEqual(generate([W[0]], { temp: 25 }).missing, ['bottom', 'shoes']);
});

test('laundry items are never recommended, and come back when returned', () => {
  const dirty = W.map(i => (i.id === 'jeans' || i.id === 'tee' ? { ...i, laundry: true } : i));
  for (let n = 0; n < 60; n++) {
    const { items } = generate(dirty, { temp: 25 }, { locked: [dirty[5]] });
    assert.ok(items.every(i => !i.laundry));
  }
  assert.ok(suggestions(dirty, [], 'bottom', { temp: 25 }).every(x => x.item.id !== 'jeans'));
  assert.ok(suggestions(W, [], 'bottom', { temp: 25 }).some(x => x.item.id === 'jeans'));
});

test('items waiting for review are not recommended', () => {
  const held = W.map(i => (i.id === 'shoe' ? { ...i, review: true } : i));
  assert.deepStrictEqual(generate(held, { temp: 25 }).missing, ['shoes']);
});
