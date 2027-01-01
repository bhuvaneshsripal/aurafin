import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useHideBottomNav } from '../../hooks/useHideBottomNav';
import { isMarketOpen } from '../../utils/marketHours';
import { fmtPrice, pointTimeLabel, SESSION, sessionWindow, type Candle, type Market, type RangeKey } from '../../utils/stockDetail';
import { visibleInterval } from '../../utils/visibleInterval';

export const STOCK_UP = '#00b386';
export const STOCK_DOWN = '#eb5b3c';

const PAD_TOP = 34; // room for the value + time shown above the crosshair
const PAD_BOTTOM = 2;
const MIN_VISIBLE = 10; // most zoomed-in view, in candles

/** The visible slice of the full chart, as fractions of its width (0..1). */
type View = { a: number; b: number };
const FULL: View = { a: 0, b: 1 };

function clampView(a: number, span: number, minSpan: number): View {
  const s = Math.min(1, Math.max(minSpan, span));
  const start = Math.min(1 - s, Math.max(0, a));
  return { a: start, b: start + s };
}

/** Zoom by `factor` (below 1 = zoom in), keeping the spot at `ratio` (0..1 across the chart) still. */
function zoomView(v: View, factor: number, ratio: number, minSpan: number): View {
  const span = v.b - v.a;
  const next = Math.min(1, Math.max(minSpan, span * factor));
  return clampView(v.a + ratio * span - ratio * next, next, minSpan);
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
export default function StockChart({ points, baseline, range, market, timezone, mode, height: baseHeight }: Props) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState<View>(FULL);
  const [expanded, setExpanded] = useState(false);
  const [winH, setWinH] = useState(() => window.innerHeight);
  const pointers = useRef(new Map<number, number>()); // pointer id -> x
  const drag = useRef<{ x: number; view: View } | null>(null);
  const pinch = useRef<number | null>(null); // last distance between two fingers
  useHideBottomNav(expanded);
  const height = expanded ? Math.max(240, winH - 150) : baseHeight;
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const [labelW, setLabelW] = useState(0);

  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(200, el.clientWidth)));
    ro.observe(el);
    setWidth(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, [el]);

  // A new range / stock starts with no crosshair.
  useEffect(() => setHover(null), [range, points]);
  // Zoom is kept through live price updates and reset only for a new range or market.
  useEffect(() => setView(FULL), [range, market, points[0]?.[0]]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setExpanded(false);
    const onResize = () => setWinH(window.innerHeight);
    onResize();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [expanded]);

  // 1D: the x axis is the whole trading session (open -> close), so the line only reaches as far
  // as the clock has. Other ranges spread the points evenly across the width.
  const axis = useMemo(() => {
    const n = points.length;
    const win = range === '1D' && n > 1 ? sessionWindow(points[n - 1][0], market, timezone) : null;
    const span = win ? win[1] - win[0] : 0;
    const u = points.map((p, i) => (win ? Math.min(1, Math.max(0, (p[0] - win[0]) / span)) : n <= 1 ? 0 : i / (n - 1)));
    const step = win && n > 1 ? Math.max(1, points[1][0] - points[0][0]) : 0;
    const slotU = win ? step / span : 1 / Math.max(1, n);
    return { n, win, span, u, slotU, minSpan: Math.min(1, MIN_VISIBLE * slotU) };
  }, [points, range, market, timezone]);

  const zoomed = view.b - view.a < 0.999;

  const geo = useMemo(() => {
    const size = view.b - view.a;
    const visible: number[] = [];
    axis.u.forEach((u, i) => {
      if (u >= view.a - axis.slotU && u <= view.b + axis.slotU) visible.push(i);
    });
    // The price scale fits only what is on screen, so zooming in makes the candles taller too.
    const idx = visible.length ? visible : points.map((_, i) => i);
    let hiAt = idx[0];
    let loAt = idx[0];
    const hiOf = (i: number) => points[i][mode === 'candle' ? 2 : 4];
    const loOf = (i: number) => points[i][mode === 'candle' ? 3 : 4];
    for (const i of idx) {
      if (hiOf(i) > hiOf(hiAt)) hiAt = i;
      if (loOf(i) < loOf(loAt)) loAt = i;
    }
    const high = hiOf(hiAt);
    const low = loOf(loAt);
    let lo = low;
    let hi = high;
    if (baseline !== null && !zoomed) {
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
    const x = (i: number) => ((axis.u[i] - view.a) / size) * width;
    const slot = (axis.slotU / size) * width;
    const y = (v: number) => PAD_TOP + (1 - (v - lo) / (hi - lo)) * plotH;
    return { n: axis.n, x, y, slot, visible, hiAt, loAt, high, low, lo, hi };
  }, [points, axis, view, zoomed, baseline, mode, width, height]);

  const first = baseline ?? points[0]?.[4] ?? 0;
  const last = points[points.length - 1]?.[4] ?? 0;
  const color = last >= first ? STOCK_UP : STOCK_DOWN;
  const live = useMarketLive(market, points[points.length - 1]?.[0], range);

  const linePath = useMemo(
    () => geo.visible.map((i, k) => `${k === 0 ? 'M' : 'L'}${geo.x(i).toFixed(1)},${geo.y(points[i][4]).toFixed(1)}`).join(' '),
    [points, geo]
  );

  const ratioAt = (clientX: number) => {
    const rect = el?.getBoundingClientRect();
    return rect ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0.5;
  };

  const onMove = (clientX: number) => {
    if (geo.n < 2) return;
    // Nearest candle to the pointer.
    const t = view.a + ratioAt(clientX) * (view.b - view.a);
    let best = 0;
    for (let i = 1; i < axis.u.length; i++) if (Math.abs(axis.u[i] - t) < Math.abs(axis.u[best] - t)) best = i;
    setHover(best);
  };

  // Mouse wheel / trackpad pinch zooms the chart, never the page. Sideways scroll moves along it.
  // (A native listener, because React's wheel listener can't block the browser's own zoom.)
  useEffect(() => {
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        setView((v) => clampView(v.a + (e.deltaX / rect.width) * (v.b - v.a), v.b - v.a, axis.minSpan));
        return;
      }
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      const factor = Math.exp(Math.max(-60, Math.min(60, delta)) * (e.ctrlKey ? 0.012 : 0.004));
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      setView((v) => zoomView(v, factor, ratio, axis.minSpan));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [el, axis.minSpan]);

  const onDown = (e: ReactPointerEvent) => {
    pointers.current.set(e.pointerId, e.clientX);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = pointers.current.size === 1 ? { x: e.clientX, view } : null;
    pinch.current = null;
    onMove(e.clientX);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, e.clientX);
    if (pointers.current.size === 2) {
      const [p, q] = [...pointers.current.values()];
      const dist = Math.max(20, Math.abs(p - q));
      const last = pinch.current;
      pinch.current = dist;
      setHover(null);
      if (last) setView((v) => zoomView(v, last / dist, ratioAt((p + q) / 2), axis.minSpan));
      return;
    }
    const d = drag.current;
    if (d && zoomed && Math.abs(e.clientX - d.x) > 4) {
      const size = d.view.b - d.view.a;
      setHover(null);
      setView(clampView(d.view.a - ((e.clientX - d.x) / width) * size, size, axis.minSpan));
      return;
    }
    onMove(e.clientX);
  };

  const onUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    drag.current = null;
    pinch.current = null;
  };

  const zoomBy = (factor: number) => setView((v) => zoomView(v, factor, 0.5, axis.minSpan));

  const hp = hover !== null ? points[hover] : null;
  const hx = hover !== null ? geo.x(hover) : 0;
  const alignRight = hx > width * 0.62;

  // Measure the readout so it can be kept fully inside the chart (the OHLC line is wide).
  useLayoutEffect(() => {
    if (labelRef.current) setLabelW(labelRef.current.offsetWidth);
  }, [hover, mode, hp?.[4]]);
  const rawLeft = alignRight ? hx - labelW - 6 : hx + 2;
  const labelLeft = Math.max(0, Math.min(rawLeft, width - labelW));

  const toolBtn =
    'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:bg-surface-hover hover:text-ink disabled:opacity-40 disabled:pointer-events-none';
  const tools: [string, typeof ZoomIn, () => void, boolean][] = [
    ['Zoom out', ZoomOut, () => zoomBy(1.6), !zoomed],
    ['Zoom in', ZoomIn, () => zoomBy(1 / 1.6), view.b - view.a <= axis.minSpan + 1e-6],
    ['Reset zoom', RotateCcw, () => setView(FULL), !zoomed],
    [expanded ? 'Close full screen' : 'Full screen', expanded ? Minimize2 : Maximize2, () => setExpanded((x) => !x), false],
  ];
  const clipId = expanded ? 'stock-plot-full' : 'stock-plot';
  const lastX = points.length ? geo.x(points.length - 1) : 0;

  const chart = (
    <div>
    <div
      ref={setEl}
      className={`relative select-none ${zoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
      style={{ height, touchAction: zoomed || expanded ? 'none' : 'pan-y' }}
      onPointerMove={onPointerMove}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={(e) => {
        onUp(e);
        setHover(null);
      }}
      onDoubleClick={() => setView(FULL)}
    >
      <svg width={width} height={height} className="block overflow-visible" role="img" aria-label="Price chart">
        <clipPath id={clipId}>
          <rect x={zoomed ? 0 : -10} y={0} width={width + (zoomed ? 0 : 20)} height={height} />
        </clipPath>
        {/* axis line along the bottom */}
        <line x1={0} x2={width} y1={height - 1} y2={height - 1} stroke="var(--color-line)" strokeWidth={1} />

        {baseline !== null && baseline >= geo.lo && baseline <= geo.hi && (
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

        <g clipPath={`url(#${clipId})`}>
        {mode === 'line' ? (
          <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ) : (
          geo.visible.map((i) => {
            const p = points[i];
            const up = p[4] >= p[1];
            const c = up ? STOCK_UP : STOCK_DOWN;
            const cx = geo.x(i);
            const bw = Math.max(1, Math.min(40, geo.slot * 0.62));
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
        </g>

        {/* Highest and lowest price on screen. */}
        {([['H', geo.hiAt, geo.high, -5], ['L', geo.loAt, geo.low, 13]] as const).map(([tag, i, v, dy]) => (
          <text
            key={tag}
            x={Math.min(width - 2, Math.max(2, geo.x(i)))}
            y={geo.y(v) + dy}
            textAnchor={geo.x(i) > width / 2 ? 'end' : 'start'}
            className="font-numeric"
            fontSize={11}
            fill="var(--color-faint)"
            pointerEvents="none"
          >
            {tag} {fmtPrice(v, market)}
          </text>
        ))}

        {/* Market live: a blinking dot at the end of the line (the latest price). */}
        {live && points.length > 1 && lastX >= 0 && lastX <= width && (
          <g className="live-dot" pointerEvents="none" aria-hidden>
            <circle className="live-dot-halo" cx={geo.x(points.length - 1)} cy={geo.y(last)} r={7} fill={color} />
            <circle className="live-dot-core" cx={geo.x(points.length - 1)} cy={geo.y(last)} r={3.5} fill={color} />
          </g>
        )}

        {hp && (
          <>
            <line x1={0} x2={width} y1={geo.y(hp[4])} y2={geo.y(hp[4])} stroke="var(--color-faint)" strokeOpacity={0.5} strokeDasharray="2 3" />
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

    <div className="mt-2 flex items-center justify-end gap-1.5">
      {tools.map(([label, Icon, run, off]) => (
        <button key={label} type="button" onClick={run} disabled={off} aria-label={label} title={label} className={toolBtn}>
          <Icon size={16} />
        </button>
      ))}
    </div>
    </div>
  );

  if (!expanded) return chart;
  return (
    <>
      {/* keeps the page from jumping while the chart is full screen */}
      <div style={{ height: baseHeight + 44 }} />
      {createPortal(
        <div role="dialog" aria-modal="true" aria-label="Price chart, full screen" className="fixed inset-0 z-[80] flex flex-col justify-center bg-surface px-4 py-6">
          {chart}
        </div>,
        document.body
      )}
    </>
  );
}
