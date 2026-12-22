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

/** Closing price on (or just before) the day the span began, and that day's date. */
export interface StartPrice { price: number; iso: string }

type Daily = Array<[number, number]>; // [time ms, close]
type DailyRange = '3M' | '1Y';

const TTL = 30 * 60 * 1000;
const cache = new Map<string, { at: number; v: Daily }>();
const keyOf = (sym: string, market: Market, ex: Exchange, r: DailyRange) => `${market}|${ex}|${sym}|${r}`;

/** Daily closes are enough to find "the close 7 days / 1 month / 1 year ago": 1W and 1M share 3 months of daily candles. */
const RANGE_FOR: Record<PeriodKey, DailyRange> = { '1W': '3M', '1M': '3M', '1Y': '1Y' };

/** The calendar day the span starts on: 7 days, 1 month or 1 year before today. */
function targetDate(r: PeriodKey, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (r === '1W') d.setDate(d.getDate() - 7);
  else if (r === '1M') d.setMonth(d.getMonth() - 1);
  else d.setFullYear(d.getFullYear() - 1);
  return toIsoDate(d);
}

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
  const hit = cache.get(keyOf(s.symbol, s.market, s.exchange, RANGE_FOR[r]));
  if (!hit || Date.now() - hit.at >= TTL || hit.v.length === 0) return undefined;
  const target = targetDate(r);
  // Last close on or before the start day (a weekend / holiday falls back to the previous trading day);
  // if the history begins later than that, its first close is the best available start.
  let pick = hit.v[0];
  for (const p of hit.v) {
    if (toIsoDate(new Date(p[0])) <= target) pick = p;
    else break;
  }
  return { price: pick[1], iso: toIsoDate(new Date(pick[0])) };
}

/**
 * Fetches (and caches) daily history for every holding, a few at a time.
 * Resolves to how many requests failed, so the caller can try those again.
 */
export async function loadStartPrices(holdings: HoldingPnl[]): Promise<number> {
  const jobs: { s: NonNullable<ReturnType<typeof symbolInfo>>; r: DailyRange }[] = [];
  const seen = new Set<string>();
  for (const h of holdings) {
    const s = symbolInfo(h);
    if (!s) continue;
    for (const r of ['3M', '1Y'] as DailyRange[]) {
      const k = keyOf(s.symbol, s.market, s.exchange, r);
      if (seen.has(k)) continue;
      seen.add(k);
      const hit = cache.get(k);
      if (!hit || Date.now() - hit.at >= TTL) jobs.push({ s, r });
    }
  }
  let next = 0;
  let failed = 0;
  await Promise.all(
    Array.from({ length: Math.min(6, jobs.length) }, async () => {
      while (next < jobs.length) {
        const { s, r } = jobs[next++];
        try {
          const hist = await fetchStockHistory(s.symbol, s.market, s.exchange, r as RangeKey);
          const daily: Daily = hist.points.filter((p) => p[4] > 0).map((p) => [p[0], p[4]]);
          if (daily.length) cache.set(keyOf(s.symbol, s.market, s.exchange, r), { at: Date.now(), v: daily });
          else failed++;
        } catch {
          failed++; // one stock failing must not block the rest
        }
      }
    })
  );
  return failed;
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
    if (h.kind !== 'lot' || h.asset.currency !== 'INR') continue; // ₹ only, same as the 1D figure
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

/** One holding's profit / loss over a span, plus how many trading days the span really had. */
export interface HoldingPeriodResult {
  pnl: number;
  /** Return on what was held at the start plus anything bought during the span. */
  percent: number;
  startIso: string;
  startPrice: number;
  /** Trading sessions after the start day (weekends / holidays are not counted). */
  tradingDays: number;
}

/**
 * Same maths as computePeriodPnl, but for one holding, so a list can show each stock on its own.
 * Returns null when the history is not loaded yet, there is no live price, or nothing was held in the span.
 */
export function holdingPeriodPnl(
  h: HoldingPnl,
  r: PeriodKey,
  priceNow: (h: HoldingPnl) => number | undefined
): HoldingPeriodResult | null {
  if (h.kind !== 'lot') return null;
  const start = cachedStart(h, r);
  const s = symbolInfo(h);
  if (!start || !s) return null;
  const buys = h.buyLots.filter((l) => !!l.date && l.date > start.iso);
  const sells = h.sales.filter((x) => !!x.date && x.date > start.iso);
  const boughtQty = buys.reduce((n, l) => n + l.qty, 0);
  const soldQty = sells.reduce((n, x) => n + x.quantity, 0);
  const boughtAmt = buys.reduce((n, l) => n + l.amount, 0);
  const soldAmt = sells.reduce((n, x) => n + x.saleValue, 0);
  const now = priceNow(h);
  if (h.remainingQty > 0 && now === undefined) return null;
  const qtyStart = Math.max(0, h.remainingQty - boughtQty + soldQty);
  if (qtyStart === 0 && boughtQty === 0) return null;
  const pnl = h.remainingQty * (now ?? 0) - qtyStart * start.price - boughtAmt + soldAmt;
  const base = qtyStart * start.price + boughtAmt;
  const hit = cache.get(keyOf(s.symbol, s.market, s.exchange, RANGE_FOR[r]));
  const tradingDays = Math.max(1, (hit?.v ?? []).filter((p) => toIsoDate(new Date(p[0])) > start.iso).length);
  return { pnl, percent: base > 0 ? (pnl / base) * 100 : 0, startIso: start.iso, startPrice: start.price, tradingDays };
}

/** Daily closes (oldest first) for the 1-week view, with the start-of-week day first. Empty until history loads. */
export function weekDailySeries(h: HoldingPnl): { iso: string; close: number }[] {
  const s = symbolInfo(h);
  const start = cachedStart(h, '1W');
  if (!s || !start) return [];
  const hit = cache.get(keyOf(s.symbol, s.market, s.exchange, RANGE_FOR['1W']));
  if (!hit) return [];
  const out = [{ iso: start.iso, close: start.price }];
  for (const p of hit.v) {
    const iso = toIsoDate(new Date(p[0]));
    if (iso > start.iso) out.push({ iso, close: p[1] });
  }
  return out;
}

/** Every cached daily close (about 3 months, oldest first), and when it was fetched. */
export function dailyCloses(h: HoldingPnl): { fetchedAt: number; closes: { iso: string; close: number }[] } | null {
  const s = symbolInfo(h);
  if (!s) return null;
  const hit = cache.get(keyOf(s.symbol, s.market, s.exchange, RANGE_FOR['1W']));
  if (!hit) return null;
  return { fetchedAt: hit.at, closes: hit.v.map((p) => ({ iso: toIsoDate(new Date(p[0])), close: p[1] })) };
}
