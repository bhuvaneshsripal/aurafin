import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useHideBottomNav } from '../../hooks/useHideBottomNav';
import { isMarketOpen } from '../../utils/marketHours';
import { fmtPrice, pointTimeLabel, RANGE_KEYS, RANGE_LABEL, SESSION, sessionWindow, type Candle, type Market, type RangeKey } from '../../utils/stockDetail';
import { visibleInterval } from '../../utils/visibleInterval';

export const STOCK_UP = '#00b386';
export const STOCK_DOWN = '#eb5b3c';

const PAD_TOP = 34; // room for the value + time shown above the crosshair
const PAD_BOTTOM = 2;
const MIN_VISIBLE = 10; // most zoomed-in view, in candles
const AXIS_W = 58; // full screen: price scale on the right
const AXIS_H = 20; // full screen: time scale along the bottom
const MA_PERIOD = 20;
const MA_COLOR = '#f59e0b';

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
  /** Used by the full screen view: its title, price line, range buttons and line / candle switch. */
  title: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  onRangeChange: (range: RangeKey) => void;
  onModeChange: (mode: 'line' | 'candle') => void;
}

/** The price chart: a plain line (green when up over the range, orange-red when down) with a
 *  dashed reference line, or candles. Hover / drag shows a crosshair with the price and time. */
