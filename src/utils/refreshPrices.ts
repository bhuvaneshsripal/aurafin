import { useLivePricesStore } from '../store/livePricesStore';

/** Fired to ask useLivePrices for an immediate price fetch (it normally polls every second on its own). */
export const REFRESH_PRICES_EVENT = 'aurafin:refresh-prices';

/**
 * Asks for fresh prices right now and resolves once they arrive (or after `maxWaitMs`, e.g. offline).
 * Used by pull-to-refresh and the "Updated" button.
 */
export function requestPriceRefresh(maxWaitMs = 3500): Promise<void> {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    let done = false;
    let unsubscribe: () => void = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      unsubscribe();
      if (timer !== undefined) clearTimeout(timer);
      resolve();
    };
    unsubscribe = useLivePricesStore.subscribe((s) => {
      if ((s.pricesUpdatedAt ?? 0) >= startedAt) finish();
    });
    timer = setTimeout(finish, maxWaitMs);
    window.dispatchEvent(new Event(REFRESH_PRICES_EVENT));
  });
}
