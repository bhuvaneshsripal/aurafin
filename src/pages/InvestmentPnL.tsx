import { toast } from '../store/toastStore';
import { useEffect, useMemo, useRef, useState } from 'react';
import SharedInfoTip from '../components/ui/InfoTip';
import CompanyLogo from '../components/CompanyLogo';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  PiggyBank,
  BarChart3,
  Search,
  Download,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  Trophy,
  ThumbsDown,
  FileText,
  Table as TableIcon,
  Loader,
  Sparkles,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip as RTooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { chart as chartTheme } from '../components/ui/chartTheme';
import { ChartTooltipCard, DAY_MS, isoToMs, liveEndDot, makeTickFormatter, niceTimeTicks, paddedDomain } from '../components/ui/chartKit';
import { useAssetsStore } from '../store/assetsStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useUiStore } from '../store/uiStore';
import { useAuthStore } from '../store/authStore';
import { upsertDoc } from '../hooks/useFirestoreSync';
import {
  computePortfolioPnl,
  computeHoldingPnl,
  buildActivityFeed,
  isInvestable,
  type HoldingPnl,
  type ActivityEntry,
  type PortfolioPnl,
  type RealizedSaleDetail,
} from '../utils/investmentPnl';
import { resolveAssetValues } from '../utils/assetValues';
import { ASSET_CLASS_LABELS, ASSET_CLASS_COLORS, MARKET_SELECTABLE_CLASSES } from '../utils/taxonomy';
import { maskAmount, maskPreciseAmount, CURRENCY_SYMBOLS, PRIVACY_DOTS } from '../utils/currency';
import { formatCurrency, formatAxisAmount, hideNumber } from '../utils/privateFormat';
import { exportToCsv } from '../utils/exportCsv';
import { exportDomToPdf } from '../utils/exportPdf';
import { formatDate, toIsoDate } from '../utils/date';
import Modal from '../components/Modal';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import type { Asset } from '../types';
import { Button, Input, PageHeader, SegmentedControl } from '../components/ui';

// ---------------------------------------------------------------------------
// Small local helpers
// ---------------------------------------------------------------------------

function fmt(value: number, currency: string, privacy: boolean, precise = false) {
  return precise ? maskPreciseAmount(value, currency, privacy) : maskAmount(value, currency, privacy);
}

function pctLabel(v: number | undefined) {
  if (v === undefined || Number.isNaN(v)) return '—';
  const sign = v > 0 ? '+' : '';
  return hideNumber(`${sign}${v.toFixed(2)}%`) as string;
}

function signClass(v: number | undefined) {
  if (v === undefined || Math.abs(v) < 0.005) return 'text-muted';
  return v > 0 ? 'text-positive' : 'text-negative';
}

