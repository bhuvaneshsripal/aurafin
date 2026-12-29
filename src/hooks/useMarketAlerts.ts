import { useEffect, useRef } from 'react';
import { useAssetsStore } from '../store/assetsStore';
import { useAuthStore } from '../store/authStore';
import { useAlertsStore, type AlertKind } from '../store/alertsStore';
import { resolveLivePrice, resolvePreviousClose, useLivePricesStore } from '../store/livePricesStore';
import { getIstDateInfo, getIstTimeOfDay, isMarketOpen, MARKET_HOLIDAYS } from '../utils/marketHours';
import { formatPreciseCurrency } from '../utils/currency';
import { fetchIndexQuotes, getRecentIndexQuotes, type IndexQuote } from '../utils/indexQuotes';
import { drainPushInbox } from '../utils/pushInbox';
import { useNotificationPreferencesStore, isInQuietHours } from '../store/notificationPreferencesStore';
import { readLists, alertStockKeys } from '../utils/watchlistLists';
import { readSavedStocks } from '../utils/savedStocks';
import { bare, quoteKey, skey } from '../utils/appWarmup';
import { fetchLiveQuotes, type LiveQuoteDetail } from '../utils/marketPrices';
import { holdingAlertUrl, stockAlertUrl } from '../utils/alertLinks';

/** Price-move levels (%) that trigger a holding alert, in either direction. */
// Holding alert levels come from Settings ▸ Notifications ▸ Advanced (default 4% and 5%).
const holdingLevels = (levels: number[]) => [...levels].sort((a, b) => a - b);
const INDEX_LEVELS = [2, 5];
const CHECK_MS = 5_000;
/** Watchlist quotes are fetched at most this often (holdings already have a live feed). */
const WATCHLIST_QUOTE_MS = 30_000;

// Session windows in minutes since midnight IST. Each alert fires once a day
// if the app is running anywhere inside its window.
const PRE_OPEN = [9 * 60, 9 * 60 + 15];
const OPEN = [9 * 60 + 15, 9 * 60 + 45];
const CLOSE = [15 * 60 + 30, 17 * 60];

const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type { IndexQuote };

/** Latest index levels. Reuses the top-bar ticker's copy when it is fresh (the
 *  ticker refreshes every second during market hours), so the alert check no
 *  longer sends its own request every few seconds on top of it. */
export async function loadIndices(): Promise<IndexQuote[]> {
  return getRecentIndexQuotes(4_000) ?? (await fetchIndexQuotes()) ?? [];
}

