/**
 * ONE definition of "today's move" for a book of holdings, used by BOTH the Overview
 * (Net worth card) and the Assets tab (1D returns) so the two screens can never disagree.
 *
 *   amount  = Σ quantity × (live price − previous close)
 *   percent = amount ÷ what those same holdings were worth at yesterday's close
 *
 * Counted: ₹ holdings with a symbol and quantity, a LIVE price and a previous close.
 * Left out: other currencies, holdings priced from an old saved number, fully sold holdings.
 * Between 8:00 and market open the move is pinned to 0 (same as everywhere else).
 */
import type { Asset } from '../types';
import { resolveAssetValues } from './assetValues';
import { isFullySold } from './investmentPnl';
import { resolvePreviousClose, type SipLiveEntry } from '../store/livePricesStore';

export interface BookDayChange {
  amount: number;
  percent: number;
}

export function computeBookDayChange(
  assets: Asset[],
  prices: Record<string, number>,
  sipValues: Record<string, SipLiveEntry>,
  goldPricePerGram: number | null,
  previousCloses: Record<string, number>,
  resetActive: boolean,
  /** Lets a caller that already valued every holding reuse that work. */
  resolve: (a: Asset) => ReturnType<typeof resolveAssetValues> = (a) => resolveAssetValues(a, prices, sipValues, goldPricePerGram)
): BookDayChange | null {
  let amount = 0;
  let prevValue = 0;
  let any = false;
  for (const a of assets) {
    if (isFullySold(a) || a.currency !== 'INR') continue;
    const c = resolve(a);
    const marketHolding = !!a.symbol && (a.quantity ?? 0) > 0;
    if (marketHolding && !c.isLive) continue;
    const prev = resolvePreviousClose(a.symbol, previousCloses);
    if (prev === undefined || c.currentPrice === undefined) continue;
    const qty = a.quantity ?? 0;
    any = true;
    amount += resetActive ? 0 : qty * (c.currentPrice - prev);
    prevValue += prev * qty;
  }
  if (!any) return null;
  // Whole paise, so float noise never shows as a tiny arrow.
  amount = Math.round(amount * 100) / 100;
  return { amount, percent: prevValue > 0 ? (amount / prevValue) * 100 : 0 };
}
