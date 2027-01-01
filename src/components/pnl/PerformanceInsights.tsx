import { useSyncedSort } from '../../store/tableSortStore';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { SegmentedControl, Table, TableContainer, TBody, Td, Th, THead, Tr } from '../ui';
import { chart as chartTheme } from '../ui/chartTheme';
import type { HoldingPnl } from '../../utils/investmentPnl';
import { breakEvenPercent, byAssetClass, realizedByPeriod, tradeStats } from '../../utils/performanceInsights';
import { maskAmount, PRIVACY_DOTS } from '../../utils/currency';
import { formatAxisAmount, hideNumber } from '../../utils/privateFormat';
import { formatDate } from '../../utils/date';
import { Link } from 'react-router-dom';
import SortMenu from '../ui/SortMenu';
import CompanyLogo from '../CompanyLogo';
import IndexCompare from './IndexCompare';
import { card, chip, chipRow } from './styles';
import { MARKET_SELECTABLE_CLASSES } from '../../utils/taxonomy';
import StockNameLink from '../StockNameLink';

type TabKey = 'holdings' | 'sold' | 'activity' | 'realized' | 'classes' | 'stats' | 'benchmark';
export interface ListTab {
  key: 'sold' | 'activity';
  label: string;
  count: number;
  content: React.ReactNode;
}
const TABS: { key: TabKey; label: string }[] = [
  { key: 'holdings', label: 'Holdings' },
  { key: 'realized', label: 'Booked P&L' },
  { key: 'classes', label: 'Asset classes' },
  { key: 'stats', label: 'Trade stats' },
  { key: 'benchmark', label: 'vs Indices' },
];

interface Money {
  currency: string;
  privacy: boolean;
}

