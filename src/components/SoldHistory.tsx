import { useMemo, useState } from 'react';
import { ArrowUpRight, NotebookPen } from 'lucide-react';
import { Button, Card, DateInput, EmptyState, SegmentedControl, StatCard, cn, inputClasses } from './ui';
import StockNameLink from './StockNameLink';
import LoadingDots from './LoadingDots';
import { useQuotesStatus } from '../hooks/useQuotes';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useUiStore } from '../store/uiStore';
import { PRIVACY_DOTS, formatSignedCurrency, maskPreciseAmount } from '../utils/currency';
import { RANGES, dayLabel, rangeBounds, type Range } from '../utils/dateRange';
import { buildActivityFeed, computeHoldingPnl, type ActivityEntry } from '../utils/investmentPnl';
import { sinceSold, soldLookup } from '../utils/sinceSold';

type SoldRange = Range | 'all';

const SOLD_RANGES: { key: SoldRange; label: string }[] = [{ key: 'all', label: 'All time' }, ...RANGES];

/** Every recorded sale, newest day first, with what the price has done since. */
export default function SoldHistory({ onNote, swingOnly }: { onNote?: (sale: ActivityEntry) => void; swingOnly?: boolean }) {
  const [range, setRange] = useState<SoldRange>('all');
  // An empty side of the custom period means "no limit" on that side.
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const privacyMode = useUiStore((s) => s.privacyMode);
  const allAssets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);

  const allSells = useMemo(() => {
    const scoped = activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets;
    const holdings = scoped.filter((a) => (!swingOnly || a.swing) && a.assetClass !== 'cash' && (a.saleLots?.length || a.shareLots?.length || a.purchaseLots?.length));
    return buildActivityFeed(holdings.map((a) => computeHoldingPnl(a, undefined, false))).filter((e) => e.type === 'sell');
  }, [allAssets, activeProfileId, swingOnly]);

  const [from, to] = range === 'all' ? ['', ''] : rangeBounds(range, [customFrom, customTo]);
  // A sale with no date can only be shown under "All time" (or an open custom period).
  const sells = allSells.filter((e) => (!from || (e.date ?? '') >= from) && (!to || (!!e.date && e.date <= to)));
  const groups = new Map<string, ActivityEntry[]>();
  for (const t of sells) groups.set(t.date ?? '', [...(groups.get(t.date ?? '') ?? []), t]);
  const days = [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  const { prices: prices, loading: quotesLoading } = useQuotesStatus(sells.flatMap((t) => soldLookup(t.asset) ?? []), { officialClose: true });
  const after = new Map<string, { price: number; diff: number; percent: number }>();
  for (const t of sells) {
    const lookup = soldLookup(t.asset);
    const price = lookup ? prices[lookup.key] : undefined;
    if (price !== undefined) after.set(t.key, { price, ...sinceSold(t.quantity, t.price, price) });
  }
  const sinceTotal = Math.round([...after.values()].reduce((s, x) => s + x.diff, 0) * 100) / 100;
  const sold = sells.reduce((s, t) => s + t.netAmount, 0);
  const realized = sells.reduce((s, t) => s + (t.realizedPnl ?? 0), 0);

  const verdict = (diff: number) => (diff > 0 ? 'Missed' : diff < 0 ? 'Saved' : 'No change');
  const money = (n: number, cur = 'INR') => maskPreciseAmount(n, cur, privacyMode);
  const signed = (n: number, cur = 'INR') => (privacyMode ? PRIVACY_DOTS : formatSignedCurrency(n, cur, 2));

  return (
    <section className="space-y-3" aria-label="Sold history">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Sold history</h2>
        {/* Phones: six ranges don't fit at the normal padding, so the control spans the row with tighter buttons (wrapping on very narrow screens). */}
        <SegmentedControl<SoldRange> size="sm" value={range} onChange={setRange} items={SOLD_RANGES} className="max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:[&>button]:flex-auto max-sm:[&>button]:px-1 max-sm:[&>button]:text-[11px]" />
      </div>

      {range === 'custom' && (
        <Card padding="sm" className="flex flex-wrap items-end gap-3 sm:gap-4">
          <div className="flex min-w-0 flex-1 basis-40 flex-col gap-1.5 sm:max-w-[220px]">
            <span className="text-xs font-medium text-muted">From</span>
            <DateInput value={customFrom} onChange={setCustomFrom} max={customTo || undefined} className={inputClasses} aria-label="From date" />
          </div>
          <div className="flex min-w-0 flex-1 basis-40 flex-col gap-1.5 sm:max-w-[220px]">
            <span className="text-xs font-medium text-muted">To</span>
            <DateInput value={customTo} onChange={setCustomTo} min={customFrom || undefined} className={inputClasses} aria-label="To date" />
          </div>
          {(customFrom || customTo) && (
            <Button
              variant="ghost"
              size="md"
              onClick={() => {
                setCustomFrom('');
                setCustomTo('');
              }}
            >
              Show all
            </Button>
          )}
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard dense label="Sells" value={`${sells.length}`} />
        <StatCard dense label="Sold" value={money(sold)} />
        <StatCard dense label="Realized P&L" tone={sells.length === 0 ? 'default' : realized >= 0 ? 'positive' : 'negative'} value={sells.length === 0 ? '—' : signed(realized)} />
        <StatCard
          dense
          label="Since you sold"
            loading={quotesLoading && after.size === 0}
          tone={after.size === 0 || sinceTotal === 0 ? 'default' : sinceTotal < 0 ? 'positive' : 'negative'}
          value={after.size === 0 ? '—' : money(Math.abs(sinceTotal))}
          sublabel={
            after.size === 0
              ? sells.length === 0
                ? 'No sells in this period'
                : 'Current price not available'
              : `${verdict(sinceTotal)}${after.size < sells.length ? ` · ${after.size} of ${sells.length} sells priced` : ''}`
          }
        />
      </div>

      {days.length === 0 ? (
        <Card padding="lg">
          <EmptyState icon={<ArrowUpRight size={22} />} title={allSells.length === 0 ? 'No sells recorded yet' : 'No sells in this period'} description="Sales you record on a holding in Wealth appear here." />
        </Card>
      ) : (
        // Note page: two columns of days on a laptop. Each day goes into the shorter
        // column, so a short day never leaves a gap beside a long one. On a phone the
        // column wrappers disappear and `order` keeps the days newest first.
        <div className={cn('flex flex-col gap-3', onNote && 'lg:flex-row lg:items-start')}>
        {days
          .reduce(
            (cols, day, order) => {
              const col = cols.reduce((min, c) => (c.size < min.size ? c : min));
              col.items.push({ day, order });
              col.size += day[1].length + 0.5; // 0.5 ≈ the day's header
              return cols;
            },
            Array.from({ length: onNote ? 2 : 1 }, () => ({ size: 0, items: [] as { day: (typeof days)[number]; order: number }[] })),
          )
          .map((col, i) => (
            <div key={i} className={onNote ? 'contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-3' : 'contents'}>
              {col.items.map(({ day: [date, rows], order }) => (
          <div key={date} style={{ order }}>
          <Card padding="none" className="overflow-hidden">
            <div className="px-5 py-3 border-b border-line-soft bg-surface-muted/50 flex items-center justify-between">
              <p className="text-[13px] font-semibold text-ink">{date ? dayLabel(date) : 'No date'}</p>
              <p className="text-xs text-muted">
                {rows.length} sell{rows.length === 1 ? '' : 's'}
              </p>
            </div>
            <ul className="divide-y divide-line-soft px-5">
              {rows.map((t) => {
                const later = after.get(t.key);
                // Price still on its way: show dots where "Now" and "Saved / Missed" will appear.
                const waiting = !later && quotesLoading && !!soldLookup(t.asset);
                return (
                  <li key={t.key} className="space-y-1.5 py-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="min-w-0 truncate text-sm font-semibold text-ink"><StockNameLink asset={t.asset} /></p>
                      <p className="shrink-0 font-numeric text-sm font-semibold text-ink">{money(t.netAmount, t.asset.currency)}</p>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 font-numeric text-xs">
                      <p className="min-w-0 text-muted">
                        {privacyMode ? PRIVACY_DOTS : t.quantity.toLocaleString('en-IN', { maximumFractionDigits: 4 })} {t.unitLabel} × {money(t.price, t.asset.currency)}
                      </p>
                      {t.realizedPnl !== undefined && (
                        <p className={cn('shrink-0 font-medium', t.realizedPnl >= 0 ? 'text-positive' : 'text-negative')}>{signed(t.realizedPnl, t.asset.currency)}</p>
                      )}
                    </div>
                    <div className="flex items-end justify-between gap-4">
                      <div className="min-w-0 space-y-1.5 font-numeric text-xs text-muted">
                        {(!!t.costBasis || later || waiting) && (
                          <p className="flex flex-wrap gap-x-4">
                            {!!t.costBasis && <span>Bought {money(t.costBasis, t.asset.currency)}</span>}
                            {later && <span>Now {money(later.price, t.asset.currency)}</span>}
                            {waiting && <span className="inline-flex items-center gap-1.5">Now <LoadingDots /></span>}
                          </p>
                        )}
                        {waiting && (
                          <p className="flex items-center gap-1.5 font-medium">
                            Saved / Missed <LoadingDots />
                          </p>
                        )}
                        {later && (
                          <p className={cn('font-medium', later.diff < 0 ? 'text-positive' : later.diff > 0 ? 'text-negative' : '')}>
                            {verdict(later.diff)}
                            {later.diff !== 0 && !privacyMode ? ` ${money(Math.abs(later.diff), t.asset.currency)} (${later.percent > 0 ? '+' : ''}${later.percent.toFixed(2)}%)` : ''}
                          </p>
                        )}
                      </div>
                      {soldLookup(t.asset) && (
                        <div className="ml-auto shrink-0">
                          {onNote && (
                            <Button variant="soft" size="sm" aria-label={`Add a note for ${t.asset.name}`} leftIcon={<NotebookPen size={14} />} onClick={() => onNote(t)}>
                              Add note
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
          </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
