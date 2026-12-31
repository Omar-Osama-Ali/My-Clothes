// Encrypts a wardrobe file for the public repo: CLOSET_PASSWORD=... node scripts/lock-wardrobe.mjs wardrobe.json 1
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { lock } from '../src/lock.js';
const [file, version, name = 'wardrobe'] = process.argv.slice(2);
const password = process.env.CLOSET_PASSWORD;
if (!file || !version || !password) throw new Error('Usage: CLOSET_PASSWORD=... node scripts/lock-wardrobe.mjs <file.json> <version> [additions]');
mkdirSync('public/wardrobe', { recursive: true });
writeFileSync(`public/wardrobe/${name}.lock`, await lock(readFileSync(file, 'utf8'), password));
const manifest = existsSync('public/wardrobe/version.json') ? JSON.parse(readFileSync('public/wardrobe/version.json', 'utf8')) : {};
manifest[name === 'wardrobe' ? 'version' : name] = Number(version);
writeFileSync('public/wardrobe/version.json', JSON.stringify(manifest) + '\n');
