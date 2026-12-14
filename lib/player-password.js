import { digest } from './account-session.js';

const encoder = new TextEncoder();
export const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 128;

// Version the derivation so existing accounts can keep signing in. Each Web
// Crypto call stays within the Workers PBKDF2 iteration limit.
export async function passwordHash(password, salt = crypto.randomUUID()) {
  let bytes = encoder.encode(password);
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveBits']);
    bytes = new Uint8Array(await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt + ':' + i), iterations: 100000
    }, key, 256));
  }
  return 'v1$' + salt + '$' + btoa(String.fromCharCode(...bytes));
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || !password || password.length > 128 || !stored) return false;
  // Only old, unversioned records accept the original generated code.
  const actual = stored.startsWith('v1$')
    ? await passwordHash(password, stored.split('$')[1])
    : await digest('cadenza-code:' + password.trim().toLowerCase());
  if (actual.length !== stored.length) return false;
  let diff = 0;
  for (let i = 0; i < stored.length; i++) diff |= actual.charCodeAt(i) ^ stored.charCodeAt(i);
  return diff === 0;
}

// Count attempts across isolates before running the expensive derivation.
export async function allowAttempt(db, request, handle) {
  const window = Math.floor(Date.now() / 300000);
  const ip = request.headers.get('CF-Connecting-IP');
  await db.prepare(`CREATE TABLE IF NOT EXISTS login_attempts (
    bucket TEXT PRIMARY KEY, period INTEGER NOT NULL, attempts INTEGER NOT NULL
  )`).run();
  const keys = ['name:' + handle.toLowerCase()];
  if (ip) keys.push('ip:' + ip);
  const buckets = await Promise.all(keys.map(key => digest(window + ':' + key)));
  const results = await db.batch([
    ...buckets.map(bucket => db.prepare(`INSERT INTO login_attempts VALUES(?,?,1)
      ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts`).bind(bucket,window)),
    db.prepare('DELETE FROM login_attempts WHERE period<?').bind(window)
  ]);
  return buckets.every((_, i) => results[i].results[0].attempts <= (i ? 60 : 12));
}