const amount = (v: number, m: Money) => maskAmount(v, m.currency, m.privacy);
const signed = (v: number | undefined, m: Money) => (v === undefined ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${amount(Math.abs(v), m)}`);
const pct = (v: number | undefined, sign = true) => (v === undefined || !Number.isFinite(v) ? '—' : String(hideNumber(`${sign && v > 0 ? '+' : ''}${v.toFixed(2)}%`)));
const tone = (v: number | undefined) => (v === undefined || Math.abs(v) < 0.005 ? 'text-muted' : v > 0 ? 'text-positive' : 'text-negative');
const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-8 text-center text-[13px] text-muted">{children}</p>;
const Note = ({ children }: { children: React.ReactNode }) => <p className="mt-3 text-[11.5px] text-muted">{children}</p>;

// ---------------------------------------------------------------- holdings

type SortKey = 'name' | 'invested' | 'value' | 'pnl' | 'return' | 'weight' | 'breakeven';

function HoldingsTab({ holdings, totalValue, onOpen, ...m }: Money & { holdings: HoldingPnl[]; totalValue: number; onOpen: (h: HoldingPnl) => void }) {
  const [sortId, saveSortId] = useSyncedSort<string>('performance', 'pnl:asc');
  const sort = useMemo(() => {
    const [key, dir] = sortId.split(':');
    return { key: key as SortKey, dir: dir as 'asc' | 'desc' };
  }, [sortId]);
  const setSort = (next: { key: SortKey; dir: 'asc' | 'desc' }) => saveSortId(`${next.key}:${next.dir}`);
  const rows = useMemo(() => {
    const list = holdings.map((h) => ({
      h,
      name: h.asset.name,
      invested: h.investedValue,
      value: h.currentValue,
      pnl: h.unrealizedPnl ?? 0,
      return: h.unrealizedPnlPercent ?? 0,
      weight: totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0,
      breakeven: breakEvenPercent(h.investedValue, h.currentValue),
    }));
    const flip = sort.dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => flip * (sort.key === 'name' ? a.name.localeCompare(b.name) : (a[sort.key] ?? 0) - (b[sort.key] ?? 0)));
  }, [holdings, totalValue, sort]);

  if (rows.length === 0) return <Empty>No current holdings match these filters.</Empty>;

  const head = (key: SortKey, label: string, show = '') => (
    <Th
      align={key === 'name' ? 'left' : 'right'}
      sortable
      textSort={key === 'name'}
      active={sort.key === key}
      dir={sort.dir}
      onSort={() => setSort({ key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' })}
      className={`whitespace-nowrap ${show}`}
    >
      {label}
    </Th>
  );
  const top = [...rows].sort((a, b) => b.weight - a.weight)[0];

  const sorts: [string, string][] = [
    ['pnl:asc', 'Biggest loss first'],
    ['pnl:desc', 'Biggest profit first'],
    ['return:desc', 'Best return % first'],
    ['value:desc', 'Highest value first'],
    ['name:asc', 'Name A to Z'],
  ];
  const sortValue = `${sort.key}:${sort.dir}`;

  return (
    <>
      <div className="sm:hidden">
        <SortMenu
          options={[
            ...sorts.map(([id, label]) => ({ id, label })),
            ...(sorts.some(([v]) => v === sortValue) ? [] : [{ id: sortValue, label: 'Custom order' }]),
          ]}
          value={sortValue}
          onChange={(id) => {
            const [key, dir] = id.split(':');
            setSort({ key: key as SortKey, dir: dir as 'asc' | 'desc' });
          }}
          className="mb-2.5 flex justify-end"
        />
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.h.asset.id}>
              <button type="button" onClick={() => onOpen(r.h)} className="block w-full rounded-xl border border-line bg-surface p-3 text-left">
                <span className="flex items-center gap-2.5">
                  {r.h.asset.symbol && MARKET_SELECTABLE_CLASSES.has(r.h.asset.assetClass) && (
                    <CompanyLogo symbol={r.h.asset.symbol} name={r.name} market={r.h.asset.market ?? 'IN'} isin={r.h.asset.isin} size={28} />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink"><StockNameLink asset={r.h.asset} /></span>
                  <span className={`shrink-0 font-numeric text-sm font-semibold ${tone(r.pnl)}`}>{signed(r.pnl, m)}</span>
                </span>
                <span className="mt-2 flex justify-between gap-2 font-numeric text-xs text-muted">
                  <span className="min-w-0 truncate">Value {amount(r.value, m)} · Cost {amount(r.invested, m)}</span>
                  <span className={`shrink-0 font-semibold ${tone(r.return)}`}>{pct(r.return)}</span>
                </span>
                {r.pnl < 0 && r.breakeven !== undefined && (
                  <span className="mt-1 block text-[11px] text-muted font-numeric">To break even {pct(r.breakeven)}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <TableContainer className="hidden sm:block">
        <Table>
          <THead>
            <tr>
              {head('name', 'Holding')}
              {head('pnl', 'Unrealized')}
              {head('return', 'Return', 'hidden sm:table-cell')}
              {head('value', 'Value')}
              {head('invested', 'Invested', 'hidden md:table-cell')}
              {head('weight', 'Weight', 'hidden lg:table-cell')}
              {head('breakeven', 'To break even', 'hidden md:table-cell')}
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.h.asset.id} onClick={() => onOpen(r.h)} className="cursor-pointer">
                <Td>
                  <button type="button" className="flex items-center gap-2.5 text-left">
                    {r.h.asset.symbol && MARKET_SELECTABLE_CLASSES.has(r.h.asset.assetClass) && (
                      <span className="hidden sm:block shrink-0">
                        <CompanyLogo symbol={r.h.asset.symbol} name={r.name} market={r.h.asset.market ?? 'IN'} isin={r.h.asset.isin} size={28} />
                      </span>
                    )}
                    <span className="block max-w-[96px] sm:max-w-[200px] truncate font-medium text-ink"><StockNameLink asset={r.h.asset} /></span>
                  </button>
                </Td>
                <Td align="right" className="font-numeric font-semibold"><span className={tone(r.pnl)}>{signed(r.pnl, m)}</span>
                  <span className={`block text-[12px] font-normal sm:hidden ${tone(r.return)}`}>{pct(r.return)}</span></Td>
                <Td align="right" className="hidden sm:table-cell font-numeric"><span className={tone(r.return)}>{pct(r.return)}</span></Td>
                <Td align="right" className="font-numeric">{amount(r.value, m)}</Td>
                <Td align="right" className="hidden md:table-cell font-numeric">{amount(r.invested, m)}</Td>
                <Td align="right" className="hidden lg:table-cell font-numeric">{pct(r.weight, false)}</Td>
                <Td align="right" className="hidden md:table-cell font-numeric"><span className="text-muted">{r.breakeven === undefined ? '—' : pct(r.breakeven)}</span></Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableContainer>
      {top && top.weight > 25 && rows.length > 1 && (
        <Note>Concentration: {top.name} is {pct(top.weight, false)} of your portfolio value.</Note>
      )}
      <Note>“To break even” is how far a losing holding has to rise from today’s value to get back to its cost. Tap a row for its full history.</Note>
    </>
  );
}

// ---------------------------------------------------------------- realized by period

function RealizedTab({ holdings, ...m }: Money & { holdings: HoldingPnl[] }) {
  const [by, setBy] = useState<'month' | 'fy'>('month');
  const { rows, undated } = useMemo(() => realizedByPeriod(holdings, by), [holdings, by]);
  return (
    <>
      <div className="mb-3 flex justify-end">
        <SegmentedControl<'month' | 'fy'> value={by} onChange={setBy} items={[{ key: 'month', label: 'Monthly' }, { key: 'fy', label: 'Financial year' }]} />
      </div>
      {rows.length === 0 ? (
        <Empty>No dated sales yet.</Empty>
      ) : (
        <div className="h-60 -ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={chartTheme.grid} strokeDasharray="2 6" vertical={false} />
              <XAxis dataKey="label" tick={chartTheme.tick} axisLine={false} tickLine={false} minTickGap={12} />
              <YAxis tick={chartTheme.tick} axisLine={false} tickLine={false} width={58} tickFormatter={(v: number) => (m.privacy ? PRIVACY_DOTS : formatAxisAmount(v, m.currency))} />
              <ReferenceLine y={0} stroke="var(--color-faint)" />
              <RTooltip
                cursor={{ fill: 'var(--color-surface-hover)' }}
                content={({ active, payload }) => {
                  const r = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                  if (!active || !r) return null;
                  return (
                    <div style={chartTheme.tooltip.contentStyle}>
                      <p className="text-muted">{r.label} · {r.sales} sale{r.sales === 1 ? '' : 's'}</p>
                      <p className={`font-numeric font-semibold ${tone(r.pnl)}`}>{signed(r.pnl, m)}</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="pnl" maxBarSize={36} radius={[4, 4, 0, 0]}>
                {rows.map((r) => (
                  <Cell key={r.key} fill={r.pnl < 0 ? chartTheme.negative : chartTheme.positive} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {undated > 0 && <Note>{undated} sale{undated === 1 ? '' : 's'} without a date left out.</Note>}
    </>
  );
}

// ---------------------------------------------------------------- asset classes

function ClassesTab({ holdings, ...m }: Money & { holdings: HoldingPnl[] }) {
  const rows = useMemo(() => byAssetClass(holdings), [holdings]);
  return (
    <TableContainer>
      <Table className="max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5">
        <THead>
          <tr>
            <Th>Asset class</Th>
            <Th align="right">Value</Th>
            <Th align="right" className="hidden sm:table-cell">Weight</Th>
            <Th align="right" className="hidden sm:table-cell">Unrealized</Th>
            <Th align="right" className="hidden sm:table-cell">Realized</Th>
            <Th align="right">Total P&amp;L</Th>
            <Th align="right" className="hidden sm:table-cell">Return</Th>
          </tr>
        </THead>
        <TBody>
          {rows.map((r) => (
            <Tr key={r.label}>
              <Td>
                <span className="font-medium text-ink">{r.label}</span>
                <span className="mt-1 block h-1 w-20 sm:w-32 overflow-hidden rounded-full bg-surface-muted">
                  <span className="block h-full bg-brand-600" style={{ width: `${m.privacy ? 0 : r.weight}%` }} />
                </span>
              </Td>
              <Td align="right" className="font-numeric">{amount(r.value, m)}</Td>
              <Td align="right" className="hidden sm:table-cell font-numeric">{pct(r.weight, false)}</Td>
              <Td align="right" className="hidden sm:table-cell font-numeric"><span className={tone(r.unrealized)}>{signed(r.unrealized, m)}</span></Td>
              <Td align="right" className="hidden sm:table-cell font-numeric"><span className={tone(r.realized)}>{signed(r.realized, m)}</span></Td>
              <Td align="right" className="font-numeric font-semibold"><span className={tone(r.total)}>{signed(r.total, m)}</span></Td>
              <Td align="right" className="hidden sm:table-cell font-numeric"><span className={tone(r.returnPct)}>{pct(r.returnPct)}</span></Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </TableContainer>
  );
}

// ---------------------------------------------------------------- trade stats

function Stat({ label, value, hint, className = 'text-ink' }: { label: string; value: string; hint?: string; className?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={`font-numeric text-[17px] font-semibold break-words ${className}`}>{value}</p>
      {hint && <p className="truncate text-[11.5px] text-muted">{hint}</p>}
    </div>
  );
}

function StatsTab({ holdings, ...m }: Money & { holdings: HoldingPnl[] }) {
  const s = useMemo(() => tradeStats(holdings), [holdings]);
  const closed = holdings.filter((h) => h.status === 'sold');
  const closedWins = closed.filter((h) => h.realizedPnl > 0).length;
  const closedLosses = closed.filter((h) => h.realizedPnl < 0).length;
  if (s.sales === 0) return <Empty>Trade statistics appear after your first sale.</Empty>;
  const days = (d: number | undefined) => (d === undefined ? '—' : `${Math.round(d)} days`);
  const saleHint = (x: typeof s.best) => (x ? `${x.name}${x.date ? ` · ${formatDate(x.date)}` : ''}` : undefined);
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Closed positions" value={String(closed.length)} hint={`${closedWins} profitable · ${closedLosses} loss-making`} />
        <Stat label="Winning sales" value={pct(s.winRate, false)} hint={`${s.wins} won · ${s.losses} lost · ${s.sales} sales`} />
        <Stat label="Profit factor" value={s.profitFactor === undefined ? '—' : String(hideNumber(s.profitFactor.toFixed(2)))} hint={s.profitFactor === undefined ? 'No losing sales' : 'Gains ÷ losses; above 1 is profitable'} />
        <Stat label="Average win" value={signed(s.avgWin, m)} className={tone(s.avgWin)} />
        <Stat label="Average loss" value={signed(s.avgLoss, m)} className={tone(s.avgLoss)} />
        <Stat label="Average per sale" value={signed(s.expectancy, m)} className={tone(s.expectancy)} />
        <Stat label="Best sale" value={signed(s.best?.pnl, m)} hint={saleHint(s.best)} className={tone(s.best?.pnl)} />
        <Stat label="Worst sale" value={signed(s.worst?.pnl, m)} hint={saleHint(s.worst)} className={tone(s.worst?.pnl)} />
        <Stat label="Charges on sales" value={amount(s.fees, m)} />
        <Stat label="Win rate (closed)" value={closed.length ? pct((closedWins / closed.length) * 100, false) : '—'} />
        <Stat label="Winners held for" value={days(s.winDays)} />
        <Stat label="Losers held for" value={days(s.lossDays)} />
      </div>
      {s.winDays !== undefined && s.lossDays !== undefined && s.lossDays > s.winDays * 1.5 && (
        <Note>You’ve held losing positions noticeably longer than winning ones.</Note>
      )}
    </>
  );
}

// ---------------------------------------------------------------- card

export default function PerformanceInsights({
  holdings,
  openHoldings,
  currency,
  privacy,
  onOpen,
  lists,
  printing,
}: {
  /** Every holding in the current currency, sold ones included. */
  holdings: HoldingPnl[];
  /** Current holdings after the page's search and filters. */
  openHoldings: HoldingPnl[];
  currency: string;
  privacy: boolean;
  onOpen: (h: HoldingPnl) => void;
  /** Sold and Activity views, rendered by the page. */
  lists: ListTab[];
  /** True while the PDF report is captured: every list is shown, one under another. */
  printing: boolean;
}) {
  const [tab, setTab] = useState<TabKey>('sold');
  const m = { currency, privacy };
  const totalValue = holdings.reduce((n, h) => n + h.currentValue, 0);
  const holdingsView = <HoldingsTab holdings={openHoldings} totalValue={totalValue} onOpen={onOpen} {...m} />;

  if (printing) {
    return (
      <>
        {[{ label: 'Holdings', content: holdingsView }, ...lists].map((l) => (
          <div key={l.label} className={`${card} p-5`}>
            <h3 className="mb-3 text-[15px] font-semibold text-ink">{l.label}</h3>
            {l.content}
          </div>
        ))}
      </>
    );
  }

  const list = lists.find((l) => l.key === tab);
  const tabs: { key: TabKey; label: string; count?: number }[] = [
    ...lists.filter((l) => l.key === 'sold'),
    { ...TABS[0], count: openHoldings.length },
    ...lists.filter((l) => l.key !== 'sold'),
    ...TABS.slice(1),
  ];
  return (
    <div className={card}>
      <div className={`${chipRow} border-b border-line-soft p-3 sm:px-5`} role="tablist" aria-label="Portfolio details">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={chip(tab === t.key)}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 font-normal opacity-70">{t.count}</span>}
          </button>
        ))}
      </div>
      <div className="p-3 sm:p-5" role="tabpanel">
        {tab === 'holdings' && (
          <>
            {holdingsView}
            <Link to="/wealth" className={`${chip(false)} mt-3`}>Manage holdings in Wealth →</Link>
          </>
        )}
        {list?.content}
        {tab === 'realized' && <RealizedTab holdings={holdings} {...m} />}
        {tab === 'classes' && <ClassesTab holdings={holdings} {...m} />}
        {tab === 'stats' && <StatsTab holdings={holdings} {...m} />}
        {tab === 'benchmark' && <IndexCompare holdings={holdings} {...m} />}
      </div>
    </div>
  );
}
