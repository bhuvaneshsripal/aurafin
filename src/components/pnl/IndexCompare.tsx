import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button, SegmentedControl } from '../ui';
import InfoTip from '../ui/InfoTip';
import { chart } from '../ui/chartTheme';
import type { HoldingPnl } from '../../utils/investmentPnl';
import { benchmarkHoldings, compareWithIndex } from '../../utils/performanceInsights';
import { fetchStockHistory, type Exchange, type Market, type RangeKey } from '../../utils/stockDetail';
import { maskAmount } from '../../utils/currency';
import { formatAxisAmount, hideNumber } from '../../utils/privateFormat';
import { formatDate } from '../../utils/date';

const INDICES = [
  ['^NSEI', 'Nifty 50'], ['^BSESN', 'Sensex'], ['^NSMIDCP', 'Nifty Next 50'], ['^CRSLDX', 'Nifty 500'],
  ['^NSEMDCP50', 'Midcap 50'], ['^NSEBANK', 'Bank Nifty'], ['^CNXIT', 'Nifty IT'],
] as const;

type Closes = [number, number][];
const dayOf = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);
// Kept for 15 minutes, so reopening the tab is instant.
const cache = new Map<string, { at: number; p: Promise<Closes> }>();
function load(symbol: string, market: Market, exchange: Exchange, range: RangeKey): Promise<Closes> {
  const key = `${symbol}|${exchange}|${range}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.p;
  const p = new Promise<Closes>((resolve, reject) => {
    // One slow symbol must not hold up the screen.
    const timer = window.setTimeout(() => reject(new Error('timeout')), 10_000);
    fetchStockHistory(symbol, market, exchange, range)
      .then((d) => resolve(d.points.map((x) => [x[0], x[4]])), reject)
      .finally(() => window.clearTimeout(timer));
  });
  cache.set(key, { at: Date.now(), p });
  p.catch(() => cache.delete(key));
  return p;
}
const growth = (value: number, invested: number) => (invested > 0 ? ((value - invested) / invested) * 100 : 0);
const pct = (v: number) => String(hideNumber(`${v > 0 ? '+' : ''}${v.toFixed(2)}%`));
const shortDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const tone = (v: number) => (v >= 0 ? 'text-positive' : 'text-negative');

/** Looks up the last close on or before a day. Dates are converted once, then binary searched. */
function priceLookup(closes: Closes) {
  const days = closes.map(([t]) => dayOf(t));
  return (d: string) => {
    let lo = 0, hi = days.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (days[mid] <= d) lo = mid + 1;
      else hi = mid;
    }
    return closes[Math.max(0, lo - 1)]?.[1] ?? 0;
  };
}

/** For holdings with no price history: a straight line between your own trade prices and today's price. */
function fromTrades(h: HoldingPnl, days: Closes): Closes {
  const points = [
    ...h.buyLots.filter((l) => l.qty > 0).map((l) => [l.date!, l.amount / l.qty] as const),
    ...h.sales.filter((x) => x.quantity > 0).map((x) => [x.date!, x.saleValue / x.quantity] as const),
    ...(h.remainingQty > 0 ? [[dayOf(Date.now()), h.currentValue / h.remainingQty] as const] : []),
  ].sort((a, b) => a[0].localeCompare(b[0]));
  return days.map(([t]) => {
    const day = dayOf(t);
    const next = points.findIndex(([d]) => d > day);
    if (next === 0) return [t, points[0][1]];
    if (next < 0) return [t, points[points.length - 1]?.[1] ?? 0];
    const [d0, p0] = points[next - 1];
    const [d1, p1] = points[next];
    const part = (Date.parse(day) - Date.parse(d0)) / (Date.parse(d1) - Date.parse(d0));
    return [t, p0 + (p1 - p0) * part];
  });
}

/** Value on each day of your shares and of the same cash flows put into the index. */
function timeline(items: { h: HoldingPnl; closes: Closes }[], index: Closes) {
  const flows = items.flatMap(({ h }) => [
    ...h.buyLots.map((l) => ({ date: l.date!, cash: l.amount })),
    ...h.sales.map((s) => ({ date: s.date!, cash: -s.saleValue })),
  ]);
  const first = flows.map((f) => f.date).sort()[0];
  // Prepared once, so the daily loop below only does cheap lookups.
  const indexOn = priceLookup(index);
  const bought = flows.map((f) => ({ ...f, units: f.cash / indexOn(f.date) }));
  const held = items.map(({ h, closes }) => {
    // Match the price history to today's real value, so splits or bonuses don't bend the line.
    const last = closes[closes.length - 1][1];
    const scale = h.remainingQty > 0 && h.currentValue > 0 ? h.currentValue / (h.remainingQty * last) : 1;
    return { h, scale, priceOn: priceLookup(closes) };
  });
  return index.filter(([t]) => dayOf(t) >= first).map(([t, level]) => {
    const day = dayOf(t);
    let invested = 0, proceeds = 0, units = 0, yours = 0;
    for (const f of bought) {
      if (f.date > day) continue;
      if (f.cash > 0) invested += f.cash;
      else proceeds -= f.cash;
      units += f.units;
    }
    for (const { h, scale, priceOn } of held) {
      let qty = 0;
      for (const l of h.buyLots) if (l.date! <= day) qty += l.qty;
      for (const s of h.sales) if (s.date! <= day) qty -= s.quantity;
      if (qty > 0) yours += qty * priceOn(day) * scale;
    }
    return { day, invested, yours: yours + proceeds, index: units * level + proceeds };
  });
}

export default function IndexCompare({ holdings, currency, privacy }: { holdings: HoldingPnl[]; currency: string; privacy: boolean }) {
  const eligible = useMemo(() => benchmarkHoldings(holdings), [holdings]);
  const firstBuy = useMemo(() => eligible.flatMap((h) => h.buyLots.map((l) => l.date!)).sort()[0], [eligible]);
  const age = firstBuy ? (Date.now() - new Date(firstBuy).getTime()) / 86400000 : 0;
  const range: RangeKey = age < 360 ? '1Y' : age < 1090 ? '3Y' : age < 1820 ? '5Y' : 'ALL';
  const supported = currency === 'INR' && !!firstBuy;

  const [data, setData] = useState<Record<string, Closes> | null>(null);
  const [stocks, setStocks] = useState<{ h: HoldingPnl; closes: Closes }[] | null>(null);
  const [done, setDone] = useState(false);
  const [picked, setPicked] = useState<string>('^NSEI');
  const [span, setSpan] = useState<'1M' | '3M' | '6M' | 'All'>('All');
  const [attempt, setAttempt] = useState(0);
  // Refetch price history only when the set of holdings changes, not on every live price tick.
  const key = eligible.map((h) => h.asset.symbol ?? h.asset.name).join('|');

  // Indices: show each one as soon as it arrives.
  useEffect(() => {
    if (!supported) return;
    let off = false;
    setData(null);
    setDone(false);
    Promise.allSettled(INDICES.map(([s]) => load(s, 'IN', 'NSE', range).then((v) => {
      if (!off && v.length) setData((d) => ({ ...d, [s]: v }));
    }))).then(() => !off && setDone(true));
    return () => {
      off = true;
    };
  }, [supported, range, attempt]);

  // Your stocks (only needed for the graph): start after the first index, six at a time.
  const ready = data !== null;
  useEffect(() => {
    if (!supported || !ready) return;
    let off = false;
    setStocks(null);
    const queue = eligible.filter((h) => h.asset.symbol && (h.asset.market ?? 'IN') === 'IN');
    const found: { h: HoldingPnl; closes: Closes }[] = [];
    const worker = async () => {
      for (let h = queue.shift(); h && !off; h = queue.shift()) {
        const raw = h.asset.symbol!;
        try {
          const closes = await load(raw.replace(/\.(NS|BO)$/i, ''), 'IN', /\.BO$/i.test(raw) ? 'BSE' : 'NSE', range);
          if (closes.length) found.push({ h, closes });
        } catch {
          // Leave this one out of the graph.
        }
      }
    };
    // Don't wait for the slowest stock: draw with what has arrived after 4 seconds, then complete it.
    const early = window.setTimeout(() => !off && setStocks([...found]), 4000);
    Promise.all(Array.from({ length: 6 }, worker)).then(() => {
      window.clearTimeout(early);
      if (!off) setStocks(found);
    });
    return () => {
      off = true;
      window.clearTimeout(early);
    };
  }, [supported, ready, key, range, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(
    () => INDICES.flatMap(([symbol, name]) => {
      const r = data?.[symbol] && compareWithIndex(eligible, data[symbol]);
      return r ? [{ symbol, name, ...r }] : [];
    }),
    [data, eligible],
  );
  const current = rows.find((r) => r.symbol === picked) ?? rows[0];
  // The graph is redrawn after the tapped button has already updated, so taps respond at once.
  const graphSymbol = useDeferredValue(current?.symbol);
  const graphSpan = useDeferredValue(span);
  const graphHoldings = useDeferredValue(eligible);
  // The full history is worked out only when the data changes, not on every 1M / 3M / 6M tap.
  const all = useMemo(() => {
    const index = graphSymbol ? data?.[graphSymbol] : undefined;
    if (!index || !stocks) return [];
    const real = new Map(stocks.map((x) => [x.h.asset.id, x.closes]));
    // Every compared holding is in the graph, so it ends at the same profit as the numbers above it.
    return timeline(graphHoldings.map((h) => ({ h, closes: real.get(h.asset.id) ?? fromTrades(h, index) })), index);
  }, [graphSymbol, stocks, data, graphHoldings]);
  const series = useMemo(() => {
    const days = { '1M': 30, '3M': 91, '6M': 182, All: 0 }[graphSpan];
    const from = days ? dayOf(Date.now() - days * 86400000) : '';
    return all.filter((p) => p.day >= from).map((p) => ({ day: p.day, yours: p.yours - p.invested, index: p.index - p.invested }));
  }, [all, graphSpan]);

  const empty = (text: string, retry = false) => (
    <div className="py-8 text-center text-[13px] text-muted">
      <p className="mb-3">{text}</p>
      {retry && <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
    </div>
  );
  if (!supported) return empty('Comparison needs rupee stocks, ETFs or equity funds with dated buys.');
  if (!current && !done) return empty('Loading index history…');
  if (!current) return empty('Couldn’t load index history back to your first buy.', true);

  const money = (v: number) => maskAmount(v, currency, privacy);
  const signed = (v: number) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`;
  const myProfit = current.yours - current.invested;
  const indexProfit = current.index - current.invested;
  const diff = myProfit - indexProfit;
  const board = [
    { symbol: 'you', name: 'My portfolio', profit: myProfit },
    ...rows.map((r) => ({ symbol: r.symbol, name: r.name, profit: r.index - r.invested })),
  ].sort((a, b) => b.profit - a.profit);
  const max = Math.max(...board.map((b) => Math.abs(b.profit)), 1);
  const beaten = board.filter((b) => b.symbol !== 'you' && myProfit >= b.profit).length;
  const estimated = stocks ? eligible.length - stocks.length : 0;
  const left = holdings.length - eligible.length;
  const word = (v: number) => (v >= 0 ? 'profit' : 'loss');
  const cards = [
    { label: `My ${word(myProfit)}`, value: signed(myProfit), sub: pct(growth(current.yours, current.invested)), v: myProfit },
    { label: `${current.name} ${word(indexProfit)}`, value: signed(indexProfit), sub: pct(growth(current.index, current.invested)), v: indexProfit },
    { label: diff >= 0 ? 'I earned more by' : 'I earned less by', value: money(Math.abs(diff)), sub: `Beating ${beaten} of ${rows.length} indices`, v: diff },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        <h4 className="text-[14px] font-semibold text-ink">My profit and loss vs {current.name}</h4>
        <InfoTip label="How this comparison works" size={16}>
          Index profit means: what you would have made if every buy and sale had gone into the index, with the same rupees on the same days. So it stays fair whenever you invest or sell. Percentages are profit or loss divided by total money put in. Dividends are not counted. {range !== '1Y' && 'Older history uses weekly or monthly prices. '}{left > 0 && `${left} holdings are left out (not equity, or missing a date or price). `}
        </InfoTip>
      </div>

      <dl className="grid gap-2.5 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-line bg-surface p-3">
            <dt className="text-[12px] text-muted">{c.label}</dt>
            <dd className={`font-numeric text-[20px] font-semibold ${tone(c.v)}`}>{c.value}</dd>
            <dd className="text-[11.5px] text-muted">{c.sub}</dd>
          </div>
        ))}
      </dl>

      <div className="flex justify-end">
        <SegmentedControl value={span} onChange={(v) => setSpan(v as typeof span)} items={(['1M', '3M', '6M', 'All'] as const).map((v) => ({ key: v, label: v }))} />
      </div>
      {/* Same height while loading, so the list below doesn't move under your finger. */}
      {!stocks || series.length < 2 ? (
        <div className="flex h-72 items-center justify-center">
          {empty(!stocks || !all.length ? 'Building your graph…' : 'Not enough price history for a graph in this period.')}
        </div>
      ) : (
        <>
          <p className="flex gap-4 text-[12px] text-muted">
            <span><b style={{ color: chart.primary }}>━</b> My profit / loss</span>
            <span><b style={{ color: chart.warning }}>━</b> {current.name} profit / loss</span>
          </p>
          {estimated > 0 && (
            <p className="text-[11.5px] text-muted">
              {estimated} of {eligible.length} holdings have no price history right now, so their path is estimated from your trade prices.
            </p>
          )}
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="day" tickFormatter={shortDay} tick={chart.tick} tickLine={false} axisLine={false} minTickGap={32} />
                <YAxis width={48} domain={['auto', 'auto']} tick={chart.tick} tickLine={false} axisLine={false}
                  tickFormatter={(v: number) => `${v < 0 ? '−' : ''}${formatAxisAmount(Math.abs(v))}`} />
                <Tooltip {...chart.tooltip} labelFormatter={(d) => formatDate(String(d))} formatter={(v) => signed(Number(v))} />
                <ReferenceLine y={0} stroke={chart.axis} />
                <Area type="monotone" name="My profit / loss" dataKey="yours" stroke={chart.primary} strokeWidth={2} fill={chart.primarySoft} dot={false} isAnimationActive={false} />
                <Line type="monotone" name={`${current.name} profit / loss`} dataKey="index" stroke={chart.warning} strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      <div className="space-y-1" role="group" aria-label="Choose an index to compare">
        <p className="px-3 text-[12px] text-muted">Profit / loss with the same money. Tap an index to compare.</p>
        {board.map((b) => (
          <button key={b.symbol} type="button" disabled={b.symbol === 'you'} aria-pressed={b.symbol === current.symbol}
            onClick={() => setPicked(b.symbol)}
            className={`grid w-full grid-cols-[7.5rem_1fr_6rem] sm:grid-cols-[9rem_1fr_7rem] items-center gap-3 rounded-lg border px-3 py-2 text-left text-[13px] ${b.symbol === current.symbol ? 'border-positive' : 'border-transparent'} ${b.symbol === 'you' ? 'bg-line-soft font-semibold' : 'hover:bg-line-soft active:bg-line-soft'}`}>
            <span className="truncate text-ink">{b.name}</span>
            <span className="h-2 overflow-hidden rounded-full bg-line-soft">
              <span className="block h-full rounded-full" style={{ width: `${privacy ? 0 : (Math.abs(b.profit) / max) * 100}%`, background: b.profit >= 0 ? chart.positive : chart.negative }} />
            </span>
            <span className={`text-right font-numeric ${tone(b.profit)}`}>{signed(b.profit)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
