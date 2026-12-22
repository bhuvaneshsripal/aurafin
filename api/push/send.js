// Sends Aurafin's market / holding alerts as real Web Push messages, so they
// reach phones and laptops even when the app is closed.
//
// A scheduler (see .github/workflows/push-alerts.yml) calls this every few
// minutes on weekdays. It is protected by CRON_SECRET and is safe to call
// often: every alert is claimed in Firestore first, so it goes out once a day.
//
//   GET /api/push/send            normal run (also checks Note page target prices)
//   GET /api/push/send?test=1     sends a "Push is working" message to every device
//   GET /api/push/send?weekly=1   Sunday 1 PM IST "update your bank balance" reminder
//                                 (called by .github/workflows/weekly-balance-reminder.yml)
//   GET /api/push/send?weekly=1&force=1   sends that reminder right now, for testing
//   GET /api/push/send?digest=1   Saturday 10 AM IST weekly portfolio digest EMAIL + automatic weekly
//                                 net-worth snapshot (called by
//                                 .github/workflows/weekly-digest.yml; needs SMTP_USER / SMTP_PASS)
//   GET /api/push/send?digest=1&force=1   sends the digest to everyone right now, for testing
//
// Needs these environment variables (see PUSH_SETUP.md):
//   FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
//   VAPID_SUBJECT, CRON_SECRET
import '../_lib/quietDeprecations.js';
import { createHash } from 'node:crypto';
import webpush from 'web-push';
import { getFirestore } from 'firebase-admin/firestore';
import { configureWebPush, initFirebaseAdmin } from '../_lib/pushEnv.js';
import { fetchIndices } from '../_lib/indices.js';
import { MARKET_HOLIDAYS } from '../_lib/marketHolidays.js';
import { resolveQuote } from '../_lib/quote.js';
import { runWeeklyDigest } from '../_lib/digest.js';
import { runWeeklySnapshots } from '../_lib/weeklySnapshot.js';
import { mailConfigured } from '../_lib/mail.js';
import { runNoteAlerts } from '../_lib/noteAlerts.js';

export const config = { maxDuration: 60 };

const MOVE_LEVELS = [2, 5]; // index moves
const HOLDING_LEVELS = [4, 5]; // a holding must move 4% or 5% before it alerts
const INDEX_KEYS = ['nifty', 'sensex', 'banknifty'];

// Per-person switches from Settings > Notifications > Advanced (saved by the app at
// users/{uid}/meta/notificationPrefs). Same defaults as src/store/notificationPreferencesStore.ts.
const DEFAULT_ADVANCED = {
  sessionPreOpen: true,
  sessionOpen: true,
  sessionClose: true,
  indexMoves: true,
  holdingMoveLevels: HOLDING_LEVELS,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
};

function mergeAdvanced(raw) {
  const a = { ...DEFAULT_ADVANCED, ...(raw && typeof raw === 'object' ? raw : {}) };
  const levels = Array.isArray(a.holdingMoveLevels) ? a.holdingMoveLevels.map(Number).filter((n) => n > 0 && Number.isFinite(n)) : [];
  a.holdingMoveLevels = levels.length ? [...new Set(levels)].sort((x, y) => x - y) : HOLDING_LEVELS;
  return a;
}

/** True when `nowMins` (IST minutes since midnight) falls in the person's quiet window (overnight windows included). */
function inQuietHours(a, nowMins) {
  if (!a.quietHoursEnabled) return false;
  const toMins = (t) => {
    const [h, m] = String(t).split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const start = toMins(a.quietStart);
  const end = toMins(a.quietEnd);
  if (start === end) return false;
  return start < end ? nowMins >= start && nowMins < end : nowMins >= start || nowMins < end;
}

// Same session windows as the in-app alerts (minutes since midnight, IST).
const PRE_OPEN = [9 * 60, 9 * 60 + 15];
const OPEN = [9 * 60 + 15, 9 * 60 + 45];
const CLOSE = [15 * 60 + 30, 17 * 60];
// Sunday reminder time: 1:00 PM IST. Runs up to 3 hours late (GitHub schedules can lag).
const WEEKLY_AT = 13 * 60;
const MARKET_HOURS = [9 * 60 + 15, 15 * 60 + 30];
// Weekly digest email: Saturday 10:00 AM IST, may run up to 12 hours late (GitHub schedules can lag or skip).
const DIGEST_AT = 10 * 60;

const fmt = (n) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n, currency = 'INR') => {
  try {
    return n.toLocaleString(currency === 'USD' ? 'en-US' : 'en-IN', { style: 'currency', currency });
  } catch {
    return fmt(n);
  }
};

function istNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
    }).formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday) + 1;
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    weekday,
    mins: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function getDb() {
  initFirebaseAdmin();
  return getFirestore();
}

/** Atomically marks `keys` as sent for the day; returns only the ones this run won. */
async function claim(db, ref, dateKey, keys) {
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : {};
    const fired = data.day === dateKey ? data.fired ?? {} : {};
    const won = keys.filter((k) => !fired[k]);
    if (won.length) {
      won.forEach((k) => (fired[k] = true));
      tx.set(ref, { day: dateKey, fired });
    }
    return won;
  });
}

/** False while the person is in their quiet hours. */
async function quietCheck(db, uid, mins) {
  const d = await db.collection('users').doc(uid).collection('meta').doc('notificationPrefs').get();
  return !inQuietHours(mergeAdvanced(d.exists ? d.data()?.advanced : null), mins);
}

async function pushTo(subs, payload) {
  let sent = 0;
  await Promise.all(
    subs.map(async ({ ref, sub }) => {
      try {
        // TTL: the push service holds the message for a phone that is off or
        // offline and hands it over the moment the phone reconnects (an hour
        // was too short: a phone offline over lunch missed everything).
        // Topic: a newer message with the same tag replaces an older one that
        // is still waiting, so a reconnecting phone gets the latest, not a pile.
        const topic = payload.tag ? createHash('sha1').update(String(payload.tag)).digest('base64url').slice(0, 32) : undefined;
        await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: payload.ttl ?? 6 * 3600, urgency: 'high', ...(topic ? { topic } : {}) });
        sent++;
      } catch (err) {
        // The device unsubscribed / the browser dropped it: forget it.
        if (err?.statusCode === 404 || err?.statusCode === 410) await ref.delete().catch(() => {});
        // Anything else (401/403 = VAPID keys on Vercel differ from the ones the app was built with,
        // 413/429/5xx = push service trouble) used to vanish silently; make it visible in Vercel Logs.
        else console.error('push failed', err?.statusCode ?? '', (() => { try { return new URL(ref.path ? sub.endpoint : '').host; } catch { return ''; } })(), String(err?.body ?? err?.message ?? err).slice(0, 200));
      }
    })
  );
  return sent;
}

