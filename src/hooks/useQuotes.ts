import { useEffect, useState } from 'react';
import { fetchLiveQuotes, type PriceLookup } from '../utils/marketPrices';
import { REFRESH_PRICES_EVENT } from '../utils/refreshPrices';

const REFRESH_MS = 60_000;

/** Today's price for any list of stocks, refreshed each minute (the app-wide poll only covers units held).
 *  Keyed by `PriceLookup.key`. With `officialClose`, a finished session is priced at the exchange's
 *  closing price (as brokers show it) instead of the last trade. With `whileHidden`, it keeps
 *  checking while the tab is in the background (for alerts). */
export function useQuotes(lookups: PriceLookup[], options: QuoteOptions = {}): Record<string, number> {
  return useQuotesStatus(lookups, options).prices;
}

type QuoteOptions = { officialClose?: boolean; whileHidden?: boolean };

/** Same as useQuotes, plus `loading`: true until the first fetch for this list has finished. */
export function useQuotesStatus(lookups: PriceLookup[], { officialClose = false, whileHidden = false }: QuoteOptions = {}) {
  const [settled, setSettled] = useState('');
  const [prices, setPrices] = useState<Record<string, number>>({});
  const signature = lookups.map((l) => `${l.key}|${l.isin ?? ''}|${l.market}`).sort().join(',');

  useEffect(() => {
    if (!signature) return;
    let stopped = false;
    const refresh = async () => {
      if (document.hidden && !whileHidden) return;
      try {
        const quotes = await fetchLiveQuotes(lookups);
        if (stopped || quotes.size === 0) return;
        setPrices((prev) => {
          const next = { ...prev };
          quotes.forEach((q, key) => (next[key] = (officialClose ? q.close : undefined) ?? q.price));
          return next;
        });
      } catch {
        /* offline: keep the last prices */
      } finally {
        if (!stopped) setSettled(signature);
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

  return { prices, loading: signature !== '' && settled !== signature };
}
