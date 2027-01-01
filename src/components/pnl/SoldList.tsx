import { useSyncedSort } from '../../store/tableSortStore';
import { exportSheet } from '../../utils/exportSheet';
import { useState } from 'react';
import { Download, RotateCcw, Search } from 'lucide-react';
import DateInput from '../ui/DateInput';
import { SegmentedControl } from '../ui';
import SortMenu from '../ui/SortMenu';
import CompanyLogo from '../CompanyLogo';
import { cn } from '../ui/cn';
import { chip } from './styles';
import type { HoldingPnl } from '../../utils/investmentPnl';
import { ASSET_CLASS_LABELS } from '../../utils/taxonomy';
import { maskAmount } from '../../utils/currency';
import { hideNumber } from '../../utils/privateFormat';
import { formatDate, formatLocaleDate, toIsoDate } from '../../utils/date';
import StockNameLink from '../StockNameLink';

type Result = 'all' | 'profit' | 'loss';
type Sort = 'latest' | 'profit' | 'loss' | 'return' | 'name';

const RESULTS: { key: Result; label: string }[] = [
  { key: 'all', label: 'All Sales' },
  { key: 'profit', label: 'Profit Only' },
  { key: 'loss', label: 'Loss Only' },
];
const SORTS: { key: Sort; label: string }[] = [
  { key: 'latest', label: 'Latest sold first' },
  { key: 'profit', label: 'Biggest profit first' },
  { key: 'loss', label: 'Biggest loss first' },
  { key: 'return', label: 'Best return % first' },
  { key: 'name', label: 'Name A to Z' },
];

type Period = 'today' | 'yesterday' | '7' | '30' | 'custom' | 'all';
const PERIODS: { key: Period; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7', label: '7 days' },
  { key: '30', label: '30 days' },
  { key: 'custom', label: 'Custom' },
  { key: 'all', label: 'All' },
];
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toIsoDate(d);
};

/** The holding with only the sales made between `from` and `to`, totals recalculated. Null if none. */
function salesWithin(h: HoldingPnl, from: string, to: string): HoldingPnl | null {
  const sales = h.sales.filter((s) => {
    const d = realDate(s.date);
    return d !== '' && (!from || d >= from) && (!to || d <= to);
  });
  if (sales.length === 0) return null;
  if (sales.length === h.sales.length) return h;
  const sum = (f: (s: (typeof sales)[number]) => number) => sales.reduce((n, s) => n + f(s), 0);
  const cost = sum((s) => s.costOfSold);
  const proceeds = sum((s) => s.saleValue);
  return {
    ...h,
    sales,
    totalSoldQty: sum((s) => s.quantity),
    totalCostOfSold: cost,
    totalSaleProceeds: proceeds,
    realizedPnl: proceeds - cost,
    realizedPnlPercent: cost > 0 ? ((proceeds - cost) / cost) * 100 : undefined,
  };
}

const realDate = (iso: string | undefined) => (iso && !iso.startsWith('0000') && !iso.startsWith('9999') ? iso : '');
const soldOn = (h: HoldingPnl) => h.sales.reduce((latest, s) => (realDate(s.date) > latest ? s.date! : latest), '');
const boughtOn = (h: HoldingPnl) => realDate(h.buyLots[0]?.date);
const daysHeld = (h: HoldingPnl) => {
  const a = boughtOn(h);
  const b = soldOn(h);
  if (!a || !b) return undefined;
  const days = Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  return days >= 0 ? days : undefined;
};
const percent = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '—' : String(hideNumber(`${v > 0 ? '+' : ''}${v.toFixed(2)}%`)));
const tone = (v: number) => (Math.abs(v) < 0.005 ? 'text-muted' : v > 0 ? 'text-positive' : 'text-negative');

