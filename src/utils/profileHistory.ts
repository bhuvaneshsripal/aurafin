/**
 * Net worth history for ONE household profile.
 *
 * Saved snapshots (the "Net worth over time" data) only store a single household-wide total, so a
 * profile such as "Amma" has no saved history of its own. This rebuilds it for the last year from
 * what the profile really holds:
 *
 *   - Stocks / ETFs with a ticker: units held on each day (from the profile's own buy and sell
 *     dates) × that day's real closing price.
 *   - Everything else (cash, FDs, PPF, gold, funds without a price feed …): today's value, counted
 *     from the day it was started (or the whole span when it has no date).
 *   - Liabilities: today's outstanding amount.
 *
 * So it is an estimate built from real prices and the profile's own dates — not a saved record.
 */
import type { Asset, Snapshot } from '../types';
import { computeHoldingPnl, isFullySold } from './investmentPnl';
import { fetchStockHistory, type Exchange, type Market } from './stockDetail';
import { resolveAssetValues } from './assetValues';
import { toIsoDate } from './date';

type Daily = Array<[number, number]>; // [time ms, close]

const TTL = 30 * 60 * 1000;
const cache = new Map<string, { at: number; v: Daily | null }>();

async function dailyCloses(symbol: string, market: Market, exchange: Exchange): Promise<Daily | null> {
  const key = `${market}|${exchange}|${symbol}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  try {
    const hist = await fetchStockHistory(symbol, market, exchange, '1Y');
    const daily: Daily = hist.points.filter((p) => p[4] > 0).map((p) => [p[0], p[4]]);
    const v = daily.length > 0 ? daily : null;
    cache.set(key, { at: Date.now(), v });
    return v;
  } catch {
    return null; // one stock failing must not blank the whole chart
  }
}

const symbolInfo = (a: Asset) => {
  const raw = a.symbol;
  if (!raw) return null;
  return {
    symbol: raw.replace(/\.(NS|BO)$/i, ''),
    market: (a.market ?? 'IN') as Market,
    exchange: (/\.BO$/i.test(raw) ? 'BSE' : 'NSE') as Exchange,
  };
};

export async function buildProfileHistory(
  /** Every holding of the profile, sold-out ones included (they were held for part of the span). */
  assets: Asset[],
  /** Total outstanding liabilities of the profile, today. */
  liabilitiesTotal: number,
  livePrices: Record<string, number>,
  sipValues: Parameters<typeof resolveAssetValues>[2],
  goldPricePerGram: number | null
): Promise<Snapshot[]> {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 1);
  const cutoffIso = toIsoDate(cutoff);
  const todayIso = toIsoDate();

  interface Priced {
    series: Daily;
    scale: number;
    buys: { date?: string; qty: number }[];
    sells: { date?: string; qty: number }[];
  }
  interface Flat { value: number; from?: string }
  const priced: Priced[] = [];
  const flats: Flat[] = [];
  let firstDate: string | undefined;
  const noteDate = (d?: string) => {
    if (d && (!firstDate || d < firstDate)) firstDate = d;
  };

  const jobs = assets.map(async (a) => {
    const cur = resolveAssetValues(a, livePrices, sipValues, goldPricePerGram);
    const pnl = computeHoldingPnl(a, cur.currentPrice, cur.isLive);
    const info = pnl.kind === 'lot' ? symbolInfo(a) : null;
    pnl.buyLots.forEach((l) => noteDate(l.date));
    if (a.startDate) noteDate(a.startDate);

    if (info) {
      const series = await dailyCloses(info.symbol, info.market, info.exchange);
      if (series) {
        // Non-INR holdings: scale the price series so today's point equals today's value.
        const lastClose = series[series.length - 1][1];
        const priceNow = cur.currentPrice ?? lastClose;
        const scale = pnl.remainingQty > 0 && priceNow > 0 ? cur.value / (pnl.remainingQty * priceNow) : 1;
        priced.push({
          series,
          scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
          buys: pnl.buyLots.map((l) => ({ date: l.date, qty: l.qty })),
          sells: pnl.sales.map((s) => ({ date: s.date, qty: s.quantity })),
        });
        return;
      }
    }
    if (isFullySold(a)) return;
    const earliestLot = pnl.buyLots.map((l) => l.date).filter((d): d is string => !!d).sort()[0];
    flats.push({ value: cur.value, from: a.startDate ?? earliestLot });
  });
  await Promise.all(jobs);

  if (priced.length === 0) return [];

  // One point per trading day found in any holding's price history, within the last year.
  const days = new Set<string>();
  for (const p of priced) for (const [t] of p.series) {
    const iso = toIsoDate(new Date(t));
    if (iso >= cutoffIso && iso < todayIso) days.add(iso);
  }
  const grid = [...days].sort().filter((d) => !firstDate || d >= firstDate);

  const closeOn = (series: Daily, iso: string) => {
    let pick = series[0][1];
    for (const [t, c] of series) {
      if (toIsoDate(new Date(t)) <= iso) pick = c;
      else break;
    }
    return pick;
  };

  const out: Snapshot[] = [];
  for (const d of grid) {
    let assetsTotal = 0;
    for (const p of priced) {
      const bought = p.buys.reduce((n, l) => (!l.date || l.date <= d ? n + l.qty : n), 0);
      const sold = p.sells.reduce((n, s) => (s.date && s.date <= d ? n + s.qty : n), 0);
      const qty = Math.max(0, bought - sold);
      if (qty > 0) assetsTotal += qty * closeOn(p.series, d) * p.scale;
    }
    for (const f of flats) if (!f.from || f.from <= d) assetsTotal += f.value;
    out.push({
      id: `hist-${d}`,
      date: d,
      netWorth: assetsTotal - liabilitiesTotal,
      totalAssets: assetsTotal,
      totalLiabilities: liabilitiesTotal,
    });
  }
  return out;
}
