import { useEffect, useRef } from 'react';
import { useLivePricesStore } from '../store/livePricesStore';
import { fetchLiveGoldPrice } from '../utils/goldPrice';
import { useGoldSettingsStore, applyGoldPremium } from '../store/goldSettingsStore';

// The gold rate refreshes on its own once an hour (and once when the app opens). For a newer rate
// at any time, the refresh button on the Live gold price card fetches it immediately.
const REFRESH_MS = 60 * 60 * 1000;
// How often to check whether the hour is up. This only reads the clock; it does not call the API.
const CHECK_MS = 60 * 1000;

/**
 * Polls the live 24K gold rate (see api/market/gold.js) app-wide, so the
 * Dashboard "Live Gold Price" ticker (24K + derived 22K) always has a
 * fresh number — not just for people who already hold a Gold asset.
 * Silver/Platinum aren't covered — only 24K gold has a free, keyless spot
 * source wired up.
 */
export function useLiveGoldPrice() {
  const setGoldPrice = useLivePricesStore((s) => s.setGoldPrice);
  const setGoldPriceLoading = useLivePricesStore((s) => s.setGoldPriceLoading);
  const setGoldPriceError = useLivePricesStore((s) => s.setGoldPriceError);
  const setGoldAttempted = useLivePricesStore((s) => s.setGoldAttempted);
  // Calibration % (import duty + GST + dealer margin) applied on top of the
  // raw global-spot-derived rate — see goldSettingsStore.ts. Applying it once
  // here, before it ever hits the store, means every screen that reads
  // goldPricePerGram (Dashboard ticker, Wealth asset auto-fill, etc.) gets
  // the calibrated number automatically.
  const premiumPercent = useGoldSettingsStore((s) => s.premiumPercent);
  const fetching = useRef(false);

  useEffect(() => {
    const refresh = async () => {
      if (fetching.current) return;
      fetching.current = true;
      // Only the very first fetch shows "loading"; later ones keep the saved rate on screen.
      if (useLivePricesStore.getState().goldPricePerGram === null) setGoldPriceLoading(true);
      const result = await fetchLiveGoldPrice();
      if (result) {
        setGoldPrice(applyGoldPremium(result.pricePerGram24k, premiumPercent), result.asOf, result);
      } else {
        setGoldPriceError(true);
        setGoldPriceLoading(false);
      }
      fetching.current = false;
      setGoldAttempted(true);
    };

    let lastAttempt = 0;
    const run = () => {
      lastAttempt = Date.now();
      void refresh();
    };
    run();

    // A manual refresh also updates goldPriceFetchedAt, so the next automatic one is an hour after it.
    // If a fetch failed, the saved time stays old and this tries again at the next check.
    const runIfDue = () => {
      const fetchedAt = useLivePricesStore.getState().goldPriceFetchedAt ?? 0;
      const now = Date.now();
      if (now - fetchedAt >= REFRESH_MS && now - lastAttempt >= CHECK_MS) run();
    };
    const id = setInterval(runIfDue, CHECK_MS);
    // Timers pause or slow down in the background, so check again on returning to the app.
    const onVisible = () => {
      if (!document.hidden) runIfDue();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [setGoldPrice, setGoldPriceLoading, setGoldPriceError, setGoldAttempted, premiumPercent]);
}
