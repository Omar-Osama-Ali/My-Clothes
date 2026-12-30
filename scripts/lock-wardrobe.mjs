// Encrypts a wardrobe file for the public repo: CLOSET_PASSWORD=... node scripts/lock-wardrobe.mjs wardrobe.json 1
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { lock } from '../src/lock.js';
const [file, version] = process.argv.slice(2);
const password = process.env.CLOSET_PASSWORD;
if (!file || !version || !password) throw new Error('Usage: CLOSET_PASSWORD=... node scripts/lock-wardrobe.mjs <file.json> <version>');
mkdirSync('public/wardrobe', { recursive: true });
writeFileSync('public/wardrobe/wardrobe.lock', await lock(readFileSync(file, 'utf8'), password));
writeFileSync('public/wardrobe/version.json', JSON.stringify({ version: Number(version) }) + '\n');
