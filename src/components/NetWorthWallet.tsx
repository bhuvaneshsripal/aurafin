import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import LoadingDots from './LoadingDots';
import { TrendArrow } from './ui/DeltaChip';

/**
 * Phone Overview hero: a small "wallet" of three cards.
 * Net worth sits in front; Total invested and Profit / loss are tucked behind it
 * (you see their coloured edges peeking out). Tap the card, swipe it, or tap a dot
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
const LEAVE_MS = 620;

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
  // The card that is currently sinking to the back, so it can be animated on its own.
  const [leaving, setLeaving] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const go = useCallback(
    (to: number) => {
      const next = ((to % CARD_COUNT) + CARD_COUNT) % CARD_COUNT;
      if (next === active) return;
      setLeaving(active);
      setActive(next);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setLeaving(null), LEAVE_MS);
    },
    [active]
  );

  // Tap = next card. Swipe (any direction) = next / previous.
  const down = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    const start = down.current;
    down.current = null;
    if (!start) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    if (dist < 12) return go(active + 1);
    const forward = Math.abs(dx) > Math.abs(dy) ? dx < 0 : dy < 0;
    go(active + (forward ? 1 : -1));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      go(active + 1);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      go(active + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      go(active - 1);
    }
  };

  const path = useMemo(() => trendPath(trend ?? []), [trend]);
  const hasTrend = !!path;

  const pnlTone = pnlNeutral ? 'text-[#0f2f45]' : pnlPositive ? 'text-[#0b4a2a]' : 'text-[#7f1d1d]';

  const cardStyle = (i: number): CSSProperties => {
    const p = (i - active + CARD_COUNT) % CARD_COUNT;
    const pose = POSE[p];
    const isLeaving = leaving === i;
    const isEntering = leaving !== null && p === 0;
    return {
      transform: `translateY(${pose.y}px) scale(${pose.s})`,
      zIndex: isEntering ? 25 : pose.z,
      // The sinking card animates from the front to wherever it ends up.
      ...(isLeaving ? ({ '--end-y': `${pose.y}px`, '--end-s': pose.s } as CSSProperties) : null),
    };
  };
  const cardClass = (i: number) =>
    `wallet-card absolute inset-x-0 top-0 h-[206px] rounded-[24px] overflow-hidden ${leaving === i ? 'wallet-leave' : ''}`;

  const caption = (i: number) => (active === i ? 'opacity-0' : 'opacity-100');

  return (
    <div className="relative" style={{ height: 206 + 38 }}>
      <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Net worth, total invested and profit / loss. Tap to see the next card."
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (down.current = null)}
        onKeyDown={onKeyDown}
        className="absolute inset-0 cursor-pointer select-none touch-pan-x outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded-[24px]"
      >
        {/* ───────── 3 · Profit / loss (back) ───────── */}
        <div className={cardClass(2)} style={{ ...cardStyle(2), background: 'linear-gradient(135deg,#b3d4ec 0%,#8fbbdc 100%)', boxShadow: '0 10px 24px rgb(63 120 160 / 0.28)' }} aria-hidden={active !== 2}>
          <div className="relative h-full p-5 text-[#0f2f45] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#0f2f45]/70">
              <span>Profit / loss{includeSold ? ' · Realized' : ''}</span>
              <Dots active={2} dark />
            </div>
            <div className={`mt-3 font-numeric text-[34px] leading-[44px] font-semibold tracking-[-0.02em] ${pnlTone}`}>
              {loading ? <LoadingDots /> : pnl}
            </div>
            {!loading && pnlPercent && (
              <div className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-white/50 px-2.5 py-1 text-[13px] font-medium font-numeric">
                <TrendArrow up={pnlPositive} />
                {pnlPercent}
              </div>
            )}
            <div className="mt-auto flex items-center justify-between text-[12.5px] text-[#0f2f45]/80 pb-1">
              <span>Invested <b className="font-semibold text-[#0f2f45]">{investedCompact}</b></span>
              <span>XIRR <b className="font-semibold text-[#0f2f45]">{xirr}</b></span>
            </div>
            <span className={`pointer-events-none absolute inset-x-0 bottom-[2px] text-center text-[10px] font-medium tracking-wide text-[#0f2f45]/75 transition-opacity duration-300 ${caption(2)}`}>Profit / loss</span>
          </div>
        </div>

        {/* ───────── 2 · Total invested (middle) ───────── */}
        <div className={cardClass(1)} style={{ ...cardStyle(1), background: 'linear-gradient(135deg,#cfc86f 0%,#b3ab52 100%)', boxShadow: '0 10px 24px rgb(140 130 50 / 0.28)' }} aria-hidden={active !== 1}>
          <div className="relative h-full p-5 text-[#2b2a10] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#2b2a10]/70">
              <span>Total invested{includeSold ? ' · incl. sold' : ''}</span>
              <Dots active={1} dark />
            </div>
            <div className="mt-3 font-numeric text-[34px] leading-[44px] font-semibold tracking-[-0.02em]">
              {loading ? <LoadingDots /> : invested}
            </div>
            <div className="mt-auto flex items-center justify-between text-[12.5px] text-[#2b2a10]/80 pb-1">
              <span>Net worth <b className="font-semibold text-[#2b2a10]">{netWorth}</b></span>
              <span>P&amp;L <b className="font-semibold text-[#2b2a10]">{pnlCompact}</b></span>
            </div>
            <span className={`pointer-events-none absolute inset-x-0 bottom-[2px] text-center text-[10px] font-medium tracking-wide text-[#2b2a10]/75 transition-opacity duration-300 ${caption(1)}`}>Total invested</span>
          </div>
        </div>

        {/* ───────── 1 · Net worth (front) ───────── */}
        <div className={cardClass(0)} style={{ ...cardStyle(0), background: 'linear-gradient(135deg,#0f4d2f 0%,#1b7f4b 60%,#34a56a 100%)', boxShadow: '0 14px 30px rgb(27 127 75 / 0.28)' }} aria-hidden={active !== 0}>
          <div className="relative h-full p-5 text-white flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-white/85">
              <span className="inline-flex items-center gap-0.5">
                Net worth{includeSold ? ' · incl. sold' : ''}
                {onToggleSold && (
                  <button
                    type="button"
                    onClick={onToggleSold}
                    aria-pressed={!!includeSold}
                    aria-label={includeSold ? 'Show current values' : 'Include sold investments'}
                    className="-my-1 ml-0.5 rounded-md p-1 text-white/80 hover:bg-white/15"
                  >
                    <ChevronDown size={15} className={`transition-transform ${includeSold ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </span>
              <span className="flex items-center gap-2">
                <Dots active={0} />
                <span className="text-[13px]">Assets · Liabilities</span>
              </span>
            </div>

            <div className="mt-2 font-numeric text-[38px] leading-[48px] font-semibold tracking-[-0.02em] animate-value-in">
              {loading ? <LoadingDots /> : emptyHint ?? netWorth}
            </div>

            {!loading && dayChange && (
              <div className="mt-0.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[13px] font-medium font-numeric">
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
                    stroke="#fff"
                    strokeWidth={2}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className="wallet-line"
                  />
                </svg>
              )}
            </div>

            <div className="flex items-center justify-between text-[13px] text-white/90">
              <span>Invested <b className="font-semibold text-white">{investedCompact}</b></span>
              <span>P&amp;L <b className="font-semibold text-white">{pnlCompact}</b></span>
              <span>XIRR <b className="font-semibold text-white">{xirr}</b></span>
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
function Dots({ active, dark }: { active: number; dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: CARD_COUNT }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full border-[1.5px] transition-colors ${
            dark ? 'border-[#0f2f45]/70' : 'border-white/90'
          } ${i === active ? (dark ? 'bg-[#0f2f45]/80' : 'bg-white') : 'bg-transparent'}`}
        />
      ))}
    </span>
  );
}
