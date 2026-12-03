import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '../ui';
import {
  fetchStockHistory,
  type Exchange,
  type Market,
  type RangeKey,
  type StockHistory,
} from '../../utils/stockDetail';
import { REFRESH_PRICES_EVENT } from '../../utils/refreshPrices';
import { visibleInterval } from '../../utils/visibleInterval';

/** The ranges offered under the chart (the full set lives on the stock page). */
const RANGES: { key: RangeKey; label: string }[] = [
  { key: '1D', label: '1D' },
  { key: '1M', label: '1M' },
  { key: '1Y', label: '1Y' },
];
const W = 300;
const H = 84;
const PAD = 4;

/**
 * A small price line for one stock with 1D / 1M / 1Y buttons: the same price history the stock page charts,
 * drawn without axes. It shows the stock's own price (public market data), not your holding's value, so it
 * stays visible when the privacy eye is closed.
 */
export default function MiniPriceChart({
  symbol,
  market,
  exchange,
  className,
}: {
  symbol: string;
  market: Market;
  exchange: Exchange;
  className?: string;
}) {
  const [range, setRange] = useState<RangeKey>('1D');
  const [history, setHistory] = useState<StockHistory | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const ticket = useRef(0);
  const gradId = useId().replace(/:/g, '');

  const load = useCallback(
    async (quiet: boolean) => {
      const mine = ++ticket.current;
      if (!quiet) setState('loading');
      try {
        const h = await fetchStockHistory(symbol, market, exchange, range);
        if (mine !== ticket.current) return;
        setHistory(h);
        setState('ready');
      } catch {
        // A quiet background refresh that fails keeps the line already on screen.
        if (mine === ticket.current) setState((s) => (quiet && s === 'ready' ? s : 'failed'));
      }
    },
    [symbol, market, exchange, range]
  );

  useEffect(() => {
    void load(false);
    const onRefresh = () => void load(true);
    window.addEventListener(REFRESH_PRICES_EVENT, onRefresh);
    const stop = range === '1D' ? visibleInterval(() => void load(true), 60_000) : undefined;
    return () => {
      ticket.current++; // a late answer for the old range must not draw
      window.removeEventListener(REFRESH_PRICES_EVENT, onRefresh);
      stop?.();
    };
  }, [load, range]);

  // A different stock starts from the 1D view.
  useEffect(() => {
    setRange('1D');
    setHistory(null);
  }, [symbol, market, exchange]);

  const chart = useMemo(() => {
    const closes = (history?.points ?? []).map((p) => p[4]).filter((v) => Number.isFinite(v));
    if (closes.length < 2) return null;
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const span = max - min || 1;
    const step = (W - PAD * 2) / (closes.length - 1);
    const xy = closes.map((v, i) => [PAD + i * step, PAD + (1 - (v - min) / span) * (H - PAD * 2)] as const);
    const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const area = `${line} L${xy[xy.length - 1][0].toFixed(1)} ${H} L${xy[0][0].toFixed(1)} ${H} Z`;
    // Today is measured from yesterday's close; longer ranges from the first point.
    const base = range === '1D' && history?.previousClose ? history.previousClose : closes[0];
    const last = closes[closes.length - 1];
    return { line, area, pct: base ? ((last - base) / base) * 100 : 0 };
  }, [history, range]);

  const up = (chart?.pct ?? 0) >= 0;
  return (
    <div className={cn('rounded-2xl border border-line bg-surface p-4', className)}>
      <div className="relative" style={{ height: H }}>
        {state === 'failed' && !chart ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-muted">
            <span>Couldn’t load the chart.</span>
            <button type="button" onClick={() => void load(false)} className="font-medium text-ink underline underline-offset-2">
              Try again
            </button>
          </div>
        ) : chart ? (
          <svg
            key={`${symbol}-${range}`}
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`${symbol} price, ${range}: ${up ? 'up' : 'down'} ${Math.abs(chart.pct).toFixed(2)}%`}
            className={cn('mini-chart-reveal h-full w-full', up ? 'text-emerald-600' : 'text-red-500', state === 'loading' && 'opacity-50')}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={chart.area} fill={`url(#${gradId})`} />
            <path d={chart.line} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : (
          <div className="mini-chart-loading relative h-full w-full overflow-hidden rounded-xl" role="status" aria-label="Loading chart">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className="absolute inset-0 h-full w-full text-emerald-600">
              <line x1="0" y1={H * 0.25} x2={W} y2={H * 0.25} className="mini-chart-grid" />
              <line x1="0" y1={H * 0.5} x2={W} y2={H * 0.5} className="mini-chart-grid" />
              <line x1="0" y1={H * 0.75} x2={W} y2={H * 0.75} className="mini-chart-grid" />
            </svg>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className="mini-chart-draw absolute inset-0 h-full w-full text-emerald-600">
              <path
                d="M4 60 C 30 54, 45 34, 70 42 S 110 66, 140 46 S 185 18, 215 32 S 265 52, 296 22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Chart range" className="flex items-center gap-1.5">
          {RANGES.map((r) => {
            const on = r.key === range;
            return (
              <button
                key={r.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setRange(r.key)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                  on ? 'bg-ink text-surface' : 'border border-line text-ink-2 hover:bg-surface-hover'
                )}
              >
                {r.label}
              </button>
            );
          })}
        </div>
        {chart && (
          <span className={cn('text-xs font-semibold font-numeric', up ? 'text-emerald-600' : 'text-red-500')}>
            {up ? '+' : '−'}
            {Math.abs(chart.pct).toFixed(2)}%
          </span>
        )}
      </div>
    </div>
  );
}
