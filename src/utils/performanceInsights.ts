/**
 * Derived figures for the Performance page's "Deep dive" card. Pure functions over the
 * HoldingPnl list the page already builds, so they always agree with its totals.
 */
import type { HoldingPnl } from './investmentPnl';
import { fifoMatch, financialYearOf, taxGroupOf } from './capitalGains';
import { ASSET_CLASS_LABELS } from './taxonomy';

const EPS = 0.0001;
const isDate = (d: string | undefined): d is string => !!d && /^\d{4}-\d{2}-\d{2}/.test(d) && !d.startsWith('0000') && !d.startsWith('9999');

/** % rise from today's price needed to get back to cost; undefined when not in loss. */
export function breakEvenPercent(invested: number, value: number): number | undefined {
  return value > EPS && invested - value > EPS ? (invested / value - 1) * 100 : undefined;
}

export interface ClassRow {
  label: string;
  invested: number;
  value: number;
  unrealized: number;
  realized: number;
  total: number;
  /** Share of today's portfolio value, %. */
  weight: number;
  /** Total P&L over every rupee ever put in, %. */
  returnPct: number | undefined;
}

export function byAssetClass(holdings: HoldingPnl[]): ClassRow[] {
  const map = new Map<string, ClassRow & { bought: number }>();
  for (const h of holdings) {
    const label = ASSET_CLASS_LABELS[h.asset.assetClass];
    const r = map.get(label) ?? { label, invested: 0, value: 0, unrealized: 0, realized: 0, total: 0, weight: 0, returnPct: undefined, bought: 0 };
    r.invested += h.investedValue;
    r.value += h.currentValue;
    r.unrealized += h.unrealizedPnl ?? 0;
    r.realized += h.realizedPnl;
    r.total += h.totalPnl ?? h.realizedPnl;
    r.bought += h.totalBoughtAmount;
    map.set(label, r);
  }
  const all = [...map.values()];
  const totalValue = all.reduce((n, r) => n + r.value, 0);
  return all
    .map(({ bought, ...r }) => ({
      ...r,
      weight: totalValue > 0 ? (r.value / totalValue) * 100 : 0,
      returnPct: bought > 0 ? (r.total / bought) * 100 : undefined,
    }))
    .sort((a, b) => b.value - a.value || b.total - a.total);
}

export interface PeriodRow {
  key: string;
  label: string;
  pnl: number;
  sales: number;
}

/** Realized P&L grouped by calendar month or Indian financial year, oldest first. */
export function realizedByPeriod(holdings: HoldingPnl[], by: 'month' | 'fy'): { rows: PeriodRow[]; undated: number } {
  const map = new Map<string, PeriodRow>();
  let undated = 0;
  for (const h of holdings) {
    for (const s of h.sales) {
      if (!isDate(s.date)) {
        undated++;
        continue;
      }
      const key = by === 'month' ? s.date.slice(0, 7) : financialYearOf(s.date);
      const label =
        by === 'fy' ? key : new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      const r = map.get(key) ?? { key, label, pnl: 0, sales: 0 };
      r.pnl += s.realizedPnl;
      r.sales++;
      map.set(key, r);
    }
  }
  return { rows: [...map.values()].sort((a, b) => a.key.localeCompare(b.key)), undated };
}

export interface NamedSale {
  name: string;
  date: string | undefined;
  pnl: number;
}

export interface TradeStats {
  sales: number;
  wins: number;
  losses: number;
  winRate: number | undefined;
  avgWin: number | undefined;
  avgLoss: number | undefined;
  /** Total gains ÷ total losses; undefined when there are no losses. */
  profitFactor: number | undefined;
  /** Average realized P&L per sale. */
  expectancy: number | undefined;
  best: NamedSale | undefined;
  worst: NamedSale | undefined;
  fees: number;
  /** Quantity-weighted days held, for the winning and losing sales. */
  winDays: number | undefined;
  lossDays: number | undefined;
}

