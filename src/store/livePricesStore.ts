import { create } from 'zustand';
import { whenCalm } from '../utils/calmUpdates';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';

/** Quotes now arrive every second, and `persist` would serialise the whole price map into
 *  localStorage (a synchronous write) on every one of them. Writes are batched instead: at most
 *  one every few seconds, plus an immediate flush when the page is hidden or closed so the next
 *  visit still opens on the freshest prices. */
const PRICE_CACHE_WRITE_EVERY_MS = 5_000;
let pendingWrite: { name: string; value: string } | null = null;
let writeTimer: ReturnType<typeof setTimeout> | undefined;

function flushPriceCache() {
  if (writeTimer !== undefined) {
    clearTimeout(writeTimer);
    writeTimer = undefined;
  }
  if (!pendingWrite) return;
  const { name, value } = pendingWrite;
  pendingWrite = null;
  try {
    localStorage.setItem(name, value);
  } catch {
    /* storage full / unavailable: prices still work, just no instant paint next visit */
  }
}

/** Drops a write that is still waiting (used by hard refresh, which clears the cache on purpose). */
export function discardPendingPriceCache() {
  pendingWrite = null;
  if (writeTimer !== undefined) {
    clearTimeout(writeTimer);
    writeTimer = undefined;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPriceCache);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPriceCache();
  });
}

const throttledStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    pendingWrite = { name, value };
    if (writeTimer === undefined) writeTimer = setTimeout(flushPriceCache, PRICE_CACHE_WRITE_EVERY_MS);
  },
  removeItem: (name) => {
    discardPendingPriceCache();
    try {
      localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

/** Live-computed value for a SIP holding — the auto-calculated Current Value
 *  (units bought at each installment's NAV, priced at the latest NAV) plus
 *  the latest NAV itself so the UI can show a per-unit price too. */
export interface SipLiveEntry {
  value: number;
  units: number;
  latestNav: number;
}

interface LivePricesState {
  prices: Record<string, number>;
  /** Yesterday's close per symbol (same uppercased keys as `prices`) — lets
   *  the Holdings widget compute each holding's 1D change (₹ and %)
   *  without a second round trip. Populated alongside `prices` whenever a
   *  quote includes it; a symbol simply won't have an entry if its source
   *  didn't provide one, and 1D-change UI treats that as "unavailable"
   *  rather than assuming zero change. */
  previousCloses: Record<string, number>;
  /** Keyed by mfapi.in scheme code (i.e. the asset's `symbol` for SIPs). */
  sipValues: Record<string, SipLiveEntry>;
  lastUpdated: number | null;
  /** When `prices` last received a real quote (not SIP/gold) — used to tell a
   *  fresh cache from one that's hours or days old. */
  pricesUpdatedAt: number | null;
  loading: boolean;
  /** True once the first equity-price fetch cycle has finished (success or
   *  failure) since the app loaded. Lets the UI hold off showing Net Worth /
   *  Total Assets until the real live price is in, instead of flashing the
   *  last-saved (possibly stale) value first and correcting a few seconds
   *  later. */
  pricesAttempted: boolean;
  /** Same idea as `pricesAttempted`, for linked-SIP NAV values. */
  sipValuesAttempted: boolean;
  /** True once the first live gold-rate fetch finished (success or failure) this session. */
  goldAttempted: boolean;
  setGoldAttempted: (attempted: boolean) => void;
  setPrices: (prices: Record<string, number>) => void;
  setPreviousCloses: (previousCloses: Record<string, number>) => void;
  setSipValues: (sipValues: Record<string, SipLiveEntry>) => void;
  setLoading: (loading: boolean) => void;
  setPricesAttempted: (attempted: boolean) => void;
  setSipValuesAttempted: (attempted: boolean) => void;
  /** Live 24K gold rate (₹/gram) polled by useLiveGoldPrice whenever the
   *  person holds a Gold asset — see src/utils/goldPrice.ts. */
  goldPricePerGram: number | null;
  goldPriceAsOf: number | null;
  /** When this device last received a gold rate (drives the hourly refresh). */
  goldPriceFetchedAt: number | null;
  /** Dollar price and exchange rate from the same fetch as the rupee rate. */
  goldUsdPerOz: number | null;
  goldUsdInr: number | null;
  goldPriceLoading: boolean;
  goldPriceError: boolean;
  setGoldPrice: (pricePerGram: number, asOf: number, quote?: { usdPerOz?: number; usdInr?: number }) => void;
  setGoldPriceLoading: (loading: boolean) => void;
  setGoldPriceError: (error: boolean) => void;
}

export const useLivePricesStore = create<LivePricesState>()(
  persist(
    // NOTE on the guards below: with the `persist` middleware EVERY set() call
    // serialises the cached prices and writes them to localStorage
    // synchronously — even when nothing changed. The poll loops call these
    // setters every few seconds, so each one skips the set() entirely when the
    // value is already what it should be.
    (set, get) => ({
      prices: {},
      previousCloses: {},
      sipValues: {},
      lastUpdated: null,
      pricesUpdatedAt: null,
      loading: false,
      pricesAttempted: false,
      sipValuesAttempted: false,
      goldAttempted: false,
      setGoldAttempted: (goldAttempted) =>
        whenCalm(() => {
          if (get().goldAttempted !== goldAttempted) set({ goldAttempted });
        }),
      // MERGE into the existing map. A poll where one symbol's request failed
      // used to replace the whole map, silently dropping that symbol — its row
      // then fell back to the old saved value (a wrong number) until the next
      // poll got lucky. Now the last good live price is kept instead.
      setPrices: (prices) =>
        whenCalm(() => {
          set((s) => ({
            prices: { ...s.prices, ...prices },
            lastUpdated: Date.now(),
            pricesUpdatedAt: Date.now(),
            loading: false,
          }));
        }),
      setPreviousCloses: (previousCloses) =>
        whenCalm(() => {
          const prev = get().previousCloses;
          const changed = Object.entries(previousCloses).some(([k, v]) => prev[k] !== v);
          if (changed) set({ previousCloses: { ...prev, ...previousCloses } });
        }),
      setSipValues: (sipValues) =>
        whenCalm(() => {
          set((s) => ({ sipValues: { ...s.sipValues, ...sipValues }, lastUpdated: Date.now() }));
        }),
      setLoading: (loading) =>
        whenCalm(() => {
          if (get().loading !== loading) set({ loading });
        }),
      setPricesAttempted: (pricesAttempted) =>
        whenCalm(() => {
          if (get().pricesAttempted !== pricesAttempted) set({ pricesAttempted });
        }),
      setSipValuesAttempted: (sipValuesAttempted) =>
        whenCalm(() => {
          if (get().sipValuesAttempted !== sipValuesAttempted) set({ sipValuesAttempted });
        }),
      goldPricePerGram: null,
      goldPriceAsOf: null,
      goldPriceFetchedAt: null,
      goldUsdPerOz: null,
      goldUsdInr: null,
      goldPriceLoading: false,
      goldPriceError: false,
      setGoldPrice: (goldPricePerGram, goldPriceAsOf, quote) =>
        whenCalm(() => {
          set({
            goldPricePerGram,
            goldPriceAsOf,
            goldPriceFetchedAt: Date.now(),
            ...(quote?.usdPerOz ? { goldUsdPerOz: quote.usdPerOz, goldUsdInr: quote.usdInr ?? null } : {}),
            goldPriceLoading: false,
            goldPriceError: false,
          });
        }),
      setGoldPriceLoading: (goldPriceLoading) =>
        whenCalm(() => {
          if (get().goldPriceLoading !== goldPriceLoading) set({ goldPriceLoading });
        }),
      setGoldPriceError: (goldPriceError) =>
        whenCalm(() => {
          if (get().goldPriceError !== goldPriceError) set({ goldPriceError });
        }),
    }),
    {
      // Cache the last real fetched prices across page loads/refreshes, so
      // the next visit can show them instantly instead of an empty state
      // that has to wait out a fresh network round-trip first. A fresh
      // fetch still kicks off in the background and silently corrects
      // anything that's changed since — this only avoids the *wait*, it
      // doesn't skip the refresh.
      name: 'aurafin-live-prices-cache',
      storage: createJSONStorage(() => throttledStorage),
      partialize: (s) => ({
        prices: s.prices,
        previousCloses: s.previousCloses,
        sipValues: s.sipValues,
        lastUpdated: s.lastUpdated,
        pricesUpdatedAt: s.pricesUpdatedAt,
        goldPricePerGram: s.goldPricePerGram,
        goldPriceAsOf: s.goldPriceAsOf,
        goldUsdPerOz: s.goldUsdPerOz,
        goldUsdInr: s.goldUsdInr,
      }),
    }
  )
);

/** Resolve live LTP for a symbol, falling back to stored avg or computed price. */
export function resolveLivePrice(
  symbol: string | undefined,
  prices: Record<string, number>,
  fallback?: number
): number | undefined {
  if (!symbol) return fallback;
  const live = prices[symbol.toUpperCase()];
  return live ?? fallback;
}

/** Resolve yesterday's close for a symbol, if the last quote included one. */
export function resolvePreviousClose(
  symbol: string | undefined,
  previousCloses: Record<string, number>
): number | undefined {
  if (!symbol) return undefined;
  return previousCloses[symbol.toUpperCase()];
}

/** Resolve the live auto-calculated value for a linked SIP, keyed by scheme code. */
export function resolveSipLiveValue(
  symbol: string | undefined,
  sipValues: Record<string, SipLiveEntry>
): SipLiveEntry | undefined {
  if (!symbol) return undefined;
  return sipValues[symbol.trim()];
}

/** A cached price map only counts as "ready to show" if it is this recent;
 *  older than that, screens wait for the first real fetch (a second or two)
 *  instead of flashing yesterday's numbers. */
export const PRICE_CACHE_MAX_AGE_MS = 10 * 60 * 1000;
export function isPriceCacheFresh(pricesUpdatedAt: number | null, now: number = Date.now()): boolean {
  return pricesUpdatedAt !== null && now - pricesUpdatedAt <= PRICE_CACHE_MAX_AGE_MS;
}

/** Oldest saved price that may still be shown (briefly) while the first live fetch is slow.
 *  Only used after a short startup grace period -- see useStartupGrace. The live poll then
 *  replaces it silently; the "updated at" line shows how old the data was. */
export const PRICE_CACHE_USABLE_MS = 7 * 24 * 60 * 60 * 1000;
export function isPriceCacheUsable(pricesUpdatedAt: number | null, now: number = Date.now()): boolean {
  return pricesUpdatedAt !== null && now - pricesUpdatedAt <= PRICE_CACHE_USABLE_MS;
}
