/**
 * Live 24K gold price per gram (INR) — see api/market/gold.js for the
 * upstream sources and important caveats (global spot estimate, not an
 * exact city retail rate).
 */
import { fetchWithTimeout } from './fetchWithTimeout';

const GOLD_BASE = '/api/market/gold';

// Standard jewellery-trade purity ratio: 22K gold is 22/24 parts pure gold
// by weight, so its rate is simply the 24K rate scaled down by 22/24 —
// this is the same math digital-gold apps use to derive 22K from spot.
const PURITY_22K = 22 / 24;

export function goldPricePerGram22k(pricePerGram24k: number): number {
  return pricePerGram24k * PURITY_22K;
}

export interface LiveGoldPrice {
  pricePerGram24k: number;
  currency: string;
  asOf: number;
  /** The international (dollar) price and exchange rate the rupee figure was worked out from. */
  usdPerOz?: number;
  usdInr?: number;
}

/** `fresh` skips the CDN's 60-second cache (used by the manual refresh button). */
export async function fetchLiveGoldPrice(fresh = false): Promise<LiveGoldPrice | null> {
  try {
    const res = await fetchWithTimeout(fresh ? `${GOLD_BASE}${GOLD_BASE.includes('?') ? '&' : '?'}t=${Date.now()}` : GOLD_BASE, 20_000);
    if (!res.ok) return null;
    const json = await res.json();
    const price = json?.pricePerGram24k;
    if (typeof price !== 'number' || !Number.isFinite(price)) return null;
    return {
      pricePerGram24k: price,
      usdPerOz: typeof json?.usdPerOz === 'number' ? json.usdPerOz : undefined,
      usdInr: typeof json?.usdInr === 'number' ? json.usdInr : undefined,
      currency: typeof json?.currency === 'string' ? json.currency : 'INR',
      asOf: typeof json?.asOf === 'number' ? json.asOf : Date.now(),
    };
  } catch {
    return null;
  }
}