export function tradeStats(holdings: HoldingPnl[]): TradeStats {
  const sales: NamedSale[] = [];
  let fees = 0;
  // Days held, averaged per holding-unit so a share and a gram are never added together:
  // each FIFO slice is weighted by what it cost.
  const held = { win: { days: 0, cost: 0 }, loss: { days: 0, cost: 0 } };
  for (const h of holdings) {
    for (const s of h.sales) {
      sales.push({ name: h.asset.name, date: s.date, pnl: s.realizedPnl });
      fees += s.fees;
    }
    if (h.sales.length === 0) continue;
    for (const slice of fifoMatch(h).realised) {
      if (slice.daysHeld === undefined || !isDate(slice.buyDate) || !isDate(slice.sellDate)) continue;
      const bucket = slice.gain >= 0 ? held.win : held.loss;
      bucket.days += slice.daysHeld * slice.cost;
      bucket.cost += slice.cost;
    }
  }
  const wins = sales.filter((s) => s.pnl > EPS);
  const losses = sales.filter((s) => s.pnl < -EPS);
  const sum = (l: NamedSale[]) => l.reduce((n, s) => n + s.pnl, 0);
  const gain = sum(wins);
  const loss = -sum(losses);
  const sorted = [...sales].sort((a, b) => b.pnl - a.pnl);
  return {
    sales: sales.length,
    wins: wins.length,
    losses: losses.length,
    winRate: sales.length ? (wins.length / sales.length) * 100 : undefined,
    avgWin: wins.length ? gain / wins.length : undefined,
    avgLoss: losses.length ? -loss / losses.length : undefined,
    profitFactor: loss > 0 ? gain / loss : undefined,
    expectancy: sales.length ? (gain - loss) / sales.length : undefined,
    best: wins.length ? sorted[0] : undefined,
    worst: losses.length ? sorted[sorted.length - 1] : undefined,
    fees,
    winDays: held.win.cost > 0 ? held.win.days / held.win.cost : undefined,
    lossDays: held.loss.cost > 0 ? held.loss.days / held.loss.cost : undefined,
  };
}

/** Holdings that can be fairly compared with an Indian equity index: listed equity and equity
 *  funds with buy lots, where every buy and sale is dated. */
export function benchmarkHoldings(holdings: HoldingPnl[]): HoldingPnl[] {
  return holdings.filter(
    (h) =>
      h.kind === 'lot' &&
      taxGroupOf(h.asset.assetClass) === 'equity' &&
      h.buyLots.length > 0 &&
      // A holding still owned but with no price would count as worth nothing.
      (h.remainingQty <= EPS || h.currentValue > EPS) &&
      h.buyLots.every((l) => isDate(l.date)) &&
      h.sales.every((s) => isDate(s.date))
  );
}

export interface BenchmarkResult {
  invested: number;
  /** Today's value of what you still hold, plus everything you got back from sales. */
  yours: number;
  /** The same, had each rupee gone into the index on the same days. */
  index: number;
}

/**
 * Public-market-equivalent comparison: every buy puts the same rupees into the index that day,
 * every sale takes the same rupees out. `closes` is [time ms, close], oldest first.
 * Returns null when the price history does not reach back to the first buy.
 */
export function compareWithIndex(holdings: HoldingPnl[], closes: [number, number][]): BenchmarkResult | null {
  if (holdings.length === 0 || closes.length === 0) return null;
  const dayOf = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10); // IST calendar day
  const days = closes.map(([t]) => dayOf(t));
  const priceOn = (date: string) => {
    let lo = 0, hi = days.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (days[mid] <= date) lo = mid + 1;
      else hi = mid;
    }
    return lo ? closes[lo - 1][1] : undefined;
  };
  let units = 0;
  let invested = 0;
  let proceeds = 0;
  let value = 0;
  for (const h of holdings) {
    value += h.currentValue;
    for (const l of h.buyLots) {
      const p = priceOn(l.date!);
      if (!p) return null;
      units += l.amount / p;
      invested += l.amount;
    }
    for (const s of h.sales) {
      const p = priceOn(s.date!);
      if (!p) return null;
      units -= s.saleValue / p;
      proceeds += s.saleValue;
    }
  }
  const last = closes[closes.length - 1][1];
  return { invested, yours: value + proceeds, index: units * last + proceeds };
}