function indexLine(indices: IndexQuote[], withChange: boolean): string {
  return indices
    .filter((i) => i.key === 'nifty' || i.key === 'sensex' || i.key === 'banknifty')
    .map((i) => {
      let s = `${i.name} ${fmt(i.price)}`;
      if (withChange && i.previousClose) {
        const pct = ((i.price - i.previousClose) / i.previousClose) * 100;
        s += ` (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      }
      return s;
    })
    .join(' · ');
}

/** Shows a real phone / desktop notification (status bar + sound) through the
 *  service worker, which is what Android requires. Returns false if the
 *  permission isn't granted. */
// Remembered once found. A "no worker yet" answer is NEVER remembered: caching it made every
// later alert fall back to `new Notification()`, which Android Chrome refuses -- so no phone
// pop-up ever appeared until the app was reloaded.
let cachedReg: ServiceWorkerRegistration | undefined;

async function getRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (cachedReg) return cachedReg;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    cachedReg = (await navigator.serviceWorker.getRegistration()) ?? undefined;
    if (!cachedReg) {
      // The worker may still be installing on first launch: wait briefly for it.
      cachedReg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 4000)),
      ]);
    }
  } catch {
    cachedReg = undefined;
  }
  return cachedReg;
}

export async function showSystemNotification(title: string, body: string, tag: string, url?: string): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body,
    tag,
    // Read by the service worker's notificationclick to open the right screen.
    data: { url: url ?? '/' },
    icon: '/logo-icon.png',
    badge: '/notification-badge.png',
    vibrate: [120, 60, 120],
    renotify: true,
  };
  // Phones must go through the service worker.
  const reg = await getRegistration();
  if (reg) {
    try {
      await reg.showNotification(title, options);
      return true;
    } catch {
      cachedReg = undefined; // stale registration: look it up again next time
    }
  }
  // Desktop browsers without a worker can still use the plain constructor.
  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

interface Part {
  title: string;
  body: string;
  /** In-app path opened when the notification is tapped. */
  url?: string;
}

let pushChain: Promise<unknown> = Promise.resolve();
/** Sends each part as a separate notification, in order, ~0.25s apart. */
function queuePush(parts: Part[], baseTag: string) {
  // Quiet hours: skip the phone pop-up (the alert is still listed in the bell).
  const { hour, minute } = getIstTimeOfDay();
  if (isInQuietHours(useNotificationPreferencesStore.getState().advanced, hour * 60 + minute)) return;
  parts.forEach((p, n) => {
    pushChain = pushChain
      .then(() => showSystemNotification(p.title, p.body, `${baseTag}:${n}`, p.url))
      .then(() => new Promise((r) => setTimeout(r, 250)));
  });
}

/** Stock/index move: one notification with the move and current price. */
function movePair(name: string, arrow: string, pct: number, now: string, _prev?: string): Part[] {
  return [{ title: `${name} ${arrow} ${Math.abs(pct).toFixed(2)}%`, body: `Now ${now}` }];
}

/**
 * Market + holding alerts while Aurafin is open (or running in the background
 * as an installed app):
 *  - pre-open (9:00 IST), market open (9:15) and market close (3:30 PM) with
 *    Nifty / Sensex / Bank Nifty levels and the portfolio's day move
 *  - any direct holding up or down 4% or 5% vs yesterday's close
 * Each alert fires once per trading day.
 */
export function useMarketAlerts() {
  const user = useAuthStore((s) => s.user);
  // Nothing runs (or asks for permission) until a new account has answered the intro question.
  const onboarding = useAuthStore((s) => s.needsOnboarding);
  const enabled = useAlertsStore((s) => s.enabled) && !onboarding;
  const busy = useRef(false);

  // Browsers only allow the permission prompt from a tap/click, so ask on the
  // person's first interaction (once) instead of hiding it inside the bell.
  useEffect(() => {
    if (!user || !enabled || typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    // Closed-app alerts need this permission, so keep offering it, but not on
    // every visit: after the prompt was shown, wait 3 days before asking again.
    try {
      const last = Number(localStorage.getItem('aurafin:notifPromptAskedAt') ?? 0);
      if (last && Date.now() - last < 3 * 24 * 3600 * 1000) return;
    } catch {
      /* storage unavailable */
    }
    const events = ['pointerup', 'click', 'touchend'] as const;
    const stop = () => events.forEach((e) => document.removeEventListener(e, ask));
    function ask() {
      stop();
      try {
        localStorage.setItem('aurafin:notifPromptAskedAt', String(Date.now()));
      } catch {
        /* storage unavailable */
      }
      void Notification.requestPermission();
    }
    events.forEach((e) => document.addEventListener(e, ask));
    return stop;
  }, [user, enabled]);

  useEffect(() => {
    if (!user || !enabled) return;

    const raise = (
      dayKey: string,
      key: string,
      kind: AlertKind,
      title: string,
      body: string,
      inList = true,
      parts?: Part[],
      url?: string
    ) => {
      const store = useAlertsStore.getState();
      const fullKey = `${dayKey}:${key}`;
      if (store.fired[fullKey]) return;
      store.markFired(fullKey, dayKey);
      if (inList) store.add({ kind, title, body, url });
      // Each part is its own phone notification, sent one after another.
      queuePush((parts && parts.length ? parts : [{ title, body }]).map((p) => ({ ...p, url: p.url ?? url })), fullKey);
    };

    /** One stock's move vs yesterday's close -> at most one alert per level per day. */
    const checkOneMove = (dayKey: string, symbol: string, name: string, currency: string | undefined, price: number | undefined, prev: number | undefined, url?: string) => {
      if (price === undefined || !prev) return;
      const pct = ((price - prev) / prev) * 100;
      const dir = pct >= 0 ? 'up' : 'down';
      const crossed = holdingLevels(useNotificationPreferencesStore.getState().advanced.holdingMoveLevels).filter((l) => Math.abs(pct) >= l);
      if (crossed.length === 0) return;
      const top = crossed[crossed.length - 1];
      const sym = symbol.toUpperCase();
      // Mark lower levels as done too, so a jump straight to +5% gives one alert, not three.
      const store = useAlertsStore.getState();
      for (const l of crossed.slice(0, -1)) {
        if (!store.fired[`${dayKey}:${sym}:${dir}${l}`]) store.markFired(`${dayKey}:${sym}:${dir}${l}`, dayKey);
      }
      raise(
        dayKey,
        `${sym}:${dir}${top}`,
        dir,
        `${name} ${dir === 'up' ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%`,
        `${dir === 'up' ? 'Up' : 'Down'} ${top}%+ today · now ${formatPreciseCurrency(price, currency)} (prev close ${formatPreciseCurrency(prev, currency)})`,
        true, // listed in the bell as well as popping up
        movePair(name, dir === 'up' ? '▲' : '▼', pct, formatPreciseCurrency(price, currency), formatPreciseCurrency(prev, currency)),
        url
      );
    };

    const checkMoves = (dayKey: string) => {
      const { prices, previousCloses } = useLivePricesStore.getState();
      for (const a of useAssetsStore.getState().assets) {
        if (!a.symbol || !a.quantity || a.quantity <= 0) continue;
        checkOneMove(dayKey, a.symbol, a.name, a.currency, resolveLivePrice(a.symbol, prices), resolvePreviousClose(a.symbol, previousCloses), holdingAlertUrl(a.id));
      }
    };

    // Stocks in watchlists whose Alerts switch is on get the same up/down alerts as holdings.
    // Holdings are skipped here (checkMoves already covers them), and only Indian stocks are
    // checked: the US market is shut during NSE hours, so its "move" would just be yesterday's.
    const wlQuotes = new Map<string, LiveQuoteDetail>();
    let wlFetchedAt = 0;
    let wlBusy = false;
    const checkWatchlistMoves = async (dayKey: string) => {
      const keys = alertStockKeys(readLists());
      if (keys.size === 0) return;
      const held = new Set(
        useAssetsStore.getState().assets.filter((a) => a.symbol && a.quantity && a.quantity > 0).map((a) => bare(a.symbol!).toUpperCase())
      );
      const stocks = readSavedStocks().filter((st) => st.market === 'IN' && keys.has(skey(st)) && !held.has(bare(st.symbol).toUpperCase()));
      if (stocks.length === 0) return;
      if (!wlBusy && Date.now() - wlFetchedAt >= WATCHLIST_QUOTE_MS) {
        wlBusy = true;
        try {
          const got = await fetchLiveQuotes(stocks.map((st) => ({ key: quoteKey(st), market: st.market })));
          got.forEach((v, k) => wlQuotes.set(k, v));
          wlFetchedAt = Date.now();
        } catch {
          /* try again on the next check */
        } finally {
          wlBusy = false;
        }
      }
      for (const st of stocks) {
        const q = wlQuotes.get(quoteKey(st));
        checkOneMove(dayKey, bare(st.symbol), st.name, 'INR', q?.price, q?.previousClose, stockAlertUrl(st.symbol, st.market, st.name, st.exchange));
      }
    };

    // Big index moves (Nifty / Sensex / Bank Nifty) of 2% and 5% vs the previous close.
    const checkMarketMoves = async (dayKey: string, indices: IndexQuote[]) => {
      if (!useNotificationPreferencesStore.getState().advanced.indexMoves) return;
      for (const i of indices) {
        if (!['nifty', 'sensex', 'banknifty'].includes(i.key) || !i.previousClose) continue;
        const pct = ((i.price - i.previousClose) / i.previousClose) * 100;
        const dir = pct >= 0 ? 'up' : 'down';
        const crossed = INDEX_LEVELS.filter((l) => Math.abs(pct) >= l);
        if (!crossed.length) continue;
        const top = crossed[crossed.length - 1];
        const store = useAlertsStore.getState();
        for (const l of crossed.slice(0, -1)) {
          if (!store.fired[`${dayKey}:${i.key}:${dir}${l}`]) store.markFired(`${dayKey}:${i.key}:${dir}${l}`, dayKey);
        }
        raise(
          dayKey,
          `${i.key}:${dir}${top}`,
          'market',
          `${i.name} ${dir === 'up' ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%`,
          `Big move: ${i.name} at ${fmt(i.price)} (prev close ${fmt(i.previousClose)})`,
          true,
          movePair(i.name, dir === 'up' ? '▲' : '▼', pct, fmt(i.price), fmt(i.previousClose))
        );
      }
    };

    const check = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        // One index fetch per check, shared by every step below.
        let idxPromise: Promise<IndexQuote[]> | undefined;
        const getIndices = () => (idxPromise ??= loadIndices());
        const { dateKey, isoWeekday } = getIstDateInfo();
        const { hour, minute } = getIstTimeOfDay();
        const mins = hour * 60 + minute;
        // No session on weekends or listed NSE/BSE holidays. Without the holiday
        // check the 3:30 PM "Market closed" / catch-up "Market update" alerts fired
        // on holidays, showing the previous trading day's move as if it were today's.
        if (isoWeekday > 5 || MARKET_HOLIDAYS.has(dateKey)) return;
        const inWin = (w: number[]) => mins >= w[0] && mins < w[1];
        const adv = useNotificationPreferencesStore.getState().advanced;
        const sessionOn = { pre: adv.sessionPreOpen, open: adv.sessionOpen, close: adv.sessionClose };

        if (inWin(PRE_OPEN) || inWin(OPEN) || inWin(CLOSE)) {
          const fired = useAlertsStore.getState().fired;
          const which = inWin(PRE_OPEN) ? 'pre' : inWin(OPEN) ? 'open' : 'close';
          if (!fired[`${dateKey}:${which}`] && sessionOn[which]) {
            const indices = await getIndices();
            if (indices.length) {
              const idx = indices.filter((i) => ['nifty', 'sensex', 'banknifty'].includes(i.key));
              const verb = which === 'pre' ? 'Pre-market' : which === 'open' ? 'Opened' : 'Closed';
              // One notification per index, then the portfolio — never combined.
              const parts: Part[] = idx.map((i) => {
                const pct = i.previousClose ? ((i.price - i.previousClose) / i.previousClose) * 100 : undefined;
                return {
                  title: `${i.name} ${verb}`,
                  body: `${fmt(i.price)}${pct !== undefined ? ` (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)` : ''}`,
                };
              });
              useAlertsStore.getState().setSession(
                dateKey,
                which,
                Object.fromEntries(idx.map((i) => [i.key, { price: i.price, prev: i.previousClose }]))
              );
              const title = which === 'pre' ? 'Pre-market started' : which === 'open' ? 'Market opened' : 'Market closed';
              const body = indexLine(indices, true);
              raise(dateKey, which, which === 'pre' ? 'pre-open' : which, title, body, true, parts);
            }
          }
        }

        // Opened the app after the 9:15 window? Send today's index levels once
        // as a catch-up update, one notification per index (+ prev close).
        const missedOpen = mins >= OPEN[1] && mins < CLOSE[1];
        if (missedOpen && adv.sessionOpen && !useAlertsStore.getState().fired[`${dateKey}:catchup`] && !useAlertsStore.getState().fired[`${dateKey}:open`]) {
          const indices = (await getIndices()).filter((i) => ['nifty', 'sensex', 'banknifty'].includes(i.key));
          if (indices.length) {
            const parts: Part[] = indices.map((i) => {
              const pct = i.previousClose ? ((i.price - i.previousClose) / i.previousClose) * 100 : undefined;
              return {
                title: `${i.name} ${pct !== undefined ? (pct >= 0 ? '▲' : '▼') : ''} ${pct !== undefined ? Math.abs(pct).toFixed(2) + '%' : ''}`.trim(),
                body: `Now ${fmt(i.price)}`,
              };
            });
            // Back-fill today's open (and close, if the day is over) so the
            // "Today's market" card isn't blank when the app was closed then.
            const store = useAlertsStore.getState();
            const snap = (pick: (i: IndexQuote) => number | undefined) =>
              Object.fromEntries(
                indices.flatMap((i) => {
                  const price = pick(i);
                  return price === undefined ? [] : [[i.key, { price, prev: i.previousClose }]];
                })
              );
            if (!store.sessions[dateKey]?.open) store.setSession(dateKey, 'open', snap((i) => i.open));
            if (mins >= CLOSE[0] && !store.sessions[dateKey]?.close) store.setSession(dateKey, 'close', snap((i) => i.price));
            raise(dateKey, 'catchup', 'market', 'Market update', indexLine(indices, true), true, parts);
          }
        }

        if (isMarketOpen()) {
          checkMoves(dateKey);
          await checkWatchlistMoves(dateKey);
          await checkMarketMoves(dateKey, await getIndices());
        }
      } finally {
        busy.current = false;
      }
    };

    // Alerts the server pushed while the app was closed / in the background
    // only ever reached the notification bar; file them in the list too.
    void drainPushInbox();
    void check();
    const id = window.setInterval(check, CHECK_MS);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void drainPushInbox();
      void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === 'aurafin-push-stored') void drainPushInbox();
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, [user, enabled]);
}