export default function SoldList({
  items,
  currency,
  privacy,
  onOpen,
  onMoveBack,
}: {
  items: HoldingPnl[];
  /** The currency the page is showing; totals only add up sales in this one. */
  currency: string;
  privacy: boolean;
  onOpen: (h: HoldingPnl) => void;
  onMoveBack: (h: HoldingPnl) => void;
}) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result>('all');
  const [sort, setSort] = useSyncedSort<Sort>('sold', 'latest');

  const [period, setPeriod] = useState<Period>('30');
  const [customFrom, setCustomFrom] = useState(() => daysAgo(29));
  const [customTo, setCustomTo] = useState(() => daysAgo(0));

  const [from, to] =
    period === 'all' ? ['', '']
    : period === 'custom' ? [customFrom, customTo]
    : period === 'yesterday' ? [daysAgo(1), daysAgo(1)]
    : [daysAgo(period === 'today' ? 0 : Number(period) - 1), daysAgo(0)];
  const inPeriod = period === 'all' ? items : items.flatMap((h) => salesWithin(h, from, to) ?? []);

  const money = (v: number, c: string) => maskAmount(v, c, privacy);
  const signed = (v: number, c: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${money(Math.abs(v), c)}`;

  const q = query.trim().toLowerCase();
  const shown = inPeriod
    .filter((h) => !q || h.asset.name.toLowerCase().includes(q) || (h.asset.symbol ?? '').toLowerCase().includes(q))
    .filter((h) => result === 'all' || (result === 'profit' ? h.realizedPnl > 0 : h.realizedPnl < 0))
    .sort((a, b) => {
      if (sort === 'profit') return b.realizedPnl - a.realizedPnl;
      if (sort === 'loss') return a.realizedPnl - b.realizedPnl;
      if (sort === 'return') return (b.realizedPnlPercent ?? -Infinity) - (a.realizedPnlPercent ?? -Infinity);
      if (sort === 'name') return a.asset.name.localeCompare(b.asset.name);
      return soldOn(b).localeCompare(soldOn(a));
    });

  // Totals follow the search and the buttons, so they always describe the cards below.
  const counted = shown.filter((h) => h.asset.currency === currency);
  const booked = counted.reduce((n, h) => n + h.realizedPnl, 0);
  const proceeds = counted.reduce((n, h) => n + h.totalSaleProceeds, 0);
  const cost = counted.reduce((n, h) => n + h.totalCostOfSold, 0);
  const wins = counted.filter((h) => h.realizedPnl > 0).length;
  const best = counted.reduce<HoldingPnl | undefined>((b, h) => (h.realizedPnl > 0 && (!b || h.realizedPnl > b.realizedPnl) ? h : b), undefined);

  // With "latest first" the cards are grouped under the month they were sold in.
  const groups = new Map<string, HoldingPnl[]>();
  for (const h of shown) {
    const month = sort === 'latest' ? soldOn(h).slice(0, 7) || 'undated' : '';
    groups.set(month, [...(groups.get(month) ?? []), h]);
  }
  const monthName = (m: string) => {
    if (m === 'undated') return 'No sell date';
    const [y, mo] = m.split('-').map(Number);
    return formatLocaleDate(new Date(y, mo - 1, 1), 'en-IN', { month: 'long', year: 'numeric' });
  };

  const download = () =>
    void exportSheet(
      'sold-investments',
      shown.map((h) => ({
        Name: h.asset.name,
        Currency: h.asset.currency,
        Quantity: h.totalSoldQty,
        'Total cost': Math.round(h.totalCostOfSold * 100) / 100,
        'Sale value': Math.round(h.totalSaleProceeds * 100) / 100,
        'Profit or loss': Math.round(h.realizedPnl * 100) / 100,
        'Return %': h.realizedPnlPercent === undefined ? '' : Math.round(h.realizedPnlPercent * 100) / 100,
        'Buy date': boughtOn(h) ? formatDate(boughtOn(h)) : '',
        'Sell date': soldOn(h) ? formatDate(soldOn(h)) : '',
        'Days held': daysHeld(h) ?? '',
      })),
    );

  const stats: { label: string; value: string; sub: string; tone?: string }[] = [
    { label: 'Booked profit / loss', value: signed(booked, currency), sub: cost > 0 ? `${percent((booked / cost) * 100)} on cost` : '—', tone: tone(booked) },
    { label: 'Total sale value', value: money(proceeds, currency), sub: `Cost ${money(cost, currency)}` },
    { label: 'Winning sales', value: counted.length ? String(hideNumber(`${Math.round((wins / counted.length) * 100)}%`)) : '—', sub: `${wins} of ${counted.length} in profit` },
    { label: 'Best sale', value: best ? signed(best.realizedPnl, currency) : '—', sub: best?.asset.name ?? 'No profit yet', tone: best ? 'text-positive' : undefined },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl items={PERIODS} value={period} onChange={(k) => setPeriod(k as Period)} />
        </div>
        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <DateInput value={customFrom} onChange={setCustomFrom} aria-label="From date" />
            <span>to</span>
            <DateInput value={customTo} onChange={setCustomTo} aria-label="To date" />
          </div>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="min-w-0 rounded-2xl border border-line bg-surface p-3.5 shadow-card">
            <dt className="text-xs text-muted">{s.label}</dt>
            <dd className={cn('[overflow-wrap:anywhere] text-lg font-semibold font-numeric', s.tone ?? 'text-ink')}>{s.value}</dd>
            <dd className="[overflow-wrap:anywhere] text-[11px] text-muted font-numeric">{s.sub}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show sales" className="flex gap-2">
          {RESULTS.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={result === r.key}
              onClick={() => setResult(r.key)}
              className={chip(result === r.key)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <label className="relative min-w-[10rem] flex-1">
          <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sold stocks"
            aria-label="Search sold stocks"
            className="h-8 w-full rounded-md border border-line bg-surface pl-8 pr-2 text-xs text-ink outline-none focus:border-brand-500"
          />
        </label>
        <SortMenu
          options={SORTS.map((s) => ({ id: s.key, label: s.label }))}
          value={sort}
          onChange={(id) => setSort(id as Sort)}
          className="[&>button]:!h-8 [&>button]:!rounded-md"
        />
        <button
          type="button"
          onClick={download}
          disabled={shown.length === 0}
          className="!rounded-md inline-flex h-8 items-center gap-1.5 border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-hover disabled:opacity-40"
        >
          <Download size={14} /> Download Sold List
        </button>
      </div>

      {shown.length === 0 && <p className="py-8 text-center text-[13px] text-muted">{inPeriod.length === 0 ? 'No sales in this period. Try a longer one, or All.' : 'No sales match.'}</p>}

      {[...groups].map(([month, list]) => {
        const monthTotal = list.filter((h) => h.asset.currency === currency).reduce((n, h) => n + h.realizedPnl, 0);
        return (
          <section key={month || 'all'}>
            {month && (
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-ink">{monthName(month)} <span className="font-normal text-faint">{list.length}</span></h3>
                <span className={cn('text-xs font-semibold font-numeric', tone(monthTotal))}>{signed(monthTotal, currency)}</span>
              </div>
            )}
            <ul className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
              {list.map((h) => {
                const c = h.asset.currency;
                const days = daysHeld(h);
                const qty = String(hideNumber(h.totalSoldQty.toLocaleString(undefined, { maximumFractionDigits: 4 })));
                return (
                  <li key={h.asset.id} className="relative min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card transition-colors hover:bg-surface-hover">
                    <div className="flex items-center gap-3">
                      <CompanyLogo symbol={h.asset.symbol} name={h.asset.name} market={h.asset.market ?? 'IN'} isin={h.asset.isin} size={36} />
                      <div className="min-w-0 flex-1">
                        {/* The button stretches over the whole card, so a tap anywhere opens the details. */}
                        <p className="truncate text-sm font-semibold text-ink">
                          <StockNameLink asset={h.asset} />
                        </p>
                        <button type="button" onClick={() => onOpen(h)} aria-label={`Sale details for ${h.asset.name}`} className="absolute inset-0 rounded-2xl" />
                        <p className="truncate text-[11.5px] text-muted">
                          {ASSET_CLASS_LABELS[h.asset.assetClass]}{h.status === 'partial' ? ' · Partly sold' : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                          h.realizedPnl >= 0
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
                            : 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300',
                        )}
                      >
                        {h.realizedPnl > 0 ? 'Profit' : h.realizedPnl < 0 ? 'Loss' : 'No gain'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-2 font-numeric">
                      <span className={cn('text-lg font-semibold', tone(h.realizedPnl))}>{signed(h.realizedPnl, c)}</span>
                      <span className={cn('text-xs font-semibold', tone(h.realizedPnl))}>{percent(h.realizedPnlPercent)}</span>
                    </div>

                    <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-line-soft pt-2 font-numeric">
                      {[
                        ['Bought for', money(h.totalCostOfSold, c), h.totalSoldQty ? `${money(h.totalCostOfSold / h.totalSoldQty, c)} each` : ''],
                        ['Sold for', money(h.totalSaleProceeds, c), h.totalSoldQty ? `${money(h.totalSaleProceeds / h.totalSoldQty, c)} each` : ''],
                        ['Quantity', `${qty} ${h.unitLabel}`, days === undefined ? '' : `Held ${days} ${days === 1 ? 'day' : 'days'}`],
                      ].map(([label, value, sub]) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-[11px] text-muted">{label}</dt>
                          <dd className="truncate text-[13px] font-semibold text-ink">{value}</dd>
                          <dd className="truncate text-[11px] text-muted">{sub}</dd>
                        </div>
                      ))}
                    </dl>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-muted font-numeric">
                        {boughtOn(h) ? formatDate(boughtOn(h)) : '—'} → {soldOn(h) ? formatDate(soldOn(h)) : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onMoveBack(h)}
                        className="!rounded-md relative z-10 inline-flex h-7 items-center gap-1.5 border border-line bg-surface px-2.5 text-[11px] font-semibold text-muted transition-colors hover:text-ink"
                      >
                        <RotateCcw size={12} /> Move Back to Holdings
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
