import { useEffect, useState } from 'react';
import { fetchLiveQuotes, type PriceLookup } from '../utils/marketPrices';
import { REFRESH_PRICES_EVENT } from '../utils/refreshPrices';

const REFRESH_MS = 60_000;

/** Today's price for any list of stocks, refreshed each minute (the app-wide poll only covers units held).
 *  Keyed by `PriceLookup.key`. */
export function useQuotes(lookups: PriceLookup[]): Record<string, number> {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const signature = lookups.map((l) => `${l.key}|${l.isin ?? ''}|${l.market}`).sort().join(',');

  useEffect(() => {
    if (!signature) return;
    let stopped = false;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const quotes = await fetchLiveQuotes(lookups);
        if (stopped || quotes.size === 0) return;
        setPrices((prev) => {
          const next = { ...prev };
          quotes.forEach((q, key) => (next[key] = q.price));
          return next;
        });
      } catch {
        /* offline: keep the last prices */
      }
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener(REFRESH_PRICES_EVENT, refresh);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener(REFRESH_PRICES_EVENT, refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return prices;
}
