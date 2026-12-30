// Password lock for the wardrobe that ships with the site. File layout: salt(16) | iv(12) | AES-GCM data.
const ITERATIONS = 600000;
const clean = password => password.toLowerCase().replace(/[^a-z0-9]/g, ''); // phone keyboards add capitals and spaces

async function keyFrom(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clean(password)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function lock(text, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt), new TextEncoder().encode(text)));
  const out = new Uint8Array(28 + data.length);
  out.set(salt); out.set(iv, 16); out.set(data, 28);
  return out;
}

/** Throws if the password is wrong. */
export async function unlock(buffer, password) {
  const bytes = new Uint8Array(buffer);
  const key = await keyFrom(password, bytes.subarray(0, 16));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(16, 28) }, key, bytes.subarray(28)));
}
