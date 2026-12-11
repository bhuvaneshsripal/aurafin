import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isMarketOpen } from '../../utils/marketHours';
import { fmtPrice, pointTimeLabel, type Candle, type Market, type RangeKey } from '../../utils/stockDetail';
import { visibleInterval } from '../../utils/visibleInterval';

export const STOCK_UP = '#00b386';
export const STOCK_DOWN = '#eb5b3c';

const PAD_TOP = 34; // room for the value + time shown above the crosshair
const PAD_BOTTOM = 2;

/** Regular trading session, minutes after local midnight. NSE/BSE 9:15-15:30, US 9:30-16:00. */
const SESSION: Record<Market, [number, number]> = { IN: [9 * 60 + 15, 15 * 60 + 30], US: [9 * 60 + 30, 16 * 60] };

/** Start / end (ms) of the trading day that `ms` falls in, read in the exchange's own time zone. */
function sessionWindow(ms: number, market: Market, tz: string): [number, number] {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(ms)
      .map((p) => [p.type, p.value])
  );
  const sinceMidnight = ((Number(parts.hour) * 60 + Number(parts.minute)) * 60 + Number(parts.second)) * 1000;
  const dayStart = ms - sinceMidnight - (ms % 1000);
  const [open, close] = SESSION[market];
  return [dayStart + open * 60_000, dayStart + close * 60_000];
}

/** Is this exchange trading right now? NSE/BSE use the app's holiday-aware calendar; the US is
 *  checked by New York weekday + 9:30-16:00 (holidays are caught by the stale-data check below). */
function marketOpenNow(market: Market): boolean {
  if (market === 'IN') return isMarketOpen();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  );
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return false;
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  return mins >= SESSION.US[0] && mins < SESSION.US[1];
}

