// Opens a deployed (or previewed) MY CLOSET in a phone browser and exercises it with fake items.
import { chromium, devices } from 'playwright';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
const [url, sha = ''] = process.argv.slice(2);
const note = m => console.log(`::notice title=smoke::${m}`);
const fail = m => { console.log(`::error title=smoke::${m}`); process.exitCode = 1; };
const check = (ok, m) => (ok ? note(`PASS ${m}`) : fail(m));

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['Pixel 7'], permissions: ['geolocation'], geolocation: { latitude: 30.04, longitude: 31.24 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => m.type() === 'error' && errors.push(m.text()));
page.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
try {
  // The CDN can take a little while to serve a new deployment.
  for (let n = 0; ; n++) {
    await page.goto(`${url}?v=${Date.now()}`);
    await page.waitForTimeout(1500);
    const build = await page.evaluate(() => document.documentElement.dataset.build || '');
    if (!sha || build === sha.slice(0, 7)) break;
    if (n === 24) throw new Error(`Published build is "${build || 'not the app'}", expected ${sha.slice(0, 7)}`);
    await page.waitForTimeout(8000);
  }
  errors.length = 0;
  await page.reload();
  await page.getByText('Open my closet').waitFor();
  note('PASS app renders after refresh');
  const built = await page.evaluate(async () => (await (await fetch('./build.json', { cache: 'no-store' })).json()).build);
  check(built === await page.evaluate(() => document.documentElement.dataset.build), `page is the newest build (${built})`);
  // The password is not in the repo, so check the lock itself, then test the app with fake items.
  const manifest = JSON.parse(readFileSync('public/wardrobe/version.json', 'utf8'));
  for (const name of ['wardrobe', ...(manifest.additions ? ['additions'] : [])]) {
    const live = await page.evaluate(async file => {
      const bytes = await (await fetch(file, { cache: 'no-store' })).arrayBuffer();
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
    }, `./wardrobe/${name}.lock`);
    check(live === createHash('sha256').update(readFileSync(`public/wardrobe/${name}.lock`)).digest('hex'), `published ${name}.lock matches the repo`);
  }
  await page.getByLabel('Password').fill('not the password');
  await page.getByText('Open my closet').click();
  await page.getByText('That password is not right.').waitFor({ timeout: 30000 });
  note('PASS wrong password is refused');
  await page.route('**/wardrobe/version.json*', r => r.fulfill({ json: { version: 0 } }));
  await page.reload();
  await page.getByText('Load your wardrobe').waitFor();
  const image = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 80; c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#294653'; g.fillRect(10, 10, 60, 80); return c.toDataURL('image/png'); });
  const make = (id, category, type) => ({ id, name: `Test ${id}`, category, type, color: 'Navy', warmth: 2, rain: false, seasons: [], occasions: [], thumb: image, image, cut: image, cutThumb: image });
  const items = [make('tee', 'T-shirts', 'T-shirt'), make('tee2', 'T-shirts', 'T-shirt'), make('jacket', 'Jackets', 'Bomber jacket'), make('jeans', 'Jeans', 'Jeans'), make('shoes', 'Shoes', 'Sneakers')];
  await page.locator('input[type=file]').first().setInputFiles({ name: 'w.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'my-closet', version: 1, items })) });
  await page.locator('.key li').first().waitFor();
  check(await page.locator('.look img').count() >= 3, 'outfit recommendation');
  await page.getByText('Use my location for live weather').click();
  await page.getByText('Open-Meteo').waitFor({ timeout: 15000 }).then(() => note('PASS live weather from Open-Meteo'), () => console.log('::warning title=smoke::live weather did not load'));
  const tab = n => page.locator('.tabs button', { hasText: n }).click();
  await tab('Closet'); await page.locator('.tile').first().waitFor();
  check(await page.locator('.tile').count() === 5, 'closet lists items');
  check(await page.locator('.tile img').first().evaluate(i => i.complete && i.naturalWidth > 0), 'clothing images load');
  await page.locator('.tile .wash').first().click(); await page.waitForTimeout(400);
  check(await page.locator('.tile').count() === 4, 'move to laundry');
  await tab('Build'); await page.getByRole('button', { name: '+ Bottom' }).click(); await page.locator('.sheet .tile-open').first().click();
  check(await page.locator('.key li').count() === 1, 'outfit builder');
  await tab('Surprise'); await page.locator('.key li').first().waitFor();
  check(await page.locator('.look img').count() >= 3, 'surprise me');
  await page.goto(`${url}#closet`); await page.reload(); await page.locator('.tile').first().waitFor();
  note('PASS direct link and refresh');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
  check(!errors.length, `no console errors ${errors.join(' | ')}`);
} catch (e) {
  fail(`${e.message.split('\n')[0]} ${errors.join(' | ')}`);
}
await browser.close();
