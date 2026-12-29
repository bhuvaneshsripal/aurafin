// Access password shown before Sign up and Try demo.
//
//   POST /api/push/test?gate=1   { password }
//
// Served through api/push/test.js because Vercel's free plan allows only 12 serverless functions.
//
// The password itself is stored nowhere: not in the code, not in the built app, not on the server.
// The server keeps only a salted scrypt hash in ACCESS_PASSWORD_HASH (make one with
// `node scripts/make-access-hash.mjs`). What a visitor types is never logged.
import { scryptSync, timingSafeEqual } from 'node:crypto';

const WINDOW_MS = 15 * 60_000;
const MAX_WRONG = 5;
// Per running server instance: slows guessing a lot, but is not a global counter.
const wrong = new Map();

function matches(input, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const want = Buffer.from(hash, 'hex');
  if (want.length !== 64) return false;
  const got = scryptSync(input, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(got, want);
}

/** { status, body } for one attempt. Shared by Vercel and the local dev server. */
export function checkAccess(password, ip) {
  const stored = String(process.env.ACCESS_PASSWORD_HASH ?? '').trim();
  if (!stored) return { status: 503, body: { ok: false, error: 'Access is not set up on the server yet.' } };

  const now = Date.now();
  const recent = (wrong.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_WRONG) {
    return { status: 429, body: { ok: false, error: 'Too many wrong tries. Wait 15 minutes and try again.' } };
  }

  // Trimmed and lowercased, so a phone keyboard that capitalises the first letter still works.
  const input = String(password ?? '').slice(0, 200).trim().toLowerCase();
  if (input && matches(input, stored)) {
    wrong.delete(ip);
    return { status: 200, body: { ok: true } };
  }
  if (wrong.size > 5000) wrong.clear();
  wrong.set(ip, [...recent, now]);
  return { status: 401, body: { ok: false, error: 'Incorrect password. Please try again.' } };
}

export function accessGate(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body = req.body;
  try {
    if (typeof body === 'string') body = JSON.parse(body || '{}');
  } catch {
    return res.status(400).json({ ok: false, error: 'Bad request' });
  }
  const ip = String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown';
  const result = checkAccess(body?.password, ip);
  return res.status(result.status).json(result.body);
}
