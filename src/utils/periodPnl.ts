/**
 * Profit / loss over the last 1W / 1M / 1Y for the Net worth card.
 *
 * It does NOT depend on saved net-worth snapshots (those are only taken on Saturdays, so a
 * new account has none and the switcher stayed greyed out). Instead, for every stock / ETF
 * with a ticker it takes the real historical price from the start of the span and works out
 *
 *   profit = value now − value at the start − money put in during the span + money taken out (sales)
 *
 * so buying more shares never shows up as profit, and selling never shows up as a loss.
 * Holdings with no price history (FDs, PPF, cash …) have no market move and are left out.
 */
import { fetchStockHistory, type Exchange, type Market, type RangeKey } from './stockDetail';
import type { HoldingPnl } from './investmentPnl';
import { toIsoDate } from './date';

export type PeriodKey = '1W' | '1M' | '1Y';
export const PERIOD_KEYS: PeriodKey[] = ['1W', '1M', '1Y'];

/** First close of the span, and the date it belongs to. */
export interface StartPrice { price: number; iso: string }

const TTL = 30 * 60 * 1000;
const cache = new Map<string, { at: number; v: StartPrice }>();
const keyOf = (sym: string, market: Market, ex: Exchange, r: PeriodKey) => `${market}|${ex}|${sym}|${r}`;

export const symbolInfo = (h: HoldingPnl) => {
  const raw = h.asset.symbol;
  if (!raw) return null;
  return {
    symbol: raw.replace(/\.(NS|BO)$/i, ''),
    market: (h.asset.market ?? 'IN') as Market,
    exchange: (/\.BO$/i.test(raw) ? 'BSE' : 'NSE') as Exchange,
  };
};

export function cachedStart(h: HoldingPnl, r: PeriodKey): StartPrice | undefined {
  const s = symbolInfo(h);
  if (!s) return undefined;
  const hit = cache.get(keyOf(s.symbol, s.market, s.exchange, r));
  return hit && Date.now() - hit.at < TTL ? hit.v : undefined;
}

/** Fetches (and caches) the starting price of every span for every holding, a few at a time. */
export async function loadStartPrices(holdings: HoldingPnl[]): Promise<void> {
  const jobs: { s: NonNullable<ReturnType<typeof symbolInfo>>; r: PeriodKey }[] = [];
  const seen = new Set<string>();
  for (const h of holdings) {
    const s = symbolInfo(h);
    if (!s) continue;
    for (const r of PERIOD_KEYS) {
      const k = keyOf(s.symbol, s.market, s.exchange, r);
      if (seen.has(k)) continue;
      seen.add(k);
      const hit = cache.get(k);
      if (!hit || Date.now() - hit.at >= TTL) jobs.push({ s, r });
    }
  }
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, jobs.length) }, async () => {
      while (next < jobs.length) {
        const { s, r } = jobs[next++];
        try {
          const hist = await fetchStockHistory(s.symbol, s.market, s.exchange, r as RangeKey);
          const first = hist.points.find((p) => p[4] > 0);
          if (first) cache.set(keyOf(s.symbol, s.market, s.exchange, r), { at: Date.now(), v: { price: first[4], iso: toIsoDate(new Date(first[0])) } });
        } catch {
          /* one stock failing must not block the rest; it is retried on the next load */
        }
      }
    })
  );
}

export interface PeriodResult { pnl: number; percent: number; trend: number[] }

/** Profit / loss for one span, or null when no holding could be priced for it. */
export function computePeriodPnl(
  holdings: HoldingPnl[],
  r: PeriodKey,
  priceNow: (h: HoldingPnl) => number | undefined
): PeriodResult | null {
  let pnl = 0;
  let base = 0;
  let any = false;
  for (const h of holdings) {
    if (h.kind !== 'lot') continue;
    const start = cachedStart(h, r);
    if (!start) continue;
    const buys = h.buyLots.filter((l) => !!l.date && l.date > start.iso);
    const sells = h.sales.filter((s) => !!s.date && s.date > start.iso);
    const boughtQty = buys.reduce((n, l) => n + l.qty, 0);
    const soldQty = sells.reduce((n, s) => n + s.quantity, 0);
    const boughtAmt = buys.reduce((n, l) => n + l.amount, 0);
    const soldAmt = sells.reduce((n, s) => n + s.saleValue, 0);
    const now = priceNow(h);
    if (h.remainingQty > 0 && now === undefined) continue;
    const qtyStart = Math.max(0, h.remainingQty - boughtQty + soldQty);
    // Bought before the span and gone before it started, nothing to measure.
    if (qtyStart === 0 && boughtQty === 0) continue;
    const valueNow = h.remainingQty * (now ?? 0);
    const valueStart = qtyStart * start.price;
    pnl += valueNow - valueStart - boughtAmt + soldAmt;
    base += valueStart + boughtAmt;
    any = true;
  }
  if (!any) return null;
  return { pnl: Math.round(pnl), percent: base > 0 ? (pnl / base) * 100 : 0, trend: [] };
}
