import type { Exchange, Market } from './stockDetail';

/** Past dividends for a stock (ex-date + amount per share), newest first. */
export interface DividendPayment {
  /** Ex-dividend date, ms since epoch */
  date: number;
  /** Amount per share, in the stock's currency */
  amount: number;
}
export interface DividendData {
  symbol: string;
  currency: string;
  dividends: DividendPayment[];
}
export interface DividendSummary {
  /** Paid anything in the last 12 months */
  paysNow: boolean;
  /** Has ever paid (in the last 10 years of data) */
  everPaid: boolean;
  /** Sum of the last 12 months, per share */
  ttmPerShare: number;
  /** Payments in the last 12 months */
  paymentsTtm: number;
  /** ttm / price, in percent (null without a price) */
  yieldPct: number | null;
  last: DividendPayment | null;
}

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const TTL = 6 * 60 * 60 * 1000;
const mem = new Map<string, { at: number; data: DividendData }>();
const inflight = new Map<string, Promise<DividendData>>();

const key = (symbol: string, market: Market, exchange: Exchange) => `${market}:${exchange}:${symbol.toUpperCase()}`;

/** Loads a stock's dividend history; kept in memory for a few hours and shared between callers. */
export function fetchDividends(symbol: string, market: Market, exchange: Exchange): Promise<DividendData> {
  const k = key(symbol, market, exchange);
  const hit = mem.get(k);
  if (hit && Date.now() - hit.at < TTL) return Promise.resolve(hit.data);
  const running = inflight.get(k);
  if (running) return running;
  const p = fetch(
    `/api/market/valuation?mode=dividends&symbol=${encodeURIComponent(symbol)}&market=${market}&exchange=${exchange}`
  )
    .then((r) => {
      if (!r.ok) throw new Error(`Dividend request failed (${r.status})`);
      return r.json() as Promise<DividendData>;
    })
    .then((data) => {
      mem.set(k, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

export function summarizeDividends(data: DividendData, price: number | null): DividendSummary {
  const cutoff = Date.now() - YEAR_MS;
  const recent = data.dividends.filter((d) => d.date >= cutoff);
  const ttmPerShare = recent.reduce((n, d) => n + d.amount, 0);
  return {
    paysNow: recent.length > 0,
    everPaid: data.dividends.length > 0,
    ttmPerShare,
    paymentsTtm: recent.length,
    yieldPct: price && price > 0 && ttmPerShare > 0 ? (ttmPerShare / price) * 100 : null,
    last: data.dividends[0] ?? null,
  };
}

/** Calendar year and month (0 = Jan) of an ex-date, read on the exchange's own clock. */
function exYearMonth(ms: number, market: Market): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'numeric',
    timeZone: market === 'US' ? 'America/New_York' : 'Asia/Kolkata',
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month') - 1 };
}

export interface DividendMonth {
  /** 0 = Jan */
  month: number;
  /** In how many of the last years this month had a dividend */
  times: number;
  /** The latest year this month had one (null if none) */
  lastYear: number | null;
  /** Total per share paid in this month of that latest year */
  lastAmount: number;
}
export interface DividendYear {
  year: number;
  total: number;
  /** Oldest first */
  payments: DividendPayment[];
}

/** Past dividends arranged by calendar month and by year, over the last `years` years.
 *  The window is whole months, so every month appears exactly `years` times in it. */
export function dividendCalendar(data: DividendData, market: Market, years = 5, now = Date.now()) {
  const today = exYearMonth(now, market);
  const index = (d: { year: number; month: number }) => d.year * 12 + d.month;
  const first = index(today) - years * 12 + 1;

  const months: DividendMonth[] = Array.from({ length: 12 }, (_, month) => ({ month, times: 0, lastYear: null, lastAmount: 0 }));
  const seen = new Set<number>();
  const byYear = new Map<number, DividendYear>();

  for (const p of [...data.dividends].sort((a, b) => a.date - b.date)) {
    const when = exYearMonth(p.date, market);
    if (index(when) < first) continue;

    const m = months[when.month];
    if (!seen.has(index(when))) {
      seen.add(index(when));
      m.times += 1;
    }
    // Oldest first, so a newer year replaces the amount and a second payment in the same month adds to it.
    m.lastAmount = m.lastYear === when.year ? m.lastAmount + p.amount : p.amount;
    m.lastYear = when.year;

    const y = byYear.get(when.year) ?? { year: when.year, total: 0, payments: [] };
    y.total += p.amount;
    y.payments.push(p);
    byYear.set(when.year, y);
  }

  return {
    months,
    years: [...byYear.values()].sort((a, b) => b.year - a.year),
    currentYear: today.year,
    currentMonth: today.month,
  };
}
