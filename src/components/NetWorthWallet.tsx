import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import LoadingDots from './LoadingDots';
import { TrendArrow } from './ui/DeltaChip';

/**
 * Phone Overview hero: a small "wallet" of three cards.
 * Net worth sits in front; Total invested and Profit / loss are tucked behind it
 * (you see their coloured edges peeking out). Tap the card, or drag / flick it in any direction (left, right, up, down),
 * and the front card drops to the back while the next one rises into place.
 */

export interface WalletDayChange {
  /** Already formatted, e.g. "₹3,210" (or dots in privacy mode). */
  amount: string;
  /** Already formatted magnitude, e.g. "0.13%". */
  percent: string;
  positive: boolean;
}

export interface NetWorthWalletProps {
  loading?: boolean;
  netWorth: string;
  /** Today's move in net worth. Omit when there is no live data for it. */
  dayChange?: WalletDayChange | null;
  /** Recent net worth values (oldest first) for the line under the number. */
  trend?: number[];
  invested: string;
  investedCompact: string;
  pnl: string;
  pnlCompact: string;
  /** Profit / loss as a % of invested ("13.2%"), or undefined when not meaningful. */
  pnlPercent?: string;
  pnlPositive: boolean;
  /** Neutral (no colour) P&L, e.g. nothing invested yet. */
  pnlNeutral?: boolean;
  xirr: string;
  /** "Include sold investments" switch (the small arrow beside the label). */
  includeSold?: boolean;
  onToggleSold?: () => void;
  /** Shown instead of the cards' numbers when there is nothing yet. */
  emptyHint?: ReactNode;
}

const CARD_COUNT = 3;
const LEAVE_MS = 760;

/** Resting pose of a card by how far back it is in the stack (0 = front). */
const POSE = [
  { y: 0, s: 1, z: 30 },
  { y: 17, s: 0.94, z: 20 },
  { y: 34, s: 0.88, z: 10 },
] as const;