function moneyLabel(v: number | undefined, currency: string, privacy: boolean) {
  if (v === undefined) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${sign}${fmt(Math.abs(v), currency, privacy)}`;
}

function formatShortDate(iso: string | undefined) {
  if (!iso || iso.startsWith('0000') || iso.startsWith('9999')) return '—';
  return formatDate(iso) || '—';
}

/** Initials badge shown in place of a company/fund logo — deterministically
 *  colored per asset class, since there's no logo service wired up. */
function AssetBadge({ asset, size = 36 }: { asset: Asset; size?: number }) {
  // Listed stocks/ETFs get their real company logo (or the branded monogram
  // CompanyLogo falls back to), same as the Wealth list.
  if ((asset.symbol || asset.assetClass === 'etf') && MARKET_SELECTABLE_CLASSES.has(asset.assetClass)) {
    return <CompanyLogo symbol={asset.symbol} name={asset.name} market={asset.market ?? 'IN'} isin={asset.isin} size={size} />;
  }
  const color = ASSET_CLASS_COLORS[asset.assetClass] ?? '#64748b';
  const label = (asset.symbol || asset.name || '?').trim().slice(0, 2).toUpperCase();
  return (
    <span
      className="shrink-0 flex items-center justify-center rounded-full font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.36, backgroundColor: color }}
    >
      {label}
    </span>
  );
}

/** Click/tap/hover "i" with a readable popover (the old native title tooltip never showed on touch). */
function InfoTip({ text }: { text: string }) {
  return <SharedInfoTip className="ml-1.5" size={13}>{text}</SharedInfoTip>;
}

const TYPE_FILTERS: { key: string; label: string; classes: string[] }[] = [
  { key: 'all', label: 'All' },
  { key: 'stock', label: 'Stocks', classes: ['stock', 'international_equity'] },
  { key: 'etf', label: 'ETFs', classes: ['etf'] },
  { key: 'mf', label: 'Mutual Funds', classes: ['equity_mutual_fund', 'index_fund', 'hybrid_mutual_fund', 'debt_mutual_fund'] },
  { key: 'gold', label: 'Gold', classes: ['gold', 'silver', 'platinum'] },
  { key: 'crypto', label: 'Crypto', classes: ['crypto_coin'] },
  { key: 'deposits', label: 'FDs & Bonds', classes: ['fixed_deposit', 'recurring_deposit', 'ppf', 'epf', 'vpf', 'nps', 'government_bond', 'corporate_bond', 'sovereign_gold_bond', 'treasury_bill', 'nsc', 'kvp', 'scss', 'sukanya_samriddhi', 'post_office_td', 'debenture'] },
  { key: 'other', label: 'Other' },
].map((f) => ({ ...f, classes: f.classes ?? [] })) as { key: string; label: string; classes: string[] }[];
const TYPE_FILTER_COVERED_CLASSES = new Set(TYPE_FILTERS.flatMap((f) => f.classes));

const POSITION_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'partial', label: 'Partially Sold' },
  { key: 'sold', label: 'Sold' },
] as const;

const PERFORMANCE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'profit', label: 'Profitable' },
  { key: 'loss', label: 'Loss-making' },
] as const;

const DATE_FILTERS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'year', label: 'This Year' },
  { key: 'all', label: 'All Time' },
] as const;

const CHART_PERIODS = [
  { key: '1m', label: '1M', days: 30 },
  { key: '3m', label: '3M', days: 90 },
  { key: '6m', label: '6M', days: 182 },
  { key: '1y', label: '1Y', days: 365 },
  { key: '3y', label: '3Y', days: 365 * 3 },
  { key: 'all', label: 'ALL', days: null },
] as const;

function activityRangeStart(key: (typeof DATE_FILTERS)[number]['key']): number | null {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  switch (key) {
    case 'today':
      return startOfToday;
    case 'week':
      return startOfToday - 6 * 86400000;
    case 'month':
      return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    case 'year':
      return new Date(now.getFullYear(), 0, 1).getTime();
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Summary card
// ---------------------------------------------------------------------------

function SummaryCard({
  label,
  value,
  sublabel,
  tone,
  percent,
  tooltip,
  icon,
}: {
  label: string;
  value: string;
  sublabel: string;
  tone: 'neutral' | 'positive' | 'negative';
  percent?: string;
  tooltip?: string;
  icon: React.ReactNode;
}) {
  const toneClass = tone === 'positive' ? 'text-positive' : tone === 'negative' ? 'text-negative' : 'text-ink';
  return (
    <div className="bg-surface rounded-2xl border border-line p-4 sm:p-5 shadow-xs flex flex-col gap-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted flex items-center">
          {label}
          <InfoTip text={tooltip ?? sublabel} />
        </span>
        <span className="text-faint shrink-0">{icon}</span>
      </div>
      {/* Never truncated: long ₹ figures wrap instead of being cut to "₹21,75,…". */}
      <div className={`font-numeric text-xl sm:text-[22px] leading-7 font-semibold break-words ${toneClass}`}>{value}</div>
      {percent && <div className="flex items-center gap-2 text-xs">
        {percent && (
          <span className={`font-medium flex items-center gap-0.5 ${toneClass}`}>
            {tone === 'positive' ? <ArrowUpRight size={13} /> : tone === 'negative' ? <ArrowDownRight size={13} /> : null}
            {percent}
          </span>
        )}
      </div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Performance chart — built from real buy/sell transaction dates (there's
// no historical daily market-price feed for arbitrary holdings, so rather
// than fabricate a smooth "value over time" line this plots what's
// actually knowable from the transaction log: cumulative capital deployed,
// and cumulative realized P&L, each step-changing exactly when a real buy
// or sell happened — ending with a live "Today" point that folds in the
// current mark-to-market value / unrealized P&L.
// ---------------------------------------------------------------------------

function PortfolioPerformanceChart({
  holdings,
  currency,
  privacy,
  currentValue,
  currentInvested,
}: {
  holdings: HoldingPnl[];
  currency: string;
  privacy: boolean;
  currentValue: number;
  currentInvested: number;
}) {
  const [period, setPeriod] = useState<(typeof CHART_PERIODS)[number]['key']>('all');
  const [mode, setMode] = useState<'value' | 'pnl'>('value');

  const { points, hasData } = useMemo(() => {
    type Ev = { date: string; investedDelta: number; realizedDelta: number };
    const events: Ev[] = [];
    for (const h of holdings) {
      for (const lot of h.buyLots) {
        if (!lot.date) continue;
        events.push({ date: lot.date, investedDelta: lot.qty * lot.price, realizedDelta: 0 });
      }
      for (const sale of h.sales) {
        if (!sale.date) continue;
        events.push({ date: sale.date, investedDelta: -sale.costOfSold, realizedDelta: sale.realizedPnl });
      }
      // Generic holdings (FDs, RDs, bonds, etc.) don't have buy/sell lots,
      // but most do carry a start/booking date — use that as a one-time
      // "invested" event so they show up in the timeline too instead of
      // only appearing as a jump at the final "Today" point.
      if (h.kind === 'generic' && h.asset.startDate && h.investedValue > 0) {
        events.push({ date: h.asset.startDate, investedDelta: h.investedValue, realizedDelta: 0 });
      }
    }
    events.sort((a, b) => a.date.localeCompare(b.date));

    const periodDef = CHART_PERIODS.find((p) => p.key === period)!;
    const cutoff = periodDef.days ? Date.now() - periodDef.days * DAY_MS : null;
    const todayMs = isoToMs(toIsoDate());
    // What the line shows at a point in time: capital deployed (Value) or cumulative REALIZED P&L (P&L).
    // (In P&L mode the history used to plot capital deployed and only the last point was P&L, so the
    // line jumped from a big "invested" number to a small P&L number at the end.)
    const valueOf = (inv: number, real: number) => (mode === 'value' ? Math.max(0, inv) : real);

    // State at the end of each calendar day that had a buy / sell.
    const days: { date: string; inv: number; real: number }[] = [];
    let invested = 0;
    let realized = 0;
    for (const ev of events) {
      invested += ev.investedDelta;
      realized += ev.realizedDelta;
      const last = days[days.length - 1];
      if (last && last.date === ev.date) {
        last.inv = invested;
        last.real = realized;
      } else days.push({ date: ev.date, inv: invested, real: realized });
    }

    // Plateau-then-move: before each change, hold the previous level until half a day earlier, so the
    // line moves on the day it happened instead of sloping gently across the empty days before it.
    type P = { t: number; total: number; live?: boolean };
    const all: P[] = [];
    for (const d of days) {
      const t = isoToMs(d.date);
      const prev = all[all.length - 1];
      if (prev && t - DAY_MS / 2 > prev.t) all.push({ t: t - DAY_MS / 2, total: prev.total });
      all.push({ t, total: valueOf(d.inv, d.real) });
    }

    let series: P[];
    let eventsInWindow: number;
    if (cutoff === null) {
      series = all;
      eventsInWindow = all.length;
    } else {
      const before = all.filter((p) => p.t < cutoff);
      const inside = all.filter((p) => p.t >= cutoff);
      eventsInWindow = inside.length;
      // Start the window at the level it already had, so a 1M view doesn't begin mid-air.
      series = before.length && inside.length ? [{ t: cutoff, total: before[before.length - 1].total }, ...inside] : inside;
    }

    // Always end on a live "Today" point (market value now / realized + unrealized).
    const todayTotal = mode === 'value' ? currentValue : realized + (currentValue - currentInvested);
    const lastPt = series[series.length - 1];
    if (lastPt && lastPt.t === todayMs) series.pop();
    const prevPt = series[series.length - 1];
    if (prevPt && todayMs - DAY_MS / 2 > prevPt.t) series.push({ t: todayMs - DAY_MS / 2, total: prevPt.total });
    series.push({ t: todayMs, total: todayTotal, live: true });
    return { points: series, hasData: eventsInWindow > 0 };
  }, [holdings, period, mode, currentValue, currentInvested]);

  const xRange = useMemo(() => {
    const lo = points[0]?.t ?? 0;
    const hi = points[points.length - 1]?.t ?? 1;
    const min = lo === hi ? lo - DAY_MS : lo;
    const max = lo === hi ? hi + DAY_MS : hi;
    return { min, max, ticks: niceTimeTicks(min, max, 6) };
  }, [points]);
  const yDomain = useMemo(
    () => paddedDomain(mode === 'pnl' ? [...points.map((p) => p.total), 0] : points.map((p) => p.total)),
    [points, mode]
  );


  // Sign-aware colours (see the gradients below): where the zero line falls
  // inside the plotted range decides where green turns red.
  const tone = useMemo(() => {
    const GREEN = chartTheme.primary;
    const RED = chartTheme.negative;
    const vals = points.map((p) => p.total);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    const split = (hi: number, lo: number) => (hi === lo ? (hi >= 0 ? 1 : 0) : clamp(hi / (hi - lo)));
    if (mode === 'value') {
      return { strokeTop: GREEN, strokeBottom: GREEN, strokeSplit: 1, fillSplit: 1, fillTopOpacity: 0.34, fillBottomOpacity: 0.34, last: GREEN };
    }
    const last = vals.length ? vals[vals.length - 1] : 0;
    return {
      strokeTop: GREEN,
      strokeBottom: RED,
      strokeSplit: split(max, min),
      fillSplit: split(Math.max(max, 0), Math.min(min, 0)),
      fillTopOpacity: 0.34,
      fillBottomOpacity: 0.34,
      last: last < 0 ? RED : GREEN,
    };
  }, [points, mode]);

  return (
    <div className="bg-surface rounded-2xl border border-line p-5 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-ink flex items-center gap-1.5">
            Portfolio Performance
            <SharedInfoTip size={14}>
              {mode === 'value' ? 'Capital deployed over time, from your actual buys & sells' : 'Realized + unrealized P&L over time'}
            </SharedInfoTip>
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-line p-0.5 bg-slate-50 dark:bg-slate-800">
            {(['value', 'pnl'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-2.5 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                  mode === m ? 'bg-surface text-brand-700 dark:text-brand-300 shadow-sm' : 'text-muted'
                }`}
              >
                {m === 'value' ? 'Value' : 'P&L'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4">
        {CHART_PERIODS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            className={`px-2.5 py-1 rounded-full text-[12px] font-semibold border transition-colors ${
              period === p.key
                ? 'bg-brand-600 border-brand-600 text-white'
                : 'border-line text-slate-600 dark:text-slate-300 hover:bg-surface-hover'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {!hasData ? (
        <div className="h-52 flex items-center justify-center text-[13px] text-slate-400">No transactions in this period yet.</div>
      ) : (
        <div className="h-56 -ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 12, right: 14, left: 0, bottom: 0 }}>
              <defs>
                {/* Colour follows the sign: green where the line is above zero,
                    red where it is below, switching exactly at the zero line. */}
                <linearGradient id="pnlStroke" x1="0" y1="0" x2="0" y2="1">
                  <stop offset={0} stopColor={tone.strokeTop} />
                  <stop offset={tone.strokeSplit} stopColor={tone.strokeTop} />
                  <stop offset={tone.strokeSplit} stopColor={tone.strokeBottom} />
                  <stop offset={1} stopColor={tone.strokeBottom} />
                </linearGradient>
                <linearGradient id="pnlFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset={0} stopColor={tone.strokeTop} stopOpacity={tone.fillTopOpacity} />
                  <stop offset={tone.fillSplit} stopColor={tone.strokeTop} stopOpacity={0.02} />
                  <stop offset={tone.fillSplit} stopColor={tone.strokeBottom} stopOpacity={0.02} />
                  <stop offset={1} stopColor={tone.strokeBottom} stopOpacity={tone.fillBottomOpacity} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={chartTheme.grid} strokeDasharray="2 6" vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={[xRange.min, xRange.max]}
                ticks={xRange.ticks}
                tickFormatter={makeTickFormatter(xRange.min, xRange.max)}
                tick={chartTheme.tick}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                padding={{ left: 4, right: 12 }}
              />
              <YAxis
                tickFormatter={(v: number) => (privacy ? PRIVACY_DOTS : formatAxisAmount(v, currency))}
                tick={chartTheme.tick}
                axisLine={false}
                tickLine={false}
                width={58}
                domain={yDomain}
                tickCount={5}
              />
              {mode === 'pnl' && <ReferenceLine y={0} stroke="var(--color-faint)" strokeDasharray="4 4" strokeWidth={1} />}
              <RTooltip
                cursor={{ stroke: tone.last, strokeWidth: 1, strokeDasharray: '3 4', strokeOpacity: 0.6 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as { t: number; total: number; live?: boolean };
                  const v = pt.total;
                  const color = mode === 'pnl' ? (v < 0 ? chartTheme.negative : chartTheme.positive) : chartTheme.primary;
                  const first0 = points[0];
                  const d = v - first0.total;
                  const showDelta = mode === 'value' && pt.t !== first0.t;
                  const pct = first0.total > 0 ? (d / first0.total) * 100 : undefined;
                  return (
                    <ChartTooltipCard
                      dateMs={pt.t}
                      label={mode === 'pnl' ? (pt.live ? 'Total P&L (live)' : 'Realized P&L') : pt.live ? 'Current value (live)' : 'Capital invested'}
                      color={color}
                      value={privacy ? PRIVACY_DOTS : mode === 'pnl' && v > 0 ? `+${formatCurrency(v, currency)}` : formatCurrency(v, currency)}
                      delta={showDelta ? (privacy ? PRIVACY_DOTS : moneyLabel(d, currency, privacy)) : undefined}
                      deltaPct={showDelta && pct !== undefined && !privacy ? pctLabel(pct) : undefined}
                    />
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke="url(#pnlStroke)"
                strokeWidth={2.5}
                strokeLinecap="round"
                fill="url(#pnlFill)"
                baseValue={mode === 'pnl' ? 0 : yDomain[0]}
                dot={liveEndDot(tone.last, points.length - 1)}
                activeDot={{ r: 5.5, strokeWidth: 2.5, stroke: 'var(--color-surface)', fill: tone.last }}
                isAnimationActive
                animationDuration={600}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Holdings / Sold tables
// ---------------------------------------------------------------------------

/** Latest sale date (YYYY-MM-DD) of a holding, or '' when none is recorded. */
function latestSaleDate(h: HoldingPnl): string {
  let latest = '';
  for (const sale of h.sales) if (sale.date && sale.date > latest) latest = sale.date;
  return latest;
}

function SoldRow({
  h,
  currency,
  privacy,
  onOpen,
  onDelete,
}: {
  h: HoldingPnl;
  currency: string;
  privacy: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  return (
    <tr
      onClick={onOpen}
      className="cursor-pointer border-b border-line-soft last:border-0 hover:bg-surface-hover/60 transition-colors"
    >
      <td className="py-3 pr-3">
        <div className="flex items-center gap-2.5">
          <AssetBadge asset={h.asset} size={32} />
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-ink truncate">{h.asset.name}</p>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-500">{ASSET_CLASS_LABELS[h.asset.assetClass]}</p>
          </div>
        </div>
      </td>
      <td className="py-3 pr-3 text-right font-numeric text-[13px] text-slate-700 dark:text-slate-300">
        {hideNumber(h.totalSoldQty.toLocaleString(undefined, { maximumFractionDigits: 4 }))} {h.unitLabel}
      </td>
      <td className="py-3 pr-3 text-right font-numeric text-[13px] text-slate-700 dark:text-slate-300">{fmt(h.totalCostOfSold, currency, privacy)}</td>
      <td className="py-3 pr-3 text-right font-numeric text-[13px] text-slate-700 dark:text-slate-300">{fmt(h.totalSaleProceeds, currency, privacy)}</td>
      <td className={`py-3 pr-3 text-right font-numeric text-[13px] font-semibold ${signClass(h.realizedPnl)}`}>{moneyLabel(h.realizedPnl, currency, privacy)}</td>
      <td className={`py-3 pr-3 text-right font-numeric text-[13px] font-semibold ${signClass(h.realizedPnlPercent)}`}>{pctLabel(h.realizedPnlPercent)}</td>
      <td className="py-3 pr-3 text-right text-[12.5px] text-muted">{formatShortDate(h.buyLots[0]?.date)}</td>
      <td className="py-3 pl-3 text-[12.5px] text-muted">{formatShortDate(latestSaleDate(h) || undefined)}</td>
      <td className="py-3 pl-1 text-right">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title="Move back to holdings"
          className="p-1.5 rounded-lg text-slate-400 hover:text-positive hover:bg-positive/10 transition-colors"
        >
          <RotateCcw size={15} />
        </button>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Best / Worst performers
// ---------------------------------------------------------------------------

function PerformersCard({ title, icon, items, currency, privacy, emptyText = 'Not enough data yet.' }: {
  title: string;
  icon: React.ReactNode;
  items: HoldingPnl[];
  currency: string;
  privacy: boolean;
  emptyText?: string;
}) {
  // Always starts collapsed (plain state — not persisted), so a refresh
  // brings it back closed.
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-surface rounded-2xl border border-line p-5 shadow-soft">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2"
      >
        <span className="flex items-center gap-2">
          {icon}
          <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
        </span>
        <ChevronDown size={16} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        (items.length === 0 ? (
          <p className="text-[12.5px] text-slate-400 py-3 mt-2">{emptyText}</p>
        ) : (
          <div className="space-y-1 mt-3">
            {items.map((h, i) => {
              const sold = h.status === 'sold';
              // Tapping a row opens that stock's full analysis page (same /stock page search and Wealth open).
              const a = h.asset;
              const market = a.market ?? 'IN';
              const exch = market === 'US' ? 'US market' : /\.BO$/i.test(a.symbol ?? '') ? 'BSE' : 'NSE';
              const quoteTo =
                a.symbol && MARKET_SELECTABLE_CLASSES.has(a.assetClass)
                  ? `/stock?symbol=${encodeURIComponent(a.symbol)}&market=${market}&name=${encodeURIComponent(a.name)}&ex=${encodeURIComponent(exch)}`
                  : null;
              const rowClass = 'flex items-center gap-2.5 py-1.5 -mx-2 px-2 rounded-lg';
              const Row = quoteTo ? Link : 'div';
              const rowProps = quoteTo ? { to: quoteTo, className: `${rowClass} hover:bg-surface-hover transition-colors`, 'aria-label': `Open ${a.name}` } : { className: rowClass };
              return (
                <Row key={h.asset.id} {...(rowProps as { to: string; className: string })}>
                  <span className="w-5 text-[12px] font-semibold text-slate-400 shrink-0">{i + 1}</span>
                  <AssetBadge asset={h.asset} size={26} />
                  <span className="flex-1 min-w-0 text-[13px] font-medium text-slate-800 dark:text-slate-200 truncate">{h.asset.name}</span>
                  {sold ? (
                    <span
                      title="Fully sold — this is the final realized return, so it no longer moves with the live price."
                      className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500"
                    >
                      Sold
                    </span>
                  ) : h.isLive ? (
                    <span title="Updates with the live price" className="shrink-0 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  ) : null}
                  <span className={`font-numeric text-[13px] font-semibold shrink-0 ${signClass(h.lifetimeReturnPercent)}`}>
                    {pctLabel(h.lifetimeReturnPercent)}
                  </span>
                </Row>
              );
            })}
          </div>
        ))}
      <p className="sr-only">Amounts shown in {currency}, {privacy ? 'masked' : 'visible'}.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Activity feed
// ---------------------------------------------------------------------------

function ActivityRow({ entry, currency, privacy }: { entry: ActivityEntry; currency: string; privacy: boolean }) {
  const [open, setOpen] = useState(false);
  const isBuy = entry.type === 'buy';
  return (
    <div className="border-b border-line-soft last:border-0">
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center gap-3 py-3 text-left">
        <span
          className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
            isBuy ? 'bg-accent-50 text-accent-600 dark:bg-accent-900/30 dark:text-accent-300' : 'bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300'
          }`}
        >
          {isBuy ? <ArrowDownRight size={16} /> : <ArrowUpRight size={16} />}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[13.5px] font-semibold text-ink truncate">
            {isBuy ? 'Buy' : 'Sell'} · {entry.asset.name}
          </p>
          <p className="text-[12px] text-slate-500 dark:text-slate-500">
            {hideNumber(entry.quantity.toLocaleString(undefined, { maximumFractionDigits: 4 }))} {entry.unitLabel} × {fmt(entry.price, currency, privacy, true)} · {formatShortDate(entry.date)}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="font-numeric text-[13px] font-semibold text-ink">{fmt(entry.netAmount, currency, privacy)}</p>
          {entry.realizedPnl !== undefined && (
            <p className={`font-numeric text-[11.5px] font-medium ${signClass(entry.realizedPnl)}`}>{moneyLabel(entry.realizedPnl, currency, privacy)}</p>
          )}
        </div>
        <ChevronDown size={16} className={`text-slate-300 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="pb-3 pl-11 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
          <DetailRow label="Type" value={isBuy ? 'Buy' : 'Sell'} />
          <DetailRow label="Symbol" value={entry.asset.symbol || '—'} />
          <DetailRow label="Quantity" value={`${hideNumber(entry.quantity.toLocaleString(undefined, { maximumFractionDigits: 4 }))} ${entry.unitLabel}`} />
          <DetailRow label="Price" value={fmt(entry.price, currency, privacy, true)} />
          <DetailRow label="Gross amount" value={fmt(entry.grossAmount, currency, privacy)} />
          <DetailRow label="Fees / charges" value={entry.fees > 0 ? fmt(entry.fees, currency, privacy) : '—'} />
          <DetailRow label="Net amount" value={fmt(entry.netAmount, currency, privacy)} />
          <DetailRow label="Date" value={formatShortDate(entry.date)} />
          {entry.realizedPnl !== undefined && (
            <DetailRow label="Realized P&L" value={moneyLabel(entry.realizedPnl, currency, privacy)} valueClass={signClass(entry.realizedPnl)} />
          )}
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500 dark:text-slate-500">{label}</span>
      <span className={`font-medium text-slate-800 dark:text-slate-200 ${valueClass ?? ''}`}>{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Asset detail modal (spec #13)
// ---------------------------------------------------------------------------

function AssetDetailModal({
  h,
  currency,
  privacy,
  onClose,
  onDeleteSale,
}: {
  h: HoldingPnl | null;
  currency: string;
  privacy: boolean;
  onClose: () => void;
  onDeleteSale: (asset: Asset, saleId: string) => Promise<void>;
}) {
  const [pendingDeleteSale, setPendingDeleteSale] = useState<RealizedSaleDetail | null>(null);
  const [deletingSale, setDeletingSale] = useState(false);

  // The modal component stays mounted even while closed (h becomes null),
  // so clear any leftover confirm-delete state from the previous holding
  // rather than letting it linger for the next one opened.
  useEffect(() => {
    if (!h) setPendingDeleteSale(null);
  }, [h]);

  const confirmDeleteSale = async () => {
    if (!h || !pendingDeleteSale) return;
    setDeletingSale(true);
    try {
      await onDeleteSale(h.asset, pendingDeleteSale.id);
      setPendingDeleteSale(null);
    } finally {
      setDeletingSale(false);
    }
  };

  return (
    <Modal open={!!h} onClose={onClose} title={h?.asset.name ?? ''} widthClassName="max-w-lg">
      {h && (
        <div className="space-y-5">
          {(() => {
            // Tapping the logo / name opens the stock's full analysis page (same /stock page search and Wealth open).
            const a = h.asset;
            const market = a.market ?? 'IN';
            const exch = market === 'US' ? 'US market' : /\.BO$/i.test(a.symbol ?? '') ? 'BSE' : 'NSE';
            const quoteTo =
              a.symbol && MARKET_SELECTABLE_CLASSES.has(a.assetClass)
                ? `/stock?symbol=${encodeURIComponent(a.symbol)}&market=${market}&name=${encodeURIComponent(a.name)}&ex=${encodeURIComponent(exch)}`
                : null;
            const head = (
              <>
                <AssetBadge asset={a} size={44} />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">{a.name}</p>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-500">
                    {ASSET_CLASS_LABELS[a.assetClass]} {a.symbol ? `· ${a.symbol}` : ''}
                  </p>
                </div>
              </>
            );
            return quoteTo ? (
              <Link
                to={quoteTo}
                onClick={onClose}
                aria-label={`Open ${a.name} analysis`}
                className="flex items-center gap-3 -mx-2 px-2 py-1 rounded-xl hover:bg-surface-hover transition-colors"
              >
                {head}
                <ChevronRight size={18} className="ml-auto shrink-0 text-slate-400" />
              </Link>
            ) : (
              <div className="flex items-center gap-3">{head}</div>
            );
          })()}

          <div className="grid grid-cols-3 gap-3">
            <StatBox
              label="Current Position"
              value={h.kind === 'generic' ? ASSET_CLASS_LABELS[h.asset.assetClass] : `${hideNumber(h.remainingQty.toLocaleString(undefined, { maximumFractionDigits: 4 }))} ${h.unitLabel}`}
            />
            <StatBox label="Current Value" value={fmt(h.currentValue, currency, privacy)} />
            <StatBox label="Invested" value={fmt(h.investedValue, currency, privacy)} />
          </div>

          <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4">
            <p className="text-[12.5px] text-muted mb-1">Unrealized P&L</p>
            <p className={`font-numeric text-[20px] font-bold ${signClass(h.unrealizedPnl)}`}>
              {moneyLabel(h.unrealizedPnl, currency, privacy)}{' '}
              <span className="text-[14px]">({pctLabel(h.unrealizedPnlPercent)})</span>
            </p>
          </div>

          {h.accounts.length > 1 && (
            <div>
              <h4 className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 mb-2">Held by account</h4>
              <MiniTable
                rows={h.accounts.map((a) => [a.label || 'No account set', `${hideNumber(a.qty.toLocaleString(undefined, { maximumFractionDigits: 4 }))}`, fmt(a.avgCost, currency, privacy, true), fmt(a.investedValue, currency, privacy)])}
                headers={['Account', 'Qty', 'Avg. cost', 'Invested']}
              />
              <p className="text-[11.5px] text-muted mt-1.5">Each demat account keeps its own average cost, and a sale uses the cost of the account it was sold from.</p>
            </div>
          )}

          {h.buyLots.length > 0 && (
            <div>
              <h4 className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 mb-2">Purchase History</h4>
              {h.buyLots.some((l) => l.heldIn) ? (
                <MiniTable
                  rows={h.buyLots.map((l) => [formatShortDate(l.date), l.heldIn || '—', `${hideNumber(l.qty.toLocaleString(undefined, { maximumFractionDigits: 4 }))}`, fmt(l.price, currency, privacy, true), fmt(l.amount, currency, privacy)])}
                  headers={['Date', 'Account', 'Qty', 'Price', 'Amount']}
                />
              ) : (
                <MiniTable
                  rows={h.buyLots.map((l) => [formatShortDate(l.date), `${hideNumber(l.qty.toLocaleString(undefined, { maximumFractionDigits: 4 }))}`, fmt(l.price, currency, privacy, true), fmt(l.amount, currency, privacy)])}
                  headers={['Date', 'Qty', 'Price', 'Amount']}
                />
              )}
            </div>
          )}

          {h.sales.length > 0 && (
            <div>
              <h4 className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 mb-2">Sell History</h4>
              <div className="overflow-x-auto -mx-1">
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="text-slate-400 dark:text-slate-500">
                      {['Date', 'Qty', 'Price', 'Sale Value', 'Realized P&L', ''].map((head, i) => (
                        <th key={head || 'actions'} className={`px-1 py-1 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}>
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {h.sales.map((s) => (
                      <tr key={s.id} className="border-t border-line-soft">
                        <td className="px-1 py-1.5 font-numeric text-left text-slate-500">
                          {formatShortDate(s.date)}
                          {s.heldIn && <span className="block text-[11px] text-slate-400">{s.heldIn}</span>}
                        </td>
                        <td className="px-1 py-1.5 font-numeric text-right text-slate-800 dark:text-slate-200">
                          {hideNumber(s.quantity.toLocaleString(undefined, { maximumFractionDigits: 4 }))}
                        </td>
                        <td className="px-1 py-1.5 font-numeric text-right text-slate-800 dark:text-slate-200">
                          {fmt(s.sellPrice, currency, privacy, true)}
                        </td>
                        <td className="px-1 py-1.5 font-numeric text-right text-slate-800 dark:text-slate-200">
                          {fmt(s.saleValue, currency, privacy)}
                        </td>
                        <td className={`px-1 py-1.5 font-numeric text-right ${signClass(s.realizedPnl)}`}>
                          {moneyLabel(s.realizedPnl, currency, privacy)}
                        </td>
                        <td className="px-1 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteSale(s)}
                            title="Delete this sale"
                            className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11.5px] text-muted mt-1.5">
                Deleting a sale undoes it — the quantity sold goes back to being held, so a fully sold holding returns to your active holdings.
              </p>
            </div>
          )}

          <div>
            <h4 className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 mb-2">Complete P&L</h4>
            <div className="space-y-1.5 text-[13px]">
              <DetailRow label="Total Bought" value={fmt(h.totalBoughtAmount, currency, privacy)} />
              <DetailRow label="Total Sold" value={fmt(h.totalSaleProceeds, currency, privacy)} />
              <DetailRow label="Current Value" value={fmt(h.currentValue, currency, privacy)} />
              <DetailRow label="Realized P&L" value={moneyLabel(h.realizedPnl, currency, privacy)} valueClass={signClass(h.realizedPnl)} />
              <DetailRow label="Unrealized P&L" value={moneyLabel(h.unrealizedPnl, currency, privacy)} valueClass={signClass(h.unrealizedPnl)} />
              <div className="flex justify-between gap-3 pt-1.5 border-t border-line-soft">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Lifetime P&L</span>
                <span className={`font-numeric font-bold ${signClass(h.totalPnl)}`}>{moneyLabel(h.totalPnl, currency, privacy)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
      <ConfirmDeleteModal
        open={!!pendingDeleteSale}
        onClose={() => setPendingDeleteSale(null)}
        onConfirm={confirmDeleteSale}
        busy={deletingSale}
        title="Delete this sale?"
        description={
          <>
            This undoes the sale of{' '}
            <strong>
              {hideNumber(pendingDeleteSale?.quantity.toLocaleString(undefined, { maximumFractionDigits: 4 }) ?? "")} {h?.unitLabel}
            </strong>{' '}
            on {formatShortDate(pendingDeleteSale?.date)} — the quantity goes back to being held. This can't be undone.
          </>
        }
        confirmLabel="Delete sale"
      />
    </Modal>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
      <p className="text-[11px] text-muted mb-0.5">{label}</p>
      <p className="font-numeric text-[14px] font-bold text-ink truncate">{value}</p>
    </div>
  );
}

function MiniTable({ headers, rows, lastColClass }: { headers: string[]; rows: string[][]; lastColClass?: (i: number) => string | undefined }) {
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-slate-400 dark:text-slate-500">
            {headers.map((h, i) => (
              <th key={h} className={`px-1 py-1 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="border-t border-line-soft">
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  className={`px-1 py-1.5 font-numeric ${ci === 0 ? 'text-left text-slate-500' : 'text-right text-slate-800 dark:text-slate-200'} ${
                    ci === row.length - 1 && lastColClass ? lastColClass(ri) ?? '' : ''
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Export modal (spec #28)
// ---------------------------------------------------------------------------

function ExportReportModal({
  open,
  onClose,
  reportRef,
  portfolio,
  currency,
  activity,
}: {
  open: boolean;
  onClose: () => void;
  reportRef: React.RefObject<HTMLDivElement | null>;
  portfolio: PortfolioPnl;
  currency: string;
  activity: ActivityEntry[];
}) {
  const [busy, setBusy] = useState<'pdf' | 'csv' | null>(null);
  const [error, setError] = useState('');

  const handlePdf = async () => {
    if (!reportRef.current) return;
    setBusy('pdf');
    setError('');
    try {
      await exportDomToPdf(reportRef.current, `Investment-PnL-Report-${toIsoDate()}`, 'AuraFin — Investment Profit & Loss Report');
      onClose();
    } catch (err) {
      console.error(err);
      setError('Could not generate the PDF. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const handleCsv = () => {
    setBusy('csv');
    try {
      exportToCsv(
        `investment-transactions-${toIsoDate()}`,
        activity.map((e) => ({
          Date: e.date ? formatDate(e.date) : '',
          Type: e.type === 'buy' ? 'BUY' : 'SELL',
          Asset: e.asset.name,
          Symbol: e.asset.symbol ?? '',
          'Asset Class': ASSET_CLASS_LABELS[e.asset.assetClass],
          Quantity: e.quantity,
          Price: e.price,
          'Gross Amount': e.grossAmount,
          Fees: e.fees,
          'Net Amount': e.netAmount,
          'Realized P&L': e.realizedPnl ?? '',
          Currency: currency,
        }))
      );
      onClose();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Export Report">
      <div className="space-y-3">
        <p className="text-[13px] text-muted">
          Includes your summary totals, current holdings, sold investments, and full transaction history{portfolio.holdings.length === 0 ? ' (once you have investments to show).' : '.'}
        </p>
        {error && <p className="text-[12.5px] text-red-600">{error}</p>}
        <button
          onClick={handlePdf}
          disabled={busy !== null}
          className="w-full flex items-center gap-3 rounded-xl border border-line px-4 py-3 hover:bg-surface-hover transition-colors text-left disabled:opacity-60"
        >
          <span className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-900/30 text-negative flex items-center justify-center shrink-0">
            {busy === 'pdf' ? <Loader size={16} className="animate-spin" /> : <FileText size={16} />}
          </span>
          <span>
            <span className="block text-[13.5px] font-semibold text-ink">Download as PDF</span>
            <span className="block text-[12px] text-slate-500 dark:text-slate-500">Formatted summary report</span>
          </span>
        </button>
        <button
          onClick={handleCsv}
          disabled={busy !== null}
          className="w-full flex items-center gap-3 rounded-xl border border-line px-4 py-3 hover:bg-surface-hover transition-colors text-left disabled:opacity-60"
        >
          <span className="w-9 h-9 rounded-lg bg-accent-50 dark:bg-accent-900/30 text-accent-600 dark:text-accent-400 flex items-center justify-center shrink-0">
            {busy === 'csv' ? <Loader size={16} className="animate-spin" /> : <TableIcon size={16} />}
          </span>
          <span>
            <span className="block text-[13.5px] font-semibold text-ink">Download as CSV</span>
            <span className="block text-[12px] text-slate-500 dark:text-slate-500">Complete transaction-level data</span>
          </span>
        </button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Empty state (spec #24)
// ---------------------------------------------------------------------------

function EmptyState() {
  return (
    <div className="bg-surface rounded-2xl border border-line p-10 text-center flex flex-col items-center gap-3 shadow-soft">
      <span className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-900/30 text-positive flex items-center justify-center">
        <Sparkles size={26} />
      </span>
      <h3 className="text-[17px] font-semibold text-ink">Start tracking your investment journey</h3>
      <p className="text-[13.5px] text-muted max-w-sm">
        Add your first investment to see your portfolio performance, realized gains, and complete profit &amp; loss history.
      </p>
      <Link
        to="/wealth?add=1"
        className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors mt-2 bg-brand-600 hover:bg-brand-700 text-white text-[13.5px] transition-colors"
      >
        Add Investment
      </Link>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function InvestmentPnL() {
  const allAssets = useAssetsStore((s) => s.assets);
  const addOrUpdateAsset = useAssetsStore((s) => s.addOrUpdate);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const assets = activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets;
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const goldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const user = useAuthStore((s) => s.user);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [positionFilter, setPositionFilter] = useState<(typeof POSITION_FILTERS)[number]['key']>('all');
  const [performanceFilter, setPerformanceFilter] = useState<(typeof PERFORMANCE_FILTERS)[number]['key']>('all');
  const [dateFilter, setDateFilter] = useState<(typeof DATE_FILTERS)[number]['key']>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedHolding, setSelectedHolding] = useState<HoldingPnl | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [soldExpanded, setSoldExpanded] = useState(false);
  // Collapsed on every load/refresh (intentionally not persisted).
  const [activityOpen, setActivityOpen] = useState(false);
  const [pendingDeleteSold, setPendingDeleteSold] = useState<HoldingPnl | null>(null);
  const [movingSoldBack, setMovingSoldBack] = useState(false);

  // Moves a fully-sold holding back to active holdings by clearing every
  // sale lot on it at once — the same "undo" math handleDeleteSale runs for
  // a single sale, just applied to the whole sell history. Once saleLots is
  // empty the asset's quantity/avgCost/investedValue are recomputed back to
  // what they were before any sale, isFullySold() stops being true, and it
  // reappears in Wealth's Holdings list on its own while dropping out of
  // this Sold Investments table.
  const confirmDeleteSold = async () => {
    if (!pendingDeleteSold || !user) {
      setPendingDeleteSold(null);
      return;
    }
    const asset = pendingDeleteSold.asset;
    setMovingSoldBack(true);
    try {
      const { remainingQty, avgBuyCost, investedValue } = computeHoldingPnl({ ...asset, saleLots: [] }, undefined, false);
      const updatedAsset: Asset = {
        ...asset,
        saleLots: [],
        quantity: remainingQty,
        avgCost: avgBuyCost,
        investedValue,
        updatedAt: Date.now(),
      };
      await upsertDoc(user, 'assets', updatedAsset);
      // Reflect it locally right away rather than waiting on the round trip.
      addOrUpdateAsset(updatedAsset);
      setPendingDeleteSold(null);
    } finally {
      setMovingSoldBack(false);
    }
  };

  // Undoes one sale on a holding (from the Sell History list in the asset
  // detail modal) by dropping that entry from saleLots and recomputing the
  // holding's live-facing fields (quantity/avgCost/investedValue) from
  // whatever lot history remains — the exact same math the Sell flow itself
  // uses, run in reverse. Nothing else about the holding is touched: its
  // buy lots, other sales, and everything else stay exactly as they were.
  // Once the remaining quantity is back above zero, `isFullySold` (used by
  // Wealth.tsx's Holdings list) stops treating it as sold and it reappears
  // there on its own — this never needs to move it anywhere itself.
  const handleDeleteSale = async (asset: Asset, saleId: string) => {
    if (!user) return;
    const saleLots = (asset.saleLots ?? []).filter((l) => l.id !== saleId);
    const { remainingQty, avgBuyCost, investedValue } = computeHoldingPnl({ ...asset, saleLots }, undefined, false);
    const updatedAsset: Asset = {
      ...asset,
      saleLots,
      quantity: remainingQty,
      avgCost: avgBuyCost,
      investedValue,
      updatedAt: Date.now(),
    };
    await upsertDoc(user, 'assets', updatedAsset);
    if (saleLots.length < (asset.saleLots ?? []).length)
      toast.undo('Sale deleted', () => {
        useAssetsStore.getState().addOrUpdate(asset);
        void upsertDoc(user, 'assets', asset);
      });
    // Optimistically reflect the change locally right away instead of
    // waiting on the Firestore round trip, so the modal (and the
    // Active/Sold lists behind it) update immediately.
    addOrUpdateAsset(updatedAsset);
    const resolved = resolveAssetValues(updatedAsset, livePrices, sipValues, goldPricePerGram);
    setSelectedHolding(computeHoldingPnl(updatedAsset, resolved.currentPrice, resolved.isLive));
  };

  // Every currency present among investment-holding assets — the book has
  // to be scoped to one currency at a time (see investmentPnl.ts docs), so
  // when more than one is in play the person can switch which book they're
  // viewing instead of totals silently mixing ₹ and $.
  const currencies = useMemo(() => {
    const counts = new Map<string, number>();
    assets.filter(isInvestable).forEach((a) => counts.set(a.currency, (counts.get(a.currency) ?? 0) + 1));
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [assets]);
  const [currency, setCurrency] = useState<string | null>(null);
  const activeCurrency = currency ?? currencies[0] ?? 'INR';

  const portfolio = useMemo(
    () => computePortfolioPnl(assets, activeCurrency, livePrices, sipValues, goldPricePerGram),
    [assets, activeCurrency, livePrices, sipValues, goldPricePerGram]
  );

  const hasAnyInvestments = portfolio.holdings.length > 0;

  const matchesType = (h: HoldingPnl) => {
    if (typeFilter === 'all') return true;
    if (typeFilter === 'other') return !TYPE_FILTER_COVERED_CLASSES.has(h.asset.assetClass);
    const def = TYPE_FILTERS.find((t) => t.key === typeFilter);
    return def ? def.classes.includes(h.asset.assetClass) : true;
  };
  const matchesSearch = (h: HoldingPnl) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return h.asset.name.toLowerCase().includes(q) || (h.asset.symbol ?? '').toLowerCase().includes(q);
  };
  const matchesPosition = (h: HoldingPnl) => {
    if (positionFilter === 'all') return true;
    return h.status === positionFilter;
  };
  const matchesPerformance = (h: HoldingPnl) => {
    if (performanceFilter === 'all') return true;
    const pnl = h.status === 'sold' ? h.realizedPnl : h.totalPnl ?? 0;
    return performanceFilter === 'profit' ? pnl > 0 : pnl < 0;
  };

  const filteredActive = useMemo(
    () => portfolio.active.filter((h) => matchesType(h) && matchesSearch(h) && matchesPerformance(h) && matchesPosition(h)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [portfolio.active, typeFilter, search, performanceFilter, positionFilter]
  );
  // Every sale on record, across ALL currencies and asset classes — fully sold
  // or partly sold. The currency switch only scopes the totals above; this
  // table shows each row in its own currency so nothing is hidden. Completed
  // Positions / Win Rate keep using the fully closed `portfolio.sold` only.
  const soldRecords = useMemo(
    () =>
      assets
        .filter((a) => a.assetClass !== 'cash' && (a.saleLots?.length ?? 0) > 0)
        .map((a) => {
          const r = resolveAssetValues(a, livePrices, sipValues, goldPricePerGram);
          return computeHoldingPnl(a, r.currentPrice, r.isLive);
        })
        .filter((h) => h.totalSoldQty > 0),
    [assets, livePrices, sipValues, goldPricePerGram]
  );
  // Most recently sold first (by each holding's latest sale date; undated sales go last).
  const filteredSold = useMemo(
    () =>
      soldRecords
        .filter((h) => matchesType(h) && matchesSearch(h) && matchesPerformance(h) && matchesPosition(h))
        .sort((a, b) => latestSaleDate(b).localeCompare(latestSaleDate(a))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [soldRecords, typeFilter, search, performanceFilter, positionFilter]
  );

  const activityAll = useMemo(() => buildActivityFeed(portfolio.holdings), [portfolio.holdings]);
  const activityCutoff = activityRangeStart(dateFilter);
  const activity = useMemo(() => {
    let list = activityAll;
    if (activityCutoff !== null) {
      list = list.filter((e) => e.date && new Date(`${e.date}T00:00:00`).getTime() >= activityCutoff);
    }
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((e) => e.asset.name.toLowerCase().includes(q) || (e.asset.symbol ?? '').toLowerCase().includes(q));
    return list;
  }, [activityAll, activityCutoff, search]);

  const bestPerformers = useMemo(
    () =>
      [...portfolio.holdings]
        // Only holdings in profit can be "best"; a holding in loss never appears here.
        .filter((h) => h.lifetimeReturnPercent !== undefined && h.lifetimeReturnPercent > 0)
        .sort((a, b) => (b.lifetimeReturnPercent ?? 0) - (a.lifetimeReturnPercent ?? 0))
        .slice(0, 5),
    [portfolio.holdings]
  );
  const worstPerformers = useMemo(
    () =>
      [...portfolio.holdings]
        // Only holdings in loss can be "worst"; a holding in profit never appears here.
        .filter((h) => h.lifetimeReturnPercent !== undefined && h.lifetimeReturnPercent < 0)
        .sort((a, b) => (a.lifetimeReturnPercent ?? 0) - (b.lifetimeReturnPercent ?? 0))
        .slice(0, 5),
    [portfolio.holdings]
  );

  const reportRef = useRef<HTMLDivElement>(null);

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2">
            Profit &amp; loss
            <SharedInfoTip size={16}>Track your complete investment performance, from the very first transaction.</SharedInfoTip>
          </span>
        }
        actions={
          <>
            {currencies.length > 1 && (
              <SegmentedControl<string>
                value={activeCurrency}
                onChange={setCurrency}
                items={currencies.map((c) => ({ key: c, label: CURRENCY_SYMBOLS[c] ?? c }))}
              />
            )}
            <Button variant="secondary" leftIcon={<Download size={15} />} onClick={() => setExportOpen(true)}>
              <span className="hidden sm:inline">Export report</span>
              <span className="sm:hidden">Export</span>
            </Button>
          </>
        }
      />

      {!hasAnyInvestments ? (
        <EmptyState />
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search investments"
                aria-label="Search investments"
                leftIcon={<Search size={15} />}
              />
            </div>
            <Button
              variant="secondary"
              onClick={() => setFiltersOpen((o) => !o)}
              className={filtersOpen ? '!border-brand-500 !text-primary-ink !bg-primary-soft' : ''}
              rightIcon={<ChevronDown size={14} className={`transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />}
            >
              Filters
            </Button>
          </div>

          {filtersOpen && (
            <div className="bg-surface rounded-2xl border border-line p-4 space-y-3">
              <FilterGroup label="Type" options={TYPE_FILTERS} value={typeFilter} onChange={setTypeFilter} />
              <FilterGroup label="Position" options={POSITION_FILTERS} value={positionFilter} onChange={(v) => setPositionFilter(v as any)} />
              <FilterGroup label="Performance" options={PERFORMANCE_FILTERS} value={performanceFilter} onChange={(v) => setPerformanceFilter(v as any)} />
              <FilterGroup label="Activity date range" options={DATE_FILTERS} value={dateFilter} onChange={(v) => setDateFilter(v as any)} />
            </div>
          )}

          <div ref={reportRef} id="investment-pnl-report" className="space-y-5">
            {/* Summary cards */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              <SummaryCard
                label="Total Invested"
                value={fmt(portfolio.totalInvested, activeCurrency, privacyMode)}
                sublabel="Total money invested"
                tone="neutral"
                tooltip="Capital used to purchase your current and historical investments."
                icon={<Wallet size={16} />}
              />
              <SummaryCard
                label="Current Value"
                value={fmt(portfolio.currentValue, activeCurrency, privacyMode)}
                sublabel="Current portfolio value"
                tone="neutral"
                tooltip="What everything you still hold is worth today, at the latest prices."
                icon={<BarChart3 size={16} />}
              />
              <SummaryCard
                label="Unrealized P&L"
                value={moneyLabel(portfolio.unrealizedPnl, activeCurrency, privacyMode)}
                sublabel="On current holdings"
                percent={pctLabel(portfolio.unrealizedPnlPercent)}
                tone={portfolio.unrealizedPnl >= 0 ? 'positive' : 'negative'}
                tooltip="Profit or loss on investments you currently hold, based on their current value."
                icon={portfolio.unrealizedPnl >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              />
              <SummaryCard
                label="Realized P&L"
                value={moneyLabel(portfolio.realizedPnl, activeCurrency, privacyMode)}
                sublabel="From sold investments"
                tone={portfolio.realizedPnl >= 0 ? 'positive' : 'negative'}
                tooltip="Profit or loss from investments you have already sold."
                icon={<PiggyBank size={16} />}
              />
              <SummaryCard
                label="Total P&L"
                value={moneyLabel(portfolio.totalPnl, activeCurrency, privacyMode)}
                sublabel="Lifetime investment profit"
                tone={portfolio.totalPnl >= 0 ? 'positive' : 'negative'}
                tooltip="Combined realized and unrealized profit or loss."
                icon={portfolio.totalPnl >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              />
              <SummaryCard
                label="Total Return"
                value={pctLabel(portfolio.totalReturnPercent)}
                sublabel="Lifetime return"
                tone={(portfolio.totalReturnPercent ?? 0) >= 0 ? 'positive' : 'negative'}
                tooltip="Total P&L measured against every rupee you've ever put into an investment, not just what's currently deployed."
                icon={<Trophy size={16} />}
              />
            </div>

            {/* Performance chart */}
            <PortfolioPerformanceChart
              holdings={portfolio.holdings}
              currency={activeCurrency}
              privacy={privacyMode}
              currentValue={portfolio.currentValue}
              currentInvested={portfolio.totalInvested}
            />

            {/* P&L Breakdown */}
            <div className="bg-surface rounded-2xl border border-line p-5 shadow-soft">
              <h3 className="text-[15px] font-semibold text-ink mb-4">P&amp;L Breakdown</h3>
              <div className="grid grid-cols-3 gap-4 mb-5">
                <BreakdownStat label="Unrealized Profit" value={moneyLabel(portfolio.unrealizedPnl, activeCurrency, privacyMode)} tone={signClass(portfolio.unrealizedPnl)} />
                <BreakdownStat label="Realized Profit" value={moneyLabel(portfolio.realizedPnl, activeCurrency, privacyMode)} tone={signClass(portfolio.realizedPnl)} />
                <BreakdownStat label="Total Profit" value={moneyLabel(portfolio.totalPnl, activeCurrency, privacyMode)} tone={signClass(portfolio.totalPnl)} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-line-soft">
                <BreakdownStat label="Profitable (sold)" value={String(portfolio.profitableCount)} tone="text-positive" />
                <BreakdownStat label="Loss-making (sold)" value={String(portfolio.lossMakingCount)} tone="text-negative" />
                <BreakdownStat label="Completed Positions" value={String(portfolio.completedCount)} tone="text-ink" />
                <BreakdownStat
                  label="Win Rate"
                  value={portfolio.winRatePercent !== undefined ? hideNumber(`${portfolio.winRatePercent.toFixed(1)}%`) : '—'}
                  tone="text-ink"
                  tooltip="Calculated only from fully-sold (closed) positions — active holdings aren't counted as a win or loss yet."
                />
              </div>
            </div>

            {/* Current Holdings */}
            <Link
              to="/wealth"
              className="block bg-surface rounded-2xl border border-line p-5 shadow-soft hover:border-brand-300 dark:hover:border-brand-700 transition-colors"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-ink">Current Holdings</h3>
                <span className="flex items-center gap-1.5 text-[12px] text-slate-400">
                  {filteredActive.length} holding{filteredActive.length === 1 ? '' : 's'}
                  <ChevronRight size={14} />
                </span>
              </div>
            </Link>

            {/* Sold Investments */}
            <div className="bg-surface rounded-2xl border border-line p-5 shadow-soft">
              <button onClick={() => setSoldExpanded((o) => !o)} className="w-full flex items-center justify-between mb-1">
                <h3 className="text-[15px] font-semibold text-ink">Sold Investments</h3>
                <span className="flex items-center gap-2 text-[12px] text-slate-400">
                  {filteredSold.length} sold
                  <ChevronDown size={15} className={`transition-transform ${soldExpanded ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {(soldExpanded || filteredSold.length <= 5) &&
                (filteredSold.length === 0 ? (
                  <p className="text-[13px] text-slate-400 py-6 text-center">Nothing sold yet — realized gains and losses will show up here once you sell an investment down to zero.</p>
                ) : (
                  <div className="overflow-x-auto mt-2">
                    <table className="w-full min-w-[760px] [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
                      <thead>
                        <tr className="text-left text-xs font-medium text-slate-400 dark:text-slate-500 border-b border-line-soft">
                          <th className="py-2 pr-3 font-semibold">Asset</th>
                          <th className="py-2 pr-3 text-right font-semibold">Qty Sold</th>
                          <th className="py-2 pr-3 text-right font-semibold">Total Cost</th>
                          <th className="py-2 pr-3 text-right font-semibold">Sale Value</th>
                          <th className="py-2 pr-3 text-right font-semibold">Realized P&amp;L</th>
                          <th className="py-2 pr-3 text-right font-semibold">Return</th>
                          <th className="py-2 pr-3 font-semibold">Buy Date</th>
                          <th className="py-2 pr-3 font-semibold">Sell Date</th>
                          <th className="py-2 pl-1"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSold.map((h) => (
                          <SoldRow
                            key={h.asset.id}
                            h={h}
                            currency={h.asset.currency}
                            privacy={privacyMode}
                            onOpen={() => setSelectedHolding(h)}
                            onDelete={() => setPendingDeleteSold(h)}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              {!soldExpanded && filteredSold.length > 5 && (
                <button onClick={() => setSoldExpanded(true)} className="text-[12.5px] font-semibold text-positive mt-2">
                  Show all {filteredSold.length} sold investments →
                </button>
              )}
            </div>

            {/* Best / Worst performers */}
            <div className="grid md:grid-cols-2 gap-4 items-start">
              <PerformersCard title="Best Performers" icon={<Trophy size={16} className="text-brand-600" />} items={bestPerformers} currency={activeCurrency} privacy={privacyMode} emptyText="No holdings in profit yet." />
              <PerformersCard title="Worst Performers" icon={<ThumbsDown size={16} className="text-red-500" />} items={worstPerformers} currency={activeCurrency} privacy={privacyMode} emptyText="No holdings in loss. 🎉" />
            </div>

            {/* Investment Activity */}
            <div className="bg-surface rounded-2xl border border-line p-5 shadow-soft">
              <button
                type="button"
                onClick={() => setActivityOpen((o) => !o)}
                aria-expanded={activityOpen}
                className="w-full flex items-center justify-between mb-1"
              >
                <h3 className="text-[15px] font-semibold text-ink">Investment Activity</h3>
                <span className="flex items-center gap-2 text-[12px] text-slate-400">
                  {activity.length} transaction{activity.length === 1 ? '' : 's'}
                  <ChevronDown size={15} className={`transition-transform ${activityOpen ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {activityOpen &&
                (activity.length === 0 ? (
                  <p className="text-[13px] text-slate-400 py-6 text-center">No transactions in this range.</p>
                ) : (
                  <div className="mt-1">
                    {activity.slice(0, 100).map((e) => (
                      <ActivityRow key={e.key} entry={e} currency={activeCurrency} privacy={privacyMode} />
                    ))}
                  </div>
                ))}
            </div>
          </div>
        </>
      )}

      <AssetDetailModal
        h={selectedHolding}
        currency={activeCurrency}
        privacy={privacyMode}
        onClose={() => setSelectedHolding(null)}
        onDeleteSale={handleDeleteSale}
      />
      <ExportReportModal open={exportOpen} onClose={() => setExportOpen(false)} reportRef={reportRef} portfolio={portfolio} currency={activeCurrency} activity={activityAll} />
      <ConfirmDeleteModal
        open={!!pendingDeleteSold}
        onClose={() => setPendingDeleteSold(null)}
        onConfirm={confirmDeleteSold}
        busy={movingSoldBack}
        busyLabel="Moving back..."
        tone="neutral"
        title="Move this back to your holdings?"
        description={
          <>
            This undoes the sale(s) on <strong>{pendingDeleteSold?.asset.name}</strong> — the quantity goes back to being held, and it moves out of Sold Investments here and back into your Holdings in Wealth.
          </>
        }
        confirmLabel="Move back"
      />
    </div>
  );
}

function BreakdownStat({ label, value, tone, tooltip }: { label: string; value: string; tone: string; tooltip?: string }) {
  return (
    <div>
      <p className="text-[12px] text-muted flex items-center">
        {label}
        {tooltip && <InfoTip text={tooltip} />}
      </p>
      <p className={`font-numeric text-base sm:text-[18px] font-semibold whitespace-nowrap ${tone}`}>{value}</p>
    </div>
  );
}

function FilterGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-400 dark:text-slate-500 mb-1.5">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.key}
            onClick={() => onChange(o.key)}
            className={`px-2.5 py-1 rounded-full text-[12px] font-semibold border transition-colors ${
              value === o.key
                ? 'bg-brand-600 border-brand-600 text-white'
                : 'border-line text-slate-600 dark:text-slate-300 hover:bg-surface-hover'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