/** One notification per part, in order. */
async function pushParts(subs, parts, baseTag) {
  let sent = 0;
  for (let n = 0; n < parts.length; n++) {
    sent += await pushTo(subs, { ...parts[n], tag: `${baseTag}:${n}`, url: '/' });
    if (n < parts.length - 1) await new Promise((r) => setTimeout(r, 300));
  }
  return sent;
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('push send: CRON_SECRET is not set on Vercel (Settings > Environment Variables), then redeploy');
    return res.status(500).json({ error: 'CRON_SECRET is not set' });
  }
  if (req.headers.authorization?.trim() !== `Bearer ${secret.trim()}`) return res.status(401).json({ error: 'Unauthorized' });

  // --- Weekly portfolio digest email (does not need the push keys). ---
  if (req.query?.digest) {
    try {
      const force = !!req.query?.force;
      const { dateKey, weekday, mins } = istNow();
      if (!force && (weekday !== 6 || mins < DIGEST_AT || mins >= DIGEST_AT + 720)) {
        return res.status(200).json({ skipped: 'not Saturday 10 AM IST' });
      }
      // 1) Weekly net-worth snapshot for everyone: needs no mail settings, and a failure here
      //    must never stop the emails below.
      let snapshots = null;
      let precomputed = null;
      try {
        const r = await runWeeklySnapshots(getDb(), { dateKey });
        snapshots = r.summary;
        precomputed = r.digests;
      } catch (err) {
        console.error('weekly snapshot failed', err);
        snapshots = { error: String(err?.message ?? err).slice(0, 300) };
      }
      // 2) Weekly digest email.
      if (!mailConfigured()) {
        console.error('digest: SMTP_USER / SMTP_PASS are not set on Vercel, then redeploy');
        return res.status(500).json({ error: 'SMTP_USER / SMTP_PASS are not set', snapshots });
      }
      const summary = await runWeeklyDigest(getDb(), { dateKey, force, precomputed });
      return res.status(summary.errors.length && !summary.sent ? 500 : 200).json({ ...summary, snapshots });
    } catch (err) {
      console.error('digest failed', err);
      return res.status(500).json({ error: String(err?.message ?? err) });
    }
  }
  if (!process.env.VAPID_PRIVATE_KEY) {
    console.error('push send: VAPID_PRIVATE_KEY is not set on Vercel (Settings > Environment Variables), then redeploy');
    return res.status(500).json({ error: 'VAPID keys are not set' });
  }

  try {
    configureWebPush();
    const db = getDb();

    const snap = await db.collectionGroup('pushSubscriptions').get();
    const byUser = new Map();
    snap.forEach((d) => {
      const sub = d.data();
      if (!sub?.endpoint || !sub?.keys) return;
      const uid = d.ref.parent.parent.id;
      const list = byUser.get(uid) ?? [];
      list.push({ ref: d.ref, sub: { endpoint: sub.endpoint, keys: sub.keys } });
      byUser.set(uid, list);
    });
    const everyone = [...byUser.values()].flat();
    const summary = { devices: everyone.length, users: byUser.size, sent: 0, skipped: null };

    if (req.query?.test) {
      summary.sent = await pushTo(everyone, {
        title: 'Aurafin',
        body: 'Push notifications are working, even with the app closed.',
        tag: 'aurafin-test',
        url: '/',
        force: true,
        ttl: 3600,
      });
      return res.status(200).json(summary);
    }

    const { dateKey, weekday, mins } = istNow();

    // --- Weekly reminder: Sunday 1 PM IST, once per Sunday, to every device. ---
    if (req.query?.weekly) {
      const force = !!req.query?.force;
      if (!force && (weekday !== 7 || mins < WEEKLY_AT || mins >= WEEKLY_AT + 180)) {
        return res.status(200).json({ ...summary, skipped: 'not Sunday 1 PM IST' });
      }
      if (everyone.length === 0) return res.status(200).json({ ...summary, skipped: 'no subscribed devices' });
      const won = force ? ['weekly'] : await claim(db, db.collection('pushState').doc('weekly'), dateKey, ['bankBalance']);
      if (won.length) {
        summary.sent = await pushTo(everyone, {
          title: 'Update your bank balance',
          body: "It's Sunday. Take a minute to update your bank balances in Aurafin.",
          tag: `${dateKey}:bank-balance`,
          url: '/wealth',
          ttl: 12 * 3600,
        });
      }
      return res.status(200).json(summary);
    }

    // --- Note page target prices. Before the Indian market gates below: it checks each
    //     stock's own market hours, so US stocks alert during the US session. ---
    try {
      summary.sent += await runNoteAlerts({ db, byUser, pushTo, claimable: (uid) => quietCheck(db, uid, mins) });
    } catch (err) {
      console.error('note alerts failed', String(err?.message ?? err).slice(0, 200));
    }

    if (weekday > 5) return res.status(200).json({ ...summary, skipped: 'weekend' });
    if (MARKET_HOLIDAYS.has(dateKey)) return res.status(200).json({ ...summary, skipped: 'exchange holiday' });
    if (mins < PRE_OPEN[0] || mins >= CLOSE[1]) return res.status(200).json({ ...summary, skipped: 'outside market window' });
    if (everyone.length === 0) return res.status(200).json({ ...summary, skipped: 'no subscribed devices' });

    // Each person's own alert switches (Settings > Notifications). A person who has never changed
    // them gets the defaults, so nothing changes for them.
    const prefsByUid = new Map();
    await Promise.all(
      [...byUser.keys()].map(async (uid) => {
        try {
          const d = await db.collection('users').doc(uid).collection('meta').doc('notificationPrefs').get();
          prefsByUid.set(uid, mergeAdvanced(d.exists ? d.data()?.advanced : null));
        } catch {
          prefsByUid.set(uid, mergeAdvanced(null));
        }
      })
    );
    /** Devices of everyone whose switches allow this alert right now (not in their quiet hours). */
    const subsWhere = (allow) => {
      const out = [];
      for (const [uid, subs] of byUser) {
        const a = prefsByUid.get(uid) ?? DEFAULT_ADVANCED;
        if (inQuietHours(a, mins) || !allow(a)) continue;
        out.push(...subs);
      }
      return out;
    };

    const inWin = (w) => mins >= w[0] && mins < w[1];
    const marketOpen = mins >= MARKET_HOURS[0] && mins < MARKET_HOURS[1];

    const all = await fetchIndices().catch(() => null);
    const indices = (all ?? []).filter((i) => INDEX_KEYS.includes(i.key));
    const sharedRef = db.collection('pushState').doc('market');

    // --- Pre-open / open / close summary: one notification per index. ---
    const which = inWin(PRE_OPEN) ? 'pre' : inWin(OPEN) ? 'open' : inWin(CLOSE) ? 'close' : null;
    const sessionKey = which === 'pre' ? 'sessionPreOpen' : which === 'open' ? 'sessionOpen' : 'sessionClose';
    const sessionSubs = which ? subsWhere((a) => a[sessionKey]) : [];
    if (which && indices.length && sessionSubs.length) {
      const won = await claim(db, sharedRef, dateKey, [which]);
      if (won.length) {
        const verb = which === 'pre' ? 'Pre-market' : which === 'open' ? 'Opened' : 'Closed';
        const parts = indices.map((i) => {
          const pct = i.previousClose ? ((i.price - i.previousClose) / i.previousClose) * 100 : undefined;
          return {
            title: `${i.name} ${verb}`,
            body: `${fmt(i.price)}${pct !== undefined ? ` (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)` : ''}`,
          };
        });
        summary.sent += await pushParts(sessionSubs, parts, `${dateKey}:${which}`);
      }
    }

    if (marketOpen) {
      // --- Big index moves (2% / 5%). ---
      const indexSubs = subsWhere((a) => a.indexMoves);
      for (const i of indexSubs.length ? indices : []) {
        if (!i.previousClose) continue;
        const pct = ((i.price - i.previousClose) / i.previousClose) * 100;
        const dir = pct >= 0 ? 'up' : 'down';
        const crossed = MOVE_LEVELS.filter((l) => Math.abs(pct) >= l);
        if (!crossed.length) continue;
        const top = crossed[crossed.length - 1];
        const won = await claim(db, sharedRef, dateKey, [...crossed.map((l) => `${i.key}:${dir}${l}`)]);
        if (won.includes(`${i.key}:${dir}${top}`)) {
          summary.sent += await pushTo(indexSubs, {
            title: `${i.name} ${dir === 'up' ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%`,
            body: `Now ${fmt(i.price)}`,
            tag: `${dateKey}:${i.key}:${dir}${top}`,
            url: '/',
          });
        }
      }

      // --- Each person's own holdings (their chosen levels, default 4% / 5%, vs yesterday's close). ---
      const quotes = new Map();
      const quoteFor = (symbol, market) => {
        const k = `${market}:${symbol}`;
        if (!quotes.has(k)) quotes.set(k, resolveQuote(symbol, market).catch(() => null));
        return quotes.get(k);
      };
      for (const [uid, subs] of byUser) {
        const adv = prefsByUid.get(uid) ?? DEFAULT_ADVANCED;
        // Quiet hours: nothing is claimed, so a move that is still on after they end alerts then.
        if (inQuietHours(adv, mins)) continue;
        const assets = await db.collection('users').doc(uid).collection('assets').get();
        const stateRef = db.collection('users').doc(uid).collection('meta').doc('pushState');
        for (const doc of assets.docs) {
          const a = doc.data();
          if (!a.symbol || !(a.quantity > 0)) continue;
          const q = await quoteFor(a.symbol, a.market ?? 'IN');
          if (!q?.price || !q.previousClose) continue;
          const pct = ((q.price - q.previousClose) / q.previousClose) * 100;
          const dir = pct >= 0 ? 'up' : 'down';
          const crossed = adv.holdingMoveLevels.filter((l) => Math.abs(pct) >= l);
          if (!crossed.length) continue;
          const top = crossed[crossed.length - 1];
          const sym = String(a.symbol).toUpperCase();
          const won = await claim(db, stateRef, dateKey, crossed.map((l) => `${sym}:${dir}${l}`));
          if (!won.includes(`${sym}:${dir}${top}`)) continue;
          const cur = a.currency ?? q.currency ?? 'INR';
          summary.sent += await pushTo(subs, {
            title: `${a.name ?? sym} ${dir === 'up' ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%`,
            body: `Now ${money(q.price, cur)}`,
            tag: `${dateKey}:${sym}:${dir}${top}`,
            // Tapping opens this holding's details page.
            url: `/wealth?tab=assets&holding=${encodeURIComponent(doc.id)}`,
          });
        }

        // --- Stocks in watchlists whose Alerts switch is on (same levels, same once-a-day claim). ---
        // Indian stocks only: the US market is shut during NSE hours. Holdings are skipped (handled above).
        try {
          const wl = await db.collection('users').doc(uid).collection('meta').doc('watchlist').get();
          const data = wl.exists ? wl.data() : null;
          const wanted = new Set();
          for (const l of Array.isArray(data?.lists) ? data.lists : []) {
            if (l?.alerts && Array.isArray(l.keys)) l.keys.forEach((k) => wanted.add(k));
          }
          if (wanted.size) {
            const bare = (x) => String(x).replace(/\.(NS|BO)$/i, '').toUpperCase();
            const held = new Set(assets.docs.map((d) => d.data()).filter((a) => a.symbol && a.quantity > 0).map((a) => bare(a.symbol)));
            for (const st of Array.isArray(data?.saved) ? data.saved : []) {
              if (!st?.symbol || st.market !== 'IN' || !wanted.has(`IN:${bare(st.symbol)}`) || held.has(bare(st.symbol))) continue;
              const isBse = st.exchange === 'BSE' || /\.BO$/i.test(st.symbol);
              const q = await quoteFor(isBse ? `${bare(st.symbol)}.BO` : bare(st.symbol), 'IN');
              if (!q?.price || !q.previousClose) continue;
              const pct = ((q.price - q.previousClose) / q.previousClose) * 100;
              const dir = pct >= 0 ? 'up' : 'down';
              const crossed = adv.holdingMoveLevels.filter((l) => Math.abs(pct) >= l);
              if (!crossed.length) continue;
              const top = crossed[crossed.length - 1];
              const sym = bare(st.symbol);
              const won = await claim(db, stateRef, dateKey, crossed.map((l) => `${sym}:${dir}${l}`));
              if (!won.includes(`${sym}:${dir}${top}`)) continue;
              summary.sent += await pushTo(subs, {
                title: `${st.name ?? sym} ${dir === 'up' ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%`,
                body: `Now ${money(q.price, 'INR')}`,
                tag: `${dateKey}:${sym}:${dir}${top}`,
                // Tapping opens this stock's page.
                url: `/stock?${new URLSearchParams({ symbol: sym, market: 'IN', ex: isBse ? 'BSE' : 'NSE', ...(st.name ? { name: st.name } : {}) }).toString()}`,
              });
            }
          }
        } catch (err) {
          console.error('watchlist alerts failed', uid, String(err?.message ?? err).slice(0, 200));
        }
      }
    }

    return res.status(200).json(summary);
  } catch (err) {
    console.error('push send failed', err);
    return res.status(500).json({ error: String(err?.message ?? err) });
  }
}