/** Smooth line through the points (Catmull-Rom → cubic Bézier), drawn in a 300×40 box. */
function trendPath(values: number[], w = 300, h = 40, pad = 4): string | null {
  const v = values.filter((n) => Number.isFinite(n));
  if (v.length < 2) return null;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const span = max - min || 1;
  const pts = v.map((n, i) => [
    (i / (v.length - 1)) * w,
    pad + (1 - (n - min) / span) * (h - pad * 2),
  ]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export default function NetWorthWallet(props: NetWorthWalletProps) {
  const { loading, netWorth, dayChange, trend, invested, investedCompact, pnl, pnlCompact, pnlPercent, pnlPositive, pnlNeutral, xirr, includeSold, onToggleSold, emptyHint } = props;

  const [active, setActive] = useState(0);
  // The cards that are currently sinking to the back, each animated on its own. It is a list (not a single
  // card) so you can swipe again straight away, without waiting for the previous card to land.
  const [leaving, setLeaving] = useState<number[]>([]);
  const timers = useRef<Map<number, number>>(new Map());
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);

  const groupRef = useRef<HTMLDivElement>(null);
  const cardEl = (i: number) => groupRef.current?.querySelector<HTMLElement>(`[data-wc="${i}"]`) ?? null;

  /** Send the front card away along (fx, fy) — starting from where the finger left it — and bring the next one up. */
  const advance = useCallback(
    (to: number, v?: { sx: number; sy: number; fx: number; fy: number; fr: number; sr: number }) => {
      const next = ((to % CARD_COUNT) + CARD_COUNT) % CARD_COUNT;
      if (next === active) return;
      const el = cardEl(active);
      if (el) {
        const set = (k: string, val: string) => el.style.setProperty(k, val);
        set('--sx', `${v?.sx ?? 0}px`);
        set('--sy', `${v?.sy ?? 0}px`);
        set('--sr', `${v?.sr ?? 0}deg`);
        set('--fx', `${v?.fx ?? 0}px`);
        set('--fy', `${v?.fy ?? 56}px`);
        set('--fr', `${v?.fr ?? 0}deg`);
        el.style.transition = '';
      }
      // The card that comes to the front stops being "leaving" (if it still was); the old front card starts.
      const stop = (n: number) => {
        const id = timers.current.get(n);
        if (id !== undefined) window.clearTimeout(id);
        timers.current.delete(n);
      };
      stop(next);
      stop(active);
      const gone = active;
      setLeaving((prev) => [...prev.filter((n) => n !== next && n !== gone), gone]);
      setActive(next);
      timers.current.set(
        gone,
        window.setTimeout(() => {
          timers.current.delete(gone);
          setLeaving((prev) => prev.filter((n) => n !== gone));
        }, LEAVE_MS)
      );
    },
    [active]
  );
  const go = (to: number) => advance(to);

  /** Fly the front card out in a straight direction (keyboard / tap use fixed directions). */
  const flyDir = (ux: number, uy: number) =>
    advance(active + 1, { sx: 0, sy: 0, sr: 0, fx: ux * 300, fy: uy * 200 + (uy === 0 ? 0 : 0), fr: ux * 14 });

  // Drag the front card with the finger in ANY direction. Let go past the threshold and it flies
  // off that way and tucks in at the back; let go early and it springs back.
  const drag = useRef<{ id: number; x: number; y: number; dx: number; dy: number; moved: boolean; ignore: boolean } | null>(null);
  const THRESHOLD = 56;
  const onPointerDown = (e: ReactPointerEvent) => {
    drag.current = {
      id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false,
      ignore: !!(e.target as HTMLElement).closest('button, a'),
    };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || d.ignore) return;
    d.dx = e.clientX - d.x;
    d.dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(d.dx, d.dy) > 8) {
      d.moved = true;
      try { groupRef.current?.setPointerCapture(d.id); } catch { /* ignore */ }
    }
    if (d.moved) {
      const el = cardEl(active);
      if (el) {
        el.style.transition = 'none';
        el.style.transform = `translate(${d.dx}px, ${d.dy}px) rotate(${Math.max(-18, Math.min(18, d.dx / 14))}deg)`;
      }
    }
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.ignore) return;
    const dist = Math.hypot(d.dx, d.dy);
    if (!d.moved) return advance(active + 1); // plain tap
    if (dist >= THRESHOLD) {
      const ux = d.dx / dist;
      const uy = d.dy / dist;
      return advance(active + 1, {
        sx: d.dx, sy: d.dy, sr: Math.max(-18, Math.min(18, d.dx / 14)),
        fx: ux * 320, fy: uy * 220, fr: ux * 16,
      });
    }
    // Not far enough: spring back.
    const el = cardEl(active);
    if (el) {
      el.style.transition = '';
      el.style.transform = `translateY(${POSE[0].y}px) scale(${POSE[0].s})`;
    }
  };
  const onPointerCancel = () => {
    const d = drag.current;
    drag.current = null;
    const el = cardEl(active);
    if (d?.moved && el) {
      el.style.transition = '';
      el.style.transform = `translateY(${POSE[0].y}px) scale(${POSE[0].s})`;
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); flyDir(1, 0); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); flyDir(-1, 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); flyDir(0, -1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); flyDir(0, 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(active + 1); }
  };

  const path = useMemo(() => trendPath(trend ?? []), [trend]);
  const hasTrend = !!path;

  const pnlTone = pnlNeutral ? 'text-white' : pnlPositive ? 'text-[#86efac]' : 'text-[#fca5a5]';

  const cardStyle = (i: number): CSSProperties => {
    const p = (i - active + CARD_COUNT) % CARD_COUNT;
    const pose = POSE[p];
    const isLeaving = leaving.includes(i);
    const isEntering = leaving.length > 0 && p === 0;
    return {
      transform: `translateY(${pose.y}px) scale(${pose.s})`,
      zIndex: isEntering ? 25 : pose.z,
      // The sinking card animates from the front to wherever it ends up.
      ...(isLeaving ? ({ '--end-y': `${pose.y}px`, '--end-s': pose.s } as CSSProperties) : null),
    };
  };
  const cardClass = (i: number) =>
    `wallet-card absolute inset-x-0 top-0 h-[206px] rounded-[24px] overflow-hidden ${leaving.includes(i) ? 'wallet-leave' : ''}`;

  const caption = (i: number) => (active === i ? 'opacity-0' : 'opacity-100');

  // isolate + z-10: the cards' own z-indexes stay inside this box, so the sticky top bar (z-30)
  // and index ticker (z-20) always scroll over the wallet. z-10 (not z-0) also keeps a card that is being
  // dragged or flying out above the positioned content below it (progress rings, dots, sparklines),
  // which would otherwise paint on top of the card.
  return (
    <div className="relative isolate z-10" style={{ height: 206 + 38 }}>
      <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Net worth, total invested and profit / loss. Tap to see the next card."
        tabIndex={0}
        ref={groupRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
        className="absolute inset-0 cursor-grab active:cursor-grabbing select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded-[24px]"
      >
        {/* ───────── 3 · Profit / loss (back) ───────── */}
        <div data-wc="2" className={cardClass(2)} style={{ ...cardStyle(2), background: 'linear-gradient(135deg,#0B0F0E 0%,#1C2523 55%,#34403C 100%)', boxShadow: '0 10px 24px rgb(20 30 26 / 0.38)' }} aria-hidden={active !== 2}>
          <div className="relative h-full p-5 text-[#FFFFFF] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#FFFFFF]/70">
              <span>Profit / loss{includeSold ? ' · Realized' : ''}</span>
              <Dots active={2} color="#FFFFFF" />
            </div>
            <div className={`mt-3 font-numeric text-[34px] leading-[44px] font-semibold tracking-[-0.02em] ${pnlTone}`}>
              {loading ? <LoadingDots /> : pnl}
            </div>
            {!loading && pnlPercent && (
              <div className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[13px] font-medium font-numeric">
                <TrendArrow up={pnlPositive} />
                {pnlPercent}
              </div>
            )}
            <div className="mt-auto flex items-center justify-between text-[12.5px] text-[#FFFFFF]/80 pb-1">
              <span>Invested <b className="font-semibold text-[#FFFFFF]">{investedCompact}</b></span>
              <span>XIRR <b className="font-semibold text-[#FFFFFF]">{xirr}</b></span>
            </div>
            <span className={`pointer-events-none absolute inset-x-0 bottom-[2px] text-center text-[10px] font-medium tracking-wide text-[#FFFFFF]/75 transition-opacity duration-300 ${caption(2)}`}>Profit / loss</span>
          </div>
        </div>

        {/* ───────── 2 · Total invested (middle) ───────── */}
        <div data-wc="1" className={cardClass(1)} style={{ ...cardStyle(1), background: 'linear-gradient(135deg,#CDEFF2 0%,#9FDDE6 100%)', boxShadow: '0 10px 24px rgb(70 160 180 / 0.28)' }} aria-hidden={active !== 1}>
          <div className="relative h-full p-5 text-[#073B4C] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#073B4C]/70">
              <span>Total invested{includeSold ? ' · incl. sold' : ''}</span>
              <Dots active={1} color="#073B4C" />
            </div>
            <div className="mt-3 font-numeric text-[34px] leading-[44px] font-semibold tracking-[-0.02em]">
              {loading ? <LoadingDots /> : invested}
            </div>
            <div className="mt-auto flex items-center justify-between text-[12.5px] text-[#073B4C]/80 pb-1">
              <span>Net worth <b className="font-semibold text-[#073B4C]">{netWorth}</b></span>
              <span>P&amp;L <b className="font-semibold text-[#073B4C]">{pnlCompact}</b></span>
            </div>
            <span className={`pointer-events-none absolute inset-x-0 bottom-[2px] text-center text-[10px] font-medium tracking-wide text-[#073B4C]/75 transition-opacity duration-300 ${caption(1)}`}>Total invested</span>
          </div>
        </div>

        {/* ───────── 1 · Net worth (front) ───────── */}
        <div data-wc="0" className={cardClass(0)} style={{ ...cardStyle(0), background: 'linear-gradient(135deg,#F3E3C3 0%,#E6C98F 100%)', boxShadow: '0 14px 30px rgb(190 150 70 / 0.34)' }} aria-hidden={active !== 0}>
          <div className="relative h-full p-5 text-[#4a3508] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#4a3508]/80">
              <span className="inline-flex items-center gap-0.5">
                Net worth{includeSold ? ' · incl. sold' : ''}
                {onToggleSold && (
                  <button
                    type="button"
                    onClick={onToggleSold}
                    aria-pressed={!!includeSold}
                    aria-label={includeSold ? 'Show current values' : 'Include sold investments'}
                    className="-my-1 ml-0.5 rounded-md p-1 text-[#4a3508]/80 hover:bg-black/5"
                  >
                    <ChevronDown size={15} className={`transition-transform ${includeSold ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </span>
              <span className="flex items-center gap-2">
                <Dots active={0} color="#4a3508" />
                <span className="text-[13px]">Assets · Liabilities</span>
              </span>
            </div>

            <div className="mt-2 font-numeric text-[38px] leading-[48px] font-semibold tracking-[-0.02em] animate-value-in">
              {loading ? <LoadingDots /> : emptyHint ?? netWorth}
            </div>

            {!loading && dayChange && (
              <div className="mt-0.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#4a3508]/10 px-3 py-1 text-[13px] font-medium font-numeric">
                <TrendArrow up={dayChange.positive} />
                {dayChange.amount} ({dayChange.percent}) today
              </div>
            )}

            <div className="relative mt-1 mb-3 flex-1 min-h-0 pl-[58px] pr-1">
              {hasTrend && !loading && (
                <svg viewBox="0 0 300 40" preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden>
                  <path
                    key={path}
                    d={path!}
                    pathLength={1}
                    fill="none"
                    stroke="#4a3508"
                    strokeWidth={2}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className="wallet-line"
                  />
                </svg>
              )}
            </div>

            <div className="flex items-center justify-between text-[13px] text-[#4a3508]/85">
              <span>Invested <b className="font-semibold text-[#4a3508]">{investedCompact}</b></span>
              <span>P&amp;L <b className="font-semibold text-[#4a3508]">{pnlCompact}</b></span>
              <span>XIRR <b className="font-semibold text-[#4a3508]">{xirr}</b></span>
            </div>
          </div>
        </div>
      </div>

      {/* Screen-reader / keyboard friendly jump targets for each dot (visually the dots are inside the cards). */}
      <div className="sr-only">
        {['Net worth', 'Total invested', 'Profit / loss'].map((n, i) => (
          <button key={n} type="button" onClick={() => go(i)} aria-current={active === i}>{n}</button>
        ))}
      </div>
    </div>
  );
}

/** ● ○ ○ pager — the filled dot is the card in front. */
function Dots({ active, color = '#FFFFFF' }: { active: number; color?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: CARD_COUNT }, (_, i) => (
        <span
          key={i}
          className="h-2.5 w-2.5 rounded-full border-[1.5px] transition-colors"
          style={{ borderColor: color, backgroundColor: i === active ? color : 'transparent' }}
        />
      ))}
    </span>
  );
}