export default function StockChart({ points, baseline, range, market, timezone, mode, height: baseHeight, title, price, change, changePct, onRangeChange, onModeChange }: Props) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState<View>(FULL);
  const [expanded, setExpanded] = useState(false);
  const [win, setWin] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [showVolume, setShowVolume] = useState(true);
  const [showMa, setShowMa] = useState(false);
  const pointers = useRef(new Map<number, number>()); // pointer id -> position along the time axis
  const drag = useRef<{ x: number; view: View } | null>(null);
  const pinch = useRef<number | null>(null); // last distance between two fingers
  useHideBottomNav(expanded);
  // A phone held upright gets the full screen view turned on its side (works on iPhone too, and
  // doesn't depend on the installed app being allowed to rotate).
  const rotated = expanded && win.h > win.w && win.w < 640;
  const [box, setBox] = useState({ w: 600, h: 0 });
  const height = expanded ? Math.max(160, box.h) : baseHeight;
  const axisW = expanded ? AXIS_W : 0;
  const padBottom = expanded ? AXIS_H : PAD_BOTTOM;
  const width = Math.max(200, box.w - axisW); // the plot, without the price scale
  const [hover, setHover] = useState<number | null>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const [labelW, setLabelW] = useState(0);

  useEffect(() => {
    if (!el) return;
    // clientWidth / clientHeight ignore the rotation, so they are right in both views.
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [el]);

  // A new range / stock starts with no crosshair.
  useEffect(() => setHover(null), [range, points]);
  // Zoom is kept through live price updates and reset only for a new range or market.
  useEffect(() => setView(FULL), [range, market, points[0]?.[0]]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setExpanded(false);
    const onResize = () => setWin({ w: window.innerWidth, h: window.innerHeight });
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
    const plotH = height - PAD_TOP - padBottom;
    const x = (i: number) => ((axis.u[i] - view.a) / size) * width;
    const slot = (axis.slotU / size) * width;
    const y = (v: number) => PAD_TOP + (1 - (v - lo) / (hi - lo)) * plotH;
    return { n: axis.n, x, y, slot, visible, hiAt, loAt, high, low, lo, hi };
  }, [points, axis, view, zoomed, baseline, mode, width, height, padBottom]);

  const first = baseline ?? points[0]?.[4] ?? 0;
  const last = points[points.length - 1]?.[4] ?? 0;
  const color = last >= first ? STOCK_UP : STOCK_DOWN;
  const live = useMarketLive(market, points[points.length - 1]?.[0], range);

  const linePath = useMemo(
    () => geo.visible.map((i, k) => `${k === 0 ? 'M' : 'L'}${geo.x(i).toFixed(1)},${geo.y(points[i][4]).toFixed(1)}`).join(' '),
    [points, geo]
  );

  // Average of the last MA_PERIOD closes, drawn over the chart.
  const maPath = useMemo(() => {
    if (!expanded || !showMa) return '';
    const parts: string[] = [];
    for (const i of geo.visible) {
      if (i < MA_PERIOD - 1) continue;
      let sum = 0;
      for (let k = i - MA_PERIOD + 1; k <= i; k++) sum += points[k][4];
      parts.push(`${parts.length ? 'L' : 'M'}${geo.x(i).toFixed(1)},${geo.y(sum / MA_PERIOD).toFixed(1)}`);
    }
    return parts.join(' ');
  }, [expanded, showMa, geo, points]);

  const maxVolume = geo.visible.reduce((m, i) => Math.max(m, points[i][5] || 0), 0);

  // When turned on its side, the chart's left-to-right runs down the screen.
  const along = (e: { clientX: number; clientY: number }) => (rotated ? e.clientY : e.clientX);
  const ratioAt = (pos: number) => {
    const rect = el?.getBoundingClientRect();
    if (!rect) return 0.5;
    const start = rotated ? rect.top : rect.left;
    const size = ((rotated ? rect.height : rect.width) * width) / (width + axisW);
    return Math.min(1, Math.max(0, (pos - start) / size));
  };

  const onMove = (pos: number) => {
    if (geo.n < 2) return;
    // Nearest candle to the pointer.
    const t = view.a + ratioAt(pos) * (view.b - view.a);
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
    pointers.current.set(e.pointerId, along(e));
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = pointers.current.size === 1 ? { x: along(e), view } : null;
    pinch.current = null;
    onMove(along(e));
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, along(e));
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
    if (d && zoomed && Math.abs(along(e) - d.x) > 4) {
      const size = d.view.b - d.view.a;
      setHover(null);
      setView(clampView(d.view.a - ((along(e) - d.x) / width) * size, size, axis.minSpan));
      return;
    }
    onMove(along(e));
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

  const plot = (
    <div
      ref={setEl}
      className={`relative select-none ${expanded ? 'min-h-0 flex-1 overflow-hidden' : ''} ${zoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
      style={{ height: expanded ? undefined : height, touchAction: zoomed || expanded ? 'none' : 'pan-y' }}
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
      <svg width={width + axisW} height={height} className="block overflow-visible" role="img" aria-label="Price chart">
        <clipPath id={clipId}>
          <rect x={zoomed ? 0 : -10} y={0} width={width + (zoomed ? 0 : 20)} height={height} />
        </clipPath>
        {/* axis line along the bottom */}
        <line x1={0} x2={width} y1={height - padBottom + 1} y2={height - padBottom + 1} stroke="var(--color-line)" strokeWidth={1} />

        {expanded && (
          <g className="font-numeric" fontSize={10} fill="var(--color-faint)" pointerEvents="none">
            {/* price scale */}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const v = geo.lo + (geo.hi - geo.lo) * f;
              return (
                <g key={f}>
                  <line x1={0} x2={width} y1={geo.y(v)} y2={geo.y(v)} stroke="var(--color-line)" strokeOpacity={0.6} />
                  <text x={width + 6} y={geo.y(v) + 3}>{v.toFixed(2)}</text>
                </g>
              );
            })}
            {/* time scale */}
            {[0.1, 0.37, 0.63, 0.9].map((f) => {
              const t = view.a + f * (view.b - view.a);
              let ts: number;
              if (axis.win) ts = axis.win[0] + t * axis.span;
              else ts = points[Math.round(t * (points.length - 1))]?.[0] ?? 0;
              const o: Intl.DateTimeFormatOptions =
                range === '1D'
                  ? { hour: 'numeric', minute: '2-digit', hour12: true }
                  : range === '1W' || range === '1M' || range === '3M' || range === '6M'
                    ? { day: '2-digit', month: 'short' }
                    : { month: 'short', year: '2-digit' };
              return (
                <text key={f} x={f * width} y={height - 5} textAnchor="middle">
                  {new Intl.DateTimeFormat('en-IN', { timeZone: timezone, ...o }).format(ts)}
                </text>
              );
            })}
          </g>
        )}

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
        {expanded &&
          showVolume &&
          maxVolume > 0 &&
          geo.visible.map((i) => {
            const h = ((points[i][5] || 0) / maxVolume) * (height - PAD_TOP - padBottom) * 0.18;
            const bw = Math.max(1, Math.min(40, geo.slot * 0.62));
            return (
              <rect
                key={`v${i}`}
                x={geo.x(i) - bw / 2}
                y={height - padBottom - h}
                width={bw}
                height={h}
                fill={points[i][4] >= points[i][1] ? STOCK_UP : STOCK_DOWN}
                fillOpacity={0.3}
              />
            );
          })}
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
        {maPath && <path d={maPath} fill="none" stroke={MA_COLOR} strokeWidth={1.5} strokeLinejoin="round" />}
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
            <line x1={hx} x2={hx} y1={PAD_TOP - 8} y2={height - padBottom} stroke="var(--color-line)" strokeWidth={1.5} />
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
          {(mode === 'candle' || expanded) && (
            <div className="text-[11px] text-muted font-numeric">
              O {hp[1].toFixed(2)} · H {hp[2].toFixed(2)} · L {hp[3].toFixed(2)} · C {hp[4].toFixed(2)}
              {expanded && hp[5] > 0 && ` · Vol ${new Intl.NumberFormat(market === 'IN' ? 'en-IN' : 'en-US', { notation: 'compact' }).format(hp[5])}`}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const toolButtons = tools.map(([label, Icon, run, off]) => (
    <button key={label} type="button" onClick={run} disabled={off} aria-label={label} title={label} className={toolBtn}>
      <Icon size={16} />
    </button>
  ));

  if (!expanded)
    return (
      <div>
        {plot}
        <div className="mt-2 flex items-center justify-end gap-1.5">{toolButtons}</div>
      </div>
    );

  const chip = (label: string, on: boolean, run: () => void) => (
    <button
      key={label}
      type="button"
      onClick={run}
      aria-pressed={on}
      className={`h-8 shrink-0 rounded-lg border px-2.5 text-[12px] font-semibold ${
        on ? 'border-slate-400 bg-slate-100 text-ink dark:border-slate-500 dark:bg-slate-800' : 'border-line bg-surface text-muted'
      }`}
    >
      {label}
    </button>
  );
  return (
    <>
      {/* keeps the page from jumping while the chart is full screen */}
      <div style={{ height: baseHeight + 44 }} />
      {createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Price chart, full screen"
          className="fixed z-[80] flex flex-col gap-2 bg-surface py-2"
          style={{
            top: 0,
            left: rotated ? win.w : 0,
            width: rotated ? win.h : win.w,
            height: rotated ? win.w : win.h,
            transform: rotated ? 'rotate(90deg)' : undefined,
            transformOrigin: 'top left',
            // keep clear of the notch and the home bar, which sit at the ends when turned
            paddingLeft: rotated ? 'max(12px, env(safe-area-inset-top))' : 16,
            paddingRight: rotated ? 'max(12px, env(safe-area-inset-bottom))' : 16,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-ink-2">{title}</div>
              {price !== null && (
                <div className="flex items-baseline gap-2 font-numeric">
                  <span className="text-[18px] font-semibold text-ink">{fmtPrice(price, market)}</span>
                  {change !== null && changePct !== null && (
                    <span className="text-[12px] font-medium" style={{ color: change >= 0 ? STOCK_UP : STOCK_DOWN }}>
                      {change >= 0 ? '+' : '-'}
                      {Math.abs(change).toFixed(2)} ({Math.abs(changePct).toFixed(2)}%)
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">{toolButtons}</div>
          </div>
          {plot}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-contain">
            {RANGE_KEYS.map((k) => chip(RANGE_LABEL[k], range === k, () => onRangeChange(k)))}
            <span className="mx-1 h-5 w-px shrink-0 bg-line" />
            {chip('Candles', mode === 'candle', () => onModeChange(mode === 'line' ? 'candle' : 'line'))}
            {chip('Volume', showVolume, () => setShowVolume((v) => !v))}
            {chip(`MA ${MA_PERIOD}`, showMa, () => setShowMa((v) => !v))}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
