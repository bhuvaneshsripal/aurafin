// Note page target prices: pushes "has reached your target" to a person's devices,
// once per note and target price, even when the app is closed.
//
// State is kept at users/{uid}/meta/noteAlerts as { sent: { <noteId>: <targetPrice> } }.
// Changing the target price arms the alert again.
import { resolveQuote } from './quote.js';
import { MARKET_HOLIDAYS } from './marketHolidays.js';

function clock(timeZone, now) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
    }).formatToParts(now).map((x) => [x.type, x.value])
  );
  return {
    dateKey: `${p.year}-${p.month}-${p.day}`,
    weekend: p.weekday === 'Sat' || p.weekday === 'Sun',
    mins: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** Whether a market is worth checking: its session, plus a little after for the closing price. */
export function marketActive(market, now = new Date()) {
  if (market === 'US') {
    const c = clock('America/New_York', now);
    return !c.weekend && c.mins >= 9 * 60 + 30 && c.mins < 17 * 60;
  }
  const c = clock('Asia/Kolkata', now);
  return !c.weekend && !MARKET_HOLIDAYS.has(c.dateKey) && c.mins >= 9 * 60 + 15 && c.mins < 17 * 60;
}

const price = (n, market) =>
  n.toLocaleString(market === 'US' ? 'en-US' : 'en-IN', { style: 'currency', currency: market === 'US' ? 'USD' : 'INR' });

/** Returns how many notifications were delivered to the push services. */
export async function runNoteAlerts({ db, byUser, pushTo, claimable, resolve = resolveQuote, now = new Date() }) {
  const open = { IN: marketActive('IN', now), US: marketActive('US', now) };
  if (!open.IN && !open.US) return 0;
  const dateKey = clock('Asia/Kolkata', now).dateKey;
  const quotes = new Map();
  const quoteFor = (symbol, market) => {
    const k = `${market}:${symbol}`;
    if (!quotes.has(k)) quotes.set(k, resolve(symbol, market).catch(() => null));
    return quotes.get(k);
  };
  let sent = 0;
  for (const [uid, subs] of byUser) {
    // One person's bad data or a failed read must not stop everyone else's alerts.
    try {
      const meta = db.collection('users').doc(uid).collection('meta');
      const snap = await meta.doc('buyNotes').get();
      const items = snap.exists ? snap.data()?.items : null;
      const notes = (Array.isArray(items) ? items : []).filter(
        (n) => n?.id && n.symbol && (n.market === 'IN' || n.market === 'US') && n.buyPrice > 0 && open[n.market]
      );
      if (!notes.length || !(await claimable(uid))) continue;
      const stateRef = meta.doc('noteAlerts');
      for (const n of notes) {
        const q = await quoteFor(n.symbol, n.market);
        if (!(q?.price > 0) || q.price > n.buyPrice) continue;
        const won = await db.runTransaction(async (tx) => {
          const s = await tx.get(stateRef);
          const done = (s.exists ? s.data()?.sent : null) ?? {};
          if (done[n.id] === n.buyPrice) return false;
          tx.set(stateRef, { sent: { ...done, [n.id]: n.buyPrice } });
          return true;
        });
        if (!won) continue;
        const delivered = await pushTo(subs, {
          title: `${String(n.name ?? n.symbol).toUpperCase()} hit your target`,
          body: `Now ${price(q.price, n.market)} · target ${price(n.buyPrice, n.market)}`,
          tag: `${dateKey}:note-${n.id}:${n.buyPrice}`,
          url: '/note',
          ttl: 12 * 3600,
        });
        sent += delivered;
        // Nothing got through: release the claim so the next run tries again.
        if (!delivered) {
          await db.runTransaction(async (tx) => {
            const s = await tx.get(stateRef);
            const done = { ...((s.exists ? s.data()?.sent : null) ?? {}) };
            delete done[n.id];
            tx.set(stateRef, { sent: done });
          });
        }
      }
    } catch (err) {
      console.error('note alerts failed', uid, String(err?.message ?? err).slice(0, 200));
    }
  }
  return sent;
}
