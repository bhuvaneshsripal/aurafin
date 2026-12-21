import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, RefreshCw, TrendingDown, TrendingUp, CalendarDays } from 'lucide-react';
import { Card, PageHeader } from '../components/ui';
import CompanyLogo from '../components/CompanyLogo';
import HeaderPills from '../components/HeaderPills';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { useUiStore } from '../store/uiStore';
import { computePortfolioPnl, type HoldingPnl } from '../utils/investmentPnl';
import { resolveAssetValues } from '../utils/assetValues';
import { freezePastDays } from '../utils/weeklyFreeze';
import { loadStartPrices, symbolInfo, weekDailySeries } from '../utils/periodPnl';
import { formatPreciseCurrency, formatPercentMagnitude } from '../utils/privateFormat';

/* ---------- helpers ---------- */
const money = (n: number) => formatPreciseCurrency(Math.abs(n));
const sgn = (n: number) => (n > 0.004 ? '+' : n < -0.004 ? '−' : '');
const txt = (n: number) => (n > 0.004 ? 'text-emerald-600 dark:text-emerald-400' : n < -0.004 ? 'text-red-600 dark:text-red-400' : 'text-muted');
const wd = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' });
const dm = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

interface StockWeek {
  key: string;
  name: string;
  symbol?: string;
  market?: 'IN' | 'US';
  isin?: string;
  qty: number;
  startPrice: number;
  price: number;
  base: number;
  perDay: Record<string, number>;
  total: number;
}

/**
 * Profit or loss of ONE holding for each trading day of the past week.
 *   day P&L = shares held at yesterday's close × today's price move
 *           + shares bought today × (today's price − what you paid)
 *           + shares sold today × (sale price − yesterday's close)
 * so buying never looks like profit and selling never like loss, and the days add up to the week.
 */
function dailyForHolding(h: HoldingPnl, livePrice: number): { perDay: Record<string, number>; base: number; startPrice: number } | null {
  const series = weekDailySeries(h);
  if (series.length < 2) return null;
  // The newest point is priced at the live price so "today" matches the rest of the app.
  const pts = series.map((p, i) => (i === series.length - 1 ? { ...p, close: livePrice } : p));
  const buys = h.buyLots;
  const sells = h.sales;
  const qtyEnd = (iso: string) =>
    buys.filter((l) => !l.date || l.date <= iso).reduce((n, l) => n + l.qty, 0) -
    sells.filter((x) => !!x.date && x.date <= iso).reduce((n, x) => n + x.quantity, 0);
  const perDay: Record<string, number> = {};
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const held = Math.max(0, qtyEnd(prev.iso));
    let v = held * (cur.close - prev.close);
    for (const l of buys) if (l.date && l.date > prev.iso && l.date <= cur.iso) v += l.qty * (cur.close - l.price);
    for (const x of sells) if (x.date && x.date > prev.iso && x.date <= cur.iso && x.quantity > 0) v += x.quantity * (x.saleValue / x.quantity - prev.close);
    perDay[cur.iso] = v;
  }
  const boughtAmt = buys.filter((l) => l.date && l.date > pts[0].iso).reduce((n, l) => n + l.amount, 0);
  const base = Math.max(0, qtyEnd(pts[0].iso)) * pts[0].close + boughtAmt;
  return { perDay, base, startPrice: pts[0].close };
}

/**
 * "Weekly AVG" tab: profit / loss for each day of the past week as a bar chart, the average per day,
 * and the same breakdown for every stock you hold (the same stock in several profiles is one row).
 */
