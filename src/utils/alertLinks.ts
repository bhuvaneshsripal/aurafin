/** Where tapping an alert should lead. Shared by the in-app bell, the phone notifications the app
 *  raises itself, and (as plain strings) the push notifications the server sends. */

/** A holding's Holding details page (Wealth restores it from ?holding=<id>). */
export const holdingAlertUrl = (assetId: string) => `/wealth?tab=assets&holding=${encodeURIComponent(assetId)}`;

/** A stock's quote page, the same /stock page search and the Watchlist open. */
export function stockAlertUrl(symbol: string, market: 'IN' | 'US', name?: string, exchange?: string): string {
  const bareSym = symbol.replace(/\.(NS|BO)$/i, '').toUpperCase();
  const ex = market === 'US' ? 'US market' : exchange === 'BSE' || /\.BO$/i.test(symbol) ? 'BSE' : 'NSE';
  const qs = new URLSearchParams({ symbol: bareSym, market, ex });
  if (name) qs.set('name', name);
  return `/stock?${qs.toString()}`;
}

/** Only ever follow in-app paths (a notification payload must never send the app elsewhere). */
export const isInAppPath = (url: unknown): url is string =>
  typeof url === 'string' && url.startsWith('/') && !url.startsWith('//');
