import type { Asset } from '../types';
import type { PriceLookup } from './marketPrices';

/** How to ask for today's price of a sold holding; `null` when it has no market quote
 *  (gold, or a mutual fund saved with a numeric scheme code). */
export function soldLookup(a: Asset): PriceLookup | null {
  if (a.assetClass === 'gold') return null;
  const key = (a.symbol?.trim() || a.name.trim()).toUpperCase();
  if (!key || /^\d+$/.test(key)) return null;
  if (!a.symbol && a.assetClass !== 'stock' && a.assetClass !== 'etf') return null;
  return { key, isin: a.isin, name: a.name, market: a.currency === 'USD' ? 'US' : 'IN' };
}

/** What the sold units' price has done since the sale, ignoring fees and tax.
 *  Positive `diff`: the price rose, so that much gain was missed. Negative: selling avoided that fall. */
export function sinceSold(quantity: number, sellPrice: number, currentPrice: number) {
  const diff = Math.round((currentPrice - sellPrice) * quantity * 100) / 100;
  const percent = sellPrice > 0 ? ((currentPrice - sellPrice) / sellPrice) * 100 : 0;
  return { diff, percent };
}