export default function WeeklyAvg({ tabNav }: { tabNav: ReactNode }) {
  const allAssets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const gold = useLivePricesStore((s) => s.goldPricePerGram);
  const privacyMode = useUiStore((s) => s.privacyMode);

  const profileAssets = useMemo(
    () => (activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets),
    [allAssets, activeProfileId]
  );
  const holdings = useMemo(
    () =>
      computePortfolioPnl(profileAssets, 'INR', livePrices, sipValues, gold).active.filter(
        (h) => h.kind === 'lot' && h.remainingQty > 0 && !!h.asset.symbol
      ),
    [profileAssets, livePrices, sipValues, gold]
  );

  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const holdingsKey = holdings.map((h) => `${h.asset.id}:${h.remainingQty}:${h.sales.length}`).join('|');
  useEffect(() => {
    let alive = true;
    let retry: number | undefined;
    setLoading(true);
    const run = (attempt: number) => {
      void loadStartPrices(holdings).then((failed) => {
        if (!alive) return;
        setTick((n) => n + 1);
        setLoading(false);
        if (failed > 0 && attempt < 3) retry = window.setTimeout(() => run(attempt + 1), 8000 * (attempt + 1));
      });
    };
    run(0);
    return () => { alive = false; if (retry !== undefined) window.clearTimeout(retry); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdingsKey]);

  const { stocks, days, dayTotals } = useMemo(() => {
    const merged = new Map<string, StockWeek>();
    let miss = 0;
    for (const h of holdings) {
      const price = resolveAssetValues(h.asset, livePrices, sipValues, gold).currentPrice;
      const d = price === undefined ? null : dailyForHolding(h, price);
      const info = symbolInfo(h);
      if (!d || !info || price === undefined) { miss++; continue; }
      const key = `${info.market}|${info.symbol}`;
      const cur = merged.get(key);
      const total = Object.values(d.perDay).reduce((s, v) => s + v, 0);
      if (!cur) {
        merged.set(key, {
          key, name: h.asset.name, symbol: h.asset.symbol, market: h.asset.market ?? 'IN', isin: h.asset.isin,
          qty: h.remainingQty, startPrice: d.startPrice, price, base: d.base, perDay: { ...d.perDay }, total,
        });
      } else {
        cur.qty += h.remainingQty;
        cur.base += d.base;
        cur.total += total;
        for (const [iso, v] of Object.entries(d.perDay)) cur.perDay[iso] = (cur.perDay[iso] ?? 0) + v;
      }
    }
    // Days that already ended keep the value they had when first calculated; only today stays live.
    // Nothing is saved while prices are still loading, so a half-loaded day is never locked in.
    const frozen = freezePastDays(
      activeProfileId ?? 'all',
      Object.fromEntries([...merged.values()].map((x) => [x.key, x.perDay])),
      !loading,
    );
    for (const x of merged.values()) {
      x.perDay = frozen[x.key] ?? x.perDay;
      x.total = Object.values(x.perDay).reduce((sum, v) => sum + v, 0);
    }
    const list = [...merged.values()].sort((a, b) => b.total - a.total);
    const totals: Record<string, number> = {};
    for (const s of list) for (const [iso, v] of Object.entries(s.perDay)) totals[iso] = (totals[iso] ?? 0) + v;
    const isoDays = Object.keys(totals).sort();
    return { stocks: list, days: isoDays, dayTotals: totals, missing: miss };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings, livePrices, sipValues, gold, tick, loading, activeProfileId]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setMounted(true)); return () => cancelAnimationFrame(r); }, []);
  const [open, setOpen] = useState<string | null>(null);

  const values = days.map((d) => dayTotals[d]);
  const total = values.reduce((s, v) => s + v, 0);
  const avg = values.length ? total / values.length : 0;
  const best = values.length ? Math.max(...values) : 0;
  const worst = values.length ? Math.min(...values) : 0;
  const bestIso = days[values.indexOf(best)];
  const worstIso = days[values.indexOf(worst)];
  const greenDays = values.filter((v) => v > 0.004).length;
  const redDays = values.filter((v) => v < -0.004).length;
  const base = stocks.reduce((s, x) => s + x.base, 0);
  const totalPct = base > 0 ? (total / base) * 100 : 0;
  const maxAbs = Math.max(1, ...values.map((v) => Math.abs(v)), Math.abs(avg));
  const show = (n: number) => (privacyMode ? '••••' : `${sgn(n)}${money(n)}`);
  const isUp = total >= 0;

  const header = (
    <PageHeader
      title="Weekly AVG"
      description={
        stocks.length > 0 ? (
          <HeaderPills
            singleLine
            pills={[
              { value: stocks.length, label: stocks.length === 1 ? 'stock' : 'stocks' },
              { value: greenDays, label: 'green days', tone: 'neutral' },
              { value: redDays, label: 'red days', tone: 'amber' },
            ]}
          />
        ) : undefined
      }
    />
  );

  if (days.length === 0) {
    return (
      <div className="space-y-4">
        {header}
        {tabNav}
        <Card padding="none">
          <p className="px-5 py-10 text-sm text-muted text-center flex items-center justify-center gap-2">
            {loading ? (<><RefreshCw size={14} className="animate-spin" /> Loading last week's prices…</>) : 'No stocks with price history to show yet. Add stocks or ETFs with a ticker to see their weekly average.'}
          </p>
        </Card>
      </div>
    );
  }

  /* chart geometry: a zero line in the middle, wins grow up, losses grow down */
  const HALF = 96; // px per side
  const avgY = HALF - (avg / maxAbs) * HALF; // from top of chart

  return (
    <div className="space-y-4">
      {header}
      {tabNav}

      {/* ---------- hero ---------- */}
      <div
        className={`relative overflow-hidden rounded-3xl border p-5 sm:p-6 ${
          isUp
            ? 'border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/40 dark:from-emerald-950/40 dark:via-transparent dark:to-transparent'
            : 'border-red-200/70 dark:border-red-900/50 bg-gradient-to-br from-red-50 via-white to-red-50/40 dark:from-red-950/40 dark:via-transparent dark:to-transparent'
        }`}
      >
        <div className={`pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full blur-3xl opacity-40 ${isUp ? 'bg-emerald-300' : 'bg-red-300'}`} />
        <div className="relative flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <CalendarDays size={13} /> {dm(days[0])} – {dm(days[days.length - 1])} · {days.length} trading days
            </p>
            <p className={`mt-1 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums ${txt(total)}`}>{show(total)}</p>
            <p className={`mt-0.5 flex items-center gap-1 text-sm font-semibold tabular-nums ${txt(total)}`}>
              {isUp ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
              {sgn(total)}{formatPercentMagnitude(Math.abs(totalPct))} this week
            </p>
          </div>
          <div className="rounded-2xl bg-white/70 dark:bg-white/5 backdrop-blur px-4 py-3 ring-1 ring-black/5 dark:ring-white/10">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Average per day</p>
            <p className={`text-2xl font-bold tabular-nums ${txt(avg)}`}>{show(avg)}</p>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { l: 'Best day', v: show(best), s: bestIso ? `${wd(bestIso)}, ${dm(bestIso)}` : '', n: best },
            { l: 'Worst day', v: show(worst), s: worstIso ? `${wd(worstIso)}, ${dm(worstIso)}` : '', n: worst },
            { l: 'Green days', v: `${greenDays} of ${days.length}`, s: 'closed in profit', n: greenDays ? 1 : 0 },
            { l: 'Red days', v: `${redDays} of ${days.length}`, s: 'closed in loss', n: redDays ? -1 : 0 },
          ].map((c) => (
            <div key={c.l} className="rounded-2xl bg-white/70 dark:bg-white/5 px-3.5 py-2.5 ring-1 ring-black/5 dark:ring-white/10">
              <p className="text-[11px] font-medium text-muted">{c.l}</p>
              <p className={`text-sm font-bold tabular-nums ${txt(c.n)}`}>{c.v}</p>
              <p className="text-[11px] text-muted">{c.s}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ---------- day-by-day chart ---------- */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-ink">Day by day</h3>
          <span className="flex items-center gap-3 text-[11px] text-muted">
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-emerald-500" /> Profit</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-red-500" /> Loss</span>
            <span className="flex items-center gap-1"><i className="h-0 w-4 border-t-2 border-dashed border-amber-500" /> Average</span>
          </span>
        </div>

        <div className="relative" style={{ height: HALF * 2 }}>
          {/* zero line */}
          <div className="absolute left-0 right-0 border-t border-line" style={{ top: HALF }} />
          {/* average line */}
          <div className="absolute left-0 right-0 z-10 border-t-2 border-dashed border-amber-500/80" style={{ top: avgY }}>
            <span className="absolute right-0 -top-5 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm tabular-nums">
              Avg {show(avg)}
            </span>
          </div>

          <div className="absolute inset-0 flex items-stretch justify-around gap-2 sm:gap-4 px-1">
            {days.map((iso) => {
              const v = dayTotals[iso];
              const h = Math.max(3, (Math.abs(v) / maxAbs) * (HALF - 18));
              const up = v >= 0;
              return (
                <div key={iso} className="relative flex-1 max-w-[84px] group">
                  <div
                    className={`absolute left-1/2 -translate-x-1/2 w-full max-w-[44px] rounded-md transition-[height] duration-700 ease-out ${
                      up
                        ? 'bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-[0_4px_14px_-4px_rgba(16,185,129,.6)]'
                        : 'bg-gradient-to-b from-red-600 to-red-400 shadow-[0_4px_14px_-4px_rgba(239,68,68,.6)]'
                    } group-hover:brightness-110`}
                    style={up ? { bottom: HALF, height: mounted ? h : 0 } : { top: HALF, height: mounted ? h : 0 }}
                  />
                  <span
                    className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-bold tabular-nums ${txt(v)}`}
                    style={up ? { bottom: HALF + h + 3 } : { top: HALF + h + 3 }}
                  >
                    {show(v)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-2 flex justify-around gap-2 sm:gap-4 px-1">
          {days.map((iso) => (
            <div key={iso} className="flex-1 max-w-[84px] text-center">
              <p className="text-xs font-semibold text-ink">{wd(iso)}</p>
              <p className="text-[10px] text-muted">{dm(iso)}</p>
            </div>
          ))}
        </div>

        {/* summary line: total / days = average */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl bg-surface-hover/60 px-4 py-2.5 text-sm">
          <span className="text-muted">Week total</span>
          <b className={`tabular-nums ${txt(total)}`}>{show(total)}</b>
          <span className="text-muted">÷ {days.length} days =</span>
          <b className={`rounded-full px-2.5 py-0.5 tabular-nums ring-1 ${avg >= 0 ? 'bg-emerald-50 ring-emerald-200 dark:bg-emerald-900/20 dark:ring-emerald-800' : 'bg-red-50 ring-red-200 dark:bg-red-900/20 dark:ring-red-800'} ${txt(avg)}`}>
            {show(avg)} / day
          </b>
        </div>
      </Card>

      {/* ---------- per stock ---------- */}
      <div>
        <h3 className="text-sm font-semibold text-ink mb-2 px-1">Each stock</h3>
        <div className="space-y-2.5">
          {stocks.map((s) => {
            const sd = days.map((d) => s.perDay[d] ?? 0);
            const sAvg = sd.length ? s.total / sd.length : 0;
            const pct = s.base > 0 ? (s.total / s.base) * 100 : 0;
            const sMax = Math.max(1, ...sd.map((v) => Math.abs(v)));
            const isOpen = open === s.key;
            return (
              <div
                key={s.key}
                className="rounded-2xl border border-line bg-surface overflow-hidden transition-shadow hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : s.key)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left"
                >
                  <span className="relative shrink-0">
                    <CompanyLogo symbol={s.symbol} name={s.name} market={s.market ?? 'IN'} isin={s.isin} size={38} />
                    <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white dark:ring-slate-900 ${s.total >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink truncate">{s.name}</p>
                    <p className="text-xs text-muted mt-0.5 truncate">
                      {privacyMode ? 'Hidden' : `${s.qty} qty · ${formatPreciseCurrency(s.startPrice)} → ${formatPreciseCurrency(s.price)}`}
                    </p>
                  </div>

                  {/* tiny bars: one per day */}
                  <div className="hidden sm:flex items-center gap-[3px] h-9 w-24 shrink-0">
                    {sd.map((v, i) => (
                      <div key={i} className="relative flex-1 h-full">
                        <div className="absolute inset-x-0 top-1/2 border-t border-line" />
                        <div
                          className={`absolute inset-x-0 rounded-sm ${v >= 0 ? 'bg-emerald-500 bottom-1/2' : 'bg-red-500 top-1/2'}`}
                          style={{ height: `${Math.max(6, (Math.abs(v) / sMax) * 50)}%` }}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="text-right shrink-0 min-w-[96px]">
                    <p className={`text-sm font-bold tabular-nums ${txt(s.total)}`}>{show(s.total)}</p>
                    <p className={`text-xs tabular-nums ${txt(s.total)}`}>{sgn(s.total)}{formatPercentMagnitude(Math.abs(pct))}</p>
                    <p className="text-[11px] text-muted tabular-nums">Avg/day <span className={txt(sAvg)}>{show(sAvg)}</span></p>
                  </div>
                  <ChevronDown size={16} className={`shrink-0 text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                <div className={`grid transition-all duration-300 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                  <div className="overflow-hidden">
                    <div className="px-4 pb-4 pt-1">
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {days.map((d) => {
                          const v = s.perDay[d] ?? 0;
                          return (
                            <div
                              key={d}
                              className={`rounded-xl px-2.5 py-2 text-center ring-1 ${
                                v >= 0
                                  ? 'bg-emerald-50 ring-emerald-200/70 dark:bg-emerald-900/15 dark:ring-emerald-900/50'
                                  : 'bg-red-50 ring-red-200/70 dark:bg-red-900/15 dark:ring-red-900/50'
                              }`}
                            >
                              <p className="text-[11px] font-semibold text-ink-2">{wd(d)} <span className="font-normal text-muted">{dm(d)}</span></p>
                              <p className={`text-xs font-bold tabular-nums mt-0.5 ${txt(v)}`}>{show(v)}</p>
                            </div>
                          );
                        })}
                        <div className="rounded-xl px-2.5 py-2 text-center ring-1 ring-amber-300/70 bg-amber-50 dark:bg-amber-900/15 dark:ring-amber-800/60">
                          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Average</p>
                          <p className={`text-xs font-bold tabular-nums mt-0.5 ${txt(sAvg)}`}>{show(sAvg)}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
