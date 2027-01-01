import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, RefreshCw, TrendingDown, TrendingUp, CalendarDays } from 'lucide-react';
import { Card, PageHeader } from '../components/ui';
import CompanyLogo from '../components/CompanyLogo';
import HeaderPills from '../components/HeaderPills';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { useUiStore } from '../store/uiStore';
import { computePortfolioPnl } from '../utils/investmentPnl';
import { resolveAssetValues } from '../utils/assetValues';
import { computeBookDayChange } from '../utils/dayChange';
import { resolvePreviousClose } from '../store/livePricesStore';
import { dailyCloses, loadStartPrices, symbolInfo } from '../utils/periodPnl';
import { holdingRows, lockPatch, mergeLedger, mergeRow, rowKey, viewDay, type DayView, type Ledger } from '../utils/dailyLedger';
import { useDailyLedger } from '../hooks/useDailyLedger';
import DailyHistory from '../components/DailyHistory';
import { toIsoDate } from '../utils/date';
import { formatPreciseCurrency, formatPercentMagnitude } from '../utils/privateFormat';
import StockNameLink from '../components/StockNameLink';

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

/** NSE has opened today (weekday, 09:15 or later on this device's clock). */
function marketOpened(now = new Date()) {
  const day = now.getDay();
  return day !== 0 && day !== 6 && now.getHours() * 60 + now.getMinutes() >= 9 * 60 + 15;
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
  const previousCloses = useLivePricesStore((s) => s.previousCloses);

  // Every profile is calculated and saved; the chosen profile only filters what is shown.
  // Fully sold stocks stay in, so selling never changes an earlier day.
  const holdings = useMemo(() => {
    const p = computePortfolioPnl(allAssets, 'INR', livePrices, sipValues, gold);
    return [...p.active, ...p.sold].filter((h) => h.kind === 'lot' && !!h.asset.symbol);
  }, [allAssets, livePrices, sipValues, gold]);

  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const todayIso = toIsoDate(new Date());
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
  }, [holdingsKey, todayIso]);

  const { computed, lockBefore, complete, historyFrom } = useMemo(() => {
    const items = holdings.map((h) => ({
      h,
      info: symbolInfo(h),
      history: dailyCloses(h),
      live: h.remainingQty > 0 ? resolveAssetValues(h.asset, livePrices, sipValues, gold) : undefined,
    }));
    // Today is added before the history has it only when something really traded or moved (not on holidays).
    const tradingToday =
      marketOpened() &&
      items.some(({ h, history, live }) => {
        const last = history?.closes[history.closes.length - 1];
        const moved = !!live?.isLive && !!last && live.currentPrice !== undefined && Math.abs(live.currentPrice - last.close) > 0.001;
        return moved || h.sales.some((x) => x.date === todayIso) || h.buyLots.some((l) => l.date === todayIso);
      });
    const computed: Ledger = {};
    let lockBefore = todayIso;
    let complete = true;
    let historyFrom = '';
    for (const { h, info, history, live } of items) {
      if (!info || !history || history.closes.length < 2) { complete = false; continue; }
      const closes = history.closes.map((c) => ({ ...c }));
      const last = closes[closes.length - 1];
      const price = live?.isLive ? live.currentPrice : undefined;
      if (last.iso === todayIso) last.close = price ?? last.close;
      else if (tradingToday) closes.push({ iso: todayIso, close: price ?? last.close });
      // A day is only saved from prices fetched after it ended.
      const fetchedDay = toIsoDate(new Date(history.fetchedAt));
      if (fetchedDay < lockBefore) lockBefore = fetchedDay;
      // Oldest day any stock can still be calculated for.
      if (!historyFrom || closes[1].iso < historyFrom) historyFrom = closes[1].iso;
      const profileId = h.asset.profileId ?? '';
      const rows = holdingRows(h, closes, {
        name: h.asset.name, symbol: h.asset.symbol!, market: h.asset.market ?? 'IN', profileId, isin: h.asset.isin,
      });
      const key = rowKey(profileId, info.market, info.symbol);
      for (const [iso, row] of Object.entries(rows)) {
        const day = (computed[iso] ??= { rows: {} });
        day.rows![key] = mergeRow(day.rows![key], row);
      }
    }
    // Today uses exactly the same sum as the Assets tab's "1D returns" (same holdings, live price and
    // official previous close), so the two screens agree. Ended days are still worked out from daily closes.
    if (tradingToday) {
      const rows: NonNullable<Ledger[string]['rows']> = {};
      for (const a of allAssets) {
        const day = computeBookDayChange([a], livePrices, sipValues, gold, previousCloses, false);
        if (!day) continue;
        const prev = resolvePreviousClose(a.symbol, previousCloses)!;
        const close = resolveAssetValues(a, livePrices, sipValues, gold).currentPrice!;
        const q = a.quantity ?? 0;
        const symbol = a.symbol!.replace(/\.(NS|BO)$/i, '');
        const market = a.market ?? 'IN';
        const profileId = a.profileId ?? '';
        const key = rowKey(profileId, market, symbol);
        rows[key] = mergeRow(rows[key], {
          v: day.amount, b: prev * q, a: 0, prev, close, q, name: a.name, symbol, market, profileId, ...(a.isin ? { isin: a.isin } : {}),
        });
      }
      if (Object.keys(rows).length > 0) computed[todayIso] = { rows };
    }
    return { computed, lockBefore, complete: complete && items.length > 0, historyFrom };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings, allAssets, livePrices, previousCloses, sipValues, gold, tick, todayIso]);

  const { saved, ready, save, setOverride, reset } = useDailyLedger();
  // Save ended days. Nothing is saved while prices are loading.
  useEffect(() => {
    if (ready && !loading) save(lockPatch(saved, computed, lockBefore, complete));
  }, [ready, loading, saved, computed, lockBefore, complete, save]);

  const ledger = useMemo(() => mergeLedger(saved, computed), [saved, computed]);
  const history = useMemo(
    () => Object.keys(ledger).sort().map((iso) => viewDay(ledger, iso, activeProfileId)).filter((d): d is DayView => d !== null),
    [ledger, activeProfileId]
  );

  const { stocks, days, dayTotals, base } = useMemo(() => {
    const from = new Date();
    from.setDate(from.getDate() - 7);
    const week = history.filter((d) => d.iso > toIsoDate(from));
    const merged = new Map<string, StockWeek>();
    let base = 0;
    week.forEach((d, i) => {
      for (const r of d.rows) {
        base += i === 0 ? r.b : r.a;
        const key = `${r.market}|${r.symbol.toUpperCase()}`;
        let x = merged.get(key);
        if (!x) {
          x = { key, name: r.name, symbol: r.symbol, market: r.market, isin: r.isin, qty: 0, startPrice: r.prev, price: r.close, base: 0, perDay: {}, total: 0 };
          merged.set(key, x);
        }
        x.perDay[d.iso] = (x.perDay[d.iso] ?? 0) + r.v;
        x.total += r.v;
        x.base += x.base === 0 ? r.b : r.a;
        x.price = r.close;
      }
    });
    // Quantity as of each stock's latest day (summed over profiles).
    for (const x of merged.values()) {
      const lastDay = [...week].reverse().find((d) => x.perDay[d.iso] !== undefined);
      x.qty = (lastDay?.rows ?? []).filter((r) => `${r.market}|${r.symbol.toUpperCase()}` === x.key).reduce((n, r) => n + r.q, 0);
    }
    return {
      stocks: [...merged.values()].sort((a, b) => b.total - a.total),
      days: week.map((d) => d.iso),
      dayTotals: Object.fromEntries(week.map((d) => [d.iso, d.total])) as Record<string, number>,
      base,
    };
  }, [history]);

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
  const totalPct = base > 0 ? (total / base) * 100 : 0;
  const maxAbs = Math.max(1, ...values.map((v) => Math.abs(v)), Math.abs(avg));
  const show = (n: number) => (privacyMode ? '••••' : `${sgn(n)}${money(n)}`);
  const isUp = total >= 0;

  const header = (
    <PageHeader
      title="Weekly AVG"
      description={
        <HeaderPills
            singleLine
            pills={[
              { value: stocks.length, label: stocks.length === 1 ? 'stock' : 'stocks' },
              { value: greenDays, label: 'green days', tone: 'neutral' },
              { value: redDays, label: 'red days', tone: 'amber' },
            ]}
          />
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
      <div className="relative overflow-hidden rounded-[20px] border border-line bg-surface p-5 sm:p-6">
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
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-4">
          <h3 className="text-sm font-semibold text-ink">Day by day</h3>
          <span className="flex items-center gap-3 text-[11px] text-muted">
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-emerald-500" /> Profit</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-red-500" /> Loss</span>
            <span className="flex items-center gap-1"><i className="h-0 w-4 border-t-2 border-dashed border-amber-500" /> Avg <b className="font-semibold tabular-nums text-amber-600">{show(avg)}</b></span>
          </span>
        </div>

        <div className="relative" style={{ height: HALF * 2 }}>
          {/* zero line */}
          <div className="absolute left-0 right-0 border-t border-line" style={{ top: HALF }} />
          {/* average line */}
          <div className="absolute left-0 right-0 z-10 border-t-2 border-dashed border-amber-500/80" style={{ top: avgY }} />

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
                    className={`absolute left-1/2 -translate-x-1/2 z-20 rounded bg-surface px-1 whitespace-nowrap text-[11px] font-bold tabular-nums ${txt(v)}`}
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

      {/* ---------- every saved day ---------- */}
      <DailyHistory
        days={history}
        privacyMode={privacyMode}
        canRecalculate={(iso) => !!historyFrom && iso >= historyFrom}
        onOverride={(iso, v) => setOverride(iso, activeProfileId ?? 'all', v)}
        onRecalculate={reset}
      />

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
                    <p className="text-sm font-semibold text-ink truncate"><StockNameLink symbol={s.symbol} market={s.market} name={s.name} /></p>
                    <p className="text-xs text-muted mt-0.5 truncate">
                      {privacyMode ? 'Hidden' : `${s.qty > 0 ? `${s.qty} qty` : 'Sold'} · ${formatPreciseCurrency(s.startPrice)} → ${formatPreciseCurrency(s.price)}`}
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