/** True while the market is open and (on 1D) the latest candle is fresh, re-checked every 30s. */
function useMarketLive(market: Market, lastTs: number | undefined, range: RangeKey): boolean {
  const calc = () => marketOpenNow(market) && (range !== '1D' || (lastTs !== undefined && Date.now() - lastTs < 30 * 60_000));
  const [live, setLive] = useState(calc);
  useEffect(() => {
    setLive(calc());
    return visibleInterval(() => setLive(calc()), 30_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, lastTs, range]);
  return live;
}

interface Props {
  points: Candle[];
  /** Dashed reference line: yesterday's close on 1D, the first price of the range otherwise. */
  baseline: number | null;
  range: RangeKey;
  market: Market;
  timezone: string;
  mode: 'line' | 'candle';
  height: number;
}

/** The price chart: a plain line (green when up over the range, orange-red when down) with a
 *  dashed reference line, or candles. Hover / drag shows a crosshair with the price and time. */
export default function StockChart({ points, baseline, range, market, timezone, mode, height }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const [labelW, setLabelW] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(200, el.clientWidth)));
    ro.observe(el);
    setWidth(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  // A new range / stock starts with no crosshair.
  useEffect(() => setHover(null), [range, points]);

  const geo = useMemo(() => {
    const n = points.length;
    const lows = mode === 'candle' ? points.map((p) => p[3]) : points.map((p) => p[4]);
    const highs = mode === 'candle' ? points.map((p) => p[2]) : points.map((p) => p[4]);
    let lo = Math.min(...lows);
    let hi = Math.max(...highs);
    if (baseline !== null) {
      lo = Math.min(lo, baseline);
      hi = Math.max(hi, baseline);
    }
    if (hi === lo) {
      hi += 1;
      lo -= 1;
    }
    const pad = (hi - lo) * 0.06;
    lo -= pad;
    hi += pad;
    const plotH = height - PAD_TOP - PAD_BOTTOM;
    // 1D: the x axis is the whole trading session (open -> close), so the line only reaches as far
    // as the clock has: it ends part-way across during the day and fills the full width at the close.
    // Other ranges spread the points evenly across the width, as before.
    const win = range === '1D' && n > 1 ? sessionWindow(points[n - 1][0], market, timezone) : null;
    const span = win ? win[1] - win[0] : 0;
    const x = (i: number) => {
      if (win) return Math.min(width, Math.max(0, ((points[i][0] - win[0]) / span) * width));
      return n <= 1 ? 0 : (i / (n - 1)) * width;
    };
    // Candle width follows the spacing of the candles on the axis.
    const step = win && n > 1 ? Math.max(1, points[1][0] - points[0][0]) : 0;
    const slot = win ? (step / span) * width : width / Math.max(1, n);
    const y = (v: number) => PAD_TOP + (1 - (v - lo) / (hi - lo)) * plotH;
    return { n, x, y, win, span, slot };
  }, [points, baseline, mode, width, height, range, market, timezone]);

  const first = baseline ?? points[0]?.[4] ?? 0;
  const last = points[points.length - 1]?.[4] ?? 0;
  const color = last >= first ? STOCK_UP : STOCK_DOWN;
  const live = useMarketLive(market, points[points.length - 1]?.[0], range);

  const linePath = useMemo(
    () => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${geo.x(i).toFixed(1)},${geo.y(p[4]).toFixed(1)}`).join(' '),
    [points, geo]
  );

  const onMove = (clientX: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || geo.n < 2) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    if (geo.win) {
      // Find the candle nearest the touched time; past the latest candle it stays on the latest.
      const t = geo.win[0] + ratio * geo.span;
      let best = 0;
      for (let i = 1; i < points.length; i++) if (Math.abs(points[i][0] - t) < Math.abs(points[best][0] - t)) best = i;
      setHover(best);
      return;
    }
    setHover(Math.round(ratio * (geo.n - 1)));
  };

  const hp = hover !== null ? points[hover] : null;
  const hx = hover !== null ? geo.x(hover) : 0;
  const alignRight = hx > width * 0.62;

  // Measure the readout so it can be kept fully inside the chart (the OHLC line is wide).
  useLayoutEffect(() => {
    if (labelRef.current) setLabelW(labelRef.current.offsetWidth);
  }, [hover, mode, hp?.[4]]);
  const rawLeft = alignRight ? hx - labelW - 6 : hx + 2;
  const labelLeft = Math.max(0, Math.min(rawLeft, width - labelW));

  return (
    <div
      ref={wrapRef}
      className="relative select-none"
      style={{ height, touchAction: 'pan-y' }}
      onPointerMove={(e) => onMove(e.clientX)}
      onPointerDown={(e) => onMove(e.clientX)}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={() => setHover(null)}
    >
      <svg width={width} height={height} className="block overflow-visible" role="img" aria-label="Price chart">
        {/* axis line along the bottom */}
        <line x1={0} x2={width} y1={height - 1} y2={height - 1} stroke="var(--color-line)" strokeWidth={1} />

        {baseline !== null && (
          <line
            x1={0}
            x2={width}
            y1={geo.y(baseline)}
            y2={geo.y(baseline)}
            stroke="var(--color-faint)"
            strokeOpacity={0.45}
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        )}

        {mode === 'line' ? (
          <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ) : (
          points.map((p, i) => {
            const up = p[4] >= p[1];
            const c = up ? STOCK_UP : STOCK_DOWN;
            const cx = geo.x(i);
            const bw = Math.max(1, Math.min(14, geo.slot * 0.62));
            const top = geo.y(Math.max(p[1], p[4]));
            const bot = geo.y(Math.min(p[1], p[4]));
            return (
              <g key={i}>
                <line x1={cx} x2={cx} y1={geo.y(p[2])} y2={geo.y(p[3])} stroke={c} strokeWidth={1} />
                <rect x={cx - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} fill={c} />
              </g>
            );
          })
        )}

        {/* Market live: a blinking dot at the end of the line (the latest price). */}
        {live && points.length > 1 && (
          <g className="live-dot" pointerEvents="none" aria-hidden>
            <circle className="live-dot-halo" cx={geo.x(points.length - 1)} cy={geo.y(last)} r={7} fill={color} />
            <circle className="live-dot-core" cx={geo.x(points.length - 1)} cy={geo.y(last)} r={3.5} fill={color} />
          </g>
        )}

        {hp && (
          <>
            <line x1={hx} x2={hx} y1={PAD_TOP - 8} y2={height - 1} stroke="var(--color-line)" strokeWidth={1.5} />
            {mode === 'line' && (
              <>
                <circle cx={hx} cy={geo.y(hp[4])} r={8} fill={color} fillOpacity={0.18} />
                <circle cx={hx} cy={geo.y(hp[4])} r={3.5} fill={color} />
              </>
            )}
          </>
        )}
      </svg>

      {hp && (
        <div
          ref={labelRef}
          className="pointer-events-none absolute top-0 whitespace-nowrap text-[13px] leading-5 text-ink-2"
          style={{ left: labelLeft }}
        >
          <span className="font-semibold text-ink font-numeric">{fmtPrice(hp[4], market)}</span>
          <span className="mx-1 text-faint">|</span>
          <span className="text-muted">{pointTimeLabel(hp[0], range, timezone)}</span>
          {mode === 'candle' && (
            <div className="text-[11px] text-muted font-numeric">
              O {hp[1].toFixed(2)} · H {hp[2].toFixed(2)} · L {hp[3].toFixed(2)} · C {hp[4].toFixed(2)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
