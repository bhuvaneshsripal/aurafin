import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
// Google Sans Flex is now app-wide: self-hosted in src/assets/fonts and imported in src/main.tsx.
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

/** Change over a longer span (from saved snapshots), for the 1W / 1M / 1Y switcher. */
export interface WalletPeriod extends WalletDayChange {
  key: '1W' | '1M' | '1Y';
  /** Caption instead of "this week / month / year", e.g. "since 8 Dec" when history is shorter than the span. */
  label?: string;
  /** Net worth values (oldest first) over that span, for the line. */
  trend?: number[];
}

export interface NetWorthWalletProps {
  loading?: boolean;
  netWorth: string;
  /** Today's move in net worth. Omit when there is no live data for it. */
  dayChange?: WalletDayChange | null;
  /** Recent net worth values (oldest first) for the line under the number. */
  trend?: number[];
  /** 1W / 1M / 1Y changes. A period that is missing here is shown dimmed and can't be picked. */
  periods?: WalletPeriod[];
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

/** Little stars that rise through the middle of the front card (x = position across, s = size px, d = start delay s). */
const WALLET_STARS = [
  { x: '42%', s: 10, d: 0.0 },
  { x: '50%', s: 15, d: 0.12 },
  { x: '58%', s: 9, d: 0.25 },
  { x: '46%', s: 7, d: 0.38 },
  { x: '54%', s: 12, d: 0.5 },
  { x: '38%', s: 8, d: 0.18 },
  { x: '62%', s: 8, d: 0.32 },
] as const;

/** Resting pose of a card by how far back it is in the stack (0 = front). */
const POSE = [
  { y: 0, s: 1, z: 30 },
  { y: 17, s: 0.94, z: 20 },
  { y: 34, s: 0.88, z: 10 },
] as const;

export default function NetWorthWallet(props: NetWorthWalletProps) {
  const { loading, netWorth, dayChange, periods, invested, investedCompact, pnl, pnlCompact, pnlPercent, pnlPositive, pnlNeutral, xirr, includeSold, onToggleSold, emptyHint } = props;

  const [active, setActive] = useState(0);
  // Which span the front card shows: 1D (today) or one of the saved-history periods.
  const [period, setPeriod] = useState<'1D' | '1W' | '1M' | '1Y'>('1D');
  const periodData = period === '1D' ? null : periods?.find((x) => x.key === period) ?? null;
  const shownChange: WalletDayChange | null | undefined = periodData ?? (period === '1D' ? dayChange : null);
  const shownLabel = periodData ? periodData.label ?? ({ '1W': 'this week', '1M': 'this month', '1Y': 'this year' } as const)[periodData.key] : 'today';
  // A span can be picked only when it has data (1D needs today's move; the rest need saved history).
  const hasPeriod = (k: '1D' | '1W' | '1M' | '1Y') => (k === '1D' ? !!dayChange : !!periods?.find((x) => x.key === k));
  // Card mood: a faint green when the span is up, a faint rose when it is down, plain gold otherwise.
  const mood: 'up' | 'down' | 'flat' = loading || !shownChange ? 'flat' : shownChange.positive ? 'up' : 'down';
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

  // "Include sold" is on: the stack is replaced by ONE card that shows only the realized profit / loss.
  // The same arrow (now pointing up) brings the normal three-card wallet back.
  if (includeSold) {
    const tone = loading || pnlNeutral ? 'text-white' : pnlPositive ? 'text-[#86efac]' : 'text-[#fca5a5]';
    return (
      <div className="font-wallet relative isolate z-10" style={{ height: 212 }}>
        <div
          className="absolute inset-x-0 top-0 h-[206px] rounded-[24px] overflow-hidden"
          style={{ background: 'linear-gradient(135deg,#0B0F0E 0%,#1C2523 55%,#34403C 100%)', boxShadow: '0 10px 24px rgb(20 30 26 / 0.38)' }}
        >
          <div className="relative h-full p-5 text-[#FFFFFF] flex flex-col">
            <div className="flex items-center text-[13px] font-medium text-[#FFFFFF]/70">
              <span className="inline-flex items-center gap-0.5">
                Realized profit / loss
                {onToggleSold && (
                  <button
                    type="button"
                    onClick={onToggleSold}
                    aria-pressed
                    aria-label="Show current values"
                    className="-my-1 ml-0.5 rounded-md p-1 text-[#FFFFFF]/70 hover:bg-white/10"
                  >
                    <ChevronDown size={15} className="rotate-180 transition-transform" />
                  </button>
                )}
              </span>
            </div>
            <div className="flex flex-1 flex-col items-start justify-center text-left">
              <div className={`text-[40px] leading-[48px] font-medium tracking-[-0.02em] animate-value-in ${tone}`}>
                {loading ? <LoadingDots /> : pnl}
              </div>
            </div>
            <div className="mt-auto flex items-center text-[12.5px] text-[#FFFFFF]/80 pb-1">
              <span>Net worth incl. sold <b className="font-semibold text-[#FFFFFF]">{netWorth}</b></span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // isolate + z-10: the cards' own z-indexes stay inside this box, so the sticky top bar (z-30)
  // and index ticker (z-20) always scroll over the wallet. z-10 (not z-0) also keeps a card that is being
  // dragged or flying out above the positioned content below it (progress rings, dots, sparklines),
  // which would otherwise paint on top of the card.
  return (
    <div className="font-wallet relative isolate z-10" style={{ height: 206 + 38 }}>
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
            <div className="flex flex-1 flex-col items-start justify-center text-left">
              <div className={`text-[34px] leading-[44px] font-medium tracking-[-0.02em] ${pnlTone}`}>
                {loading ? <LoadingDots /> : pnl}
              </div>
              {!loading && pnlPercent && (
                <div className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[13px] font-medium">
                  <TrendArrow up={pnlPositive} />
                  {pnlPercent}
                </div>
              )}
            </div>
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
            <div className="flex flex-1 items-center justify-start text-left text-[34px] leading-[44px] font-medium tracking-[-0.02em]">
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
        <div data-wc="0" className={cardClass(0)} style={{ ...cardStyle(0), background: 'linear-gradient(135deg,#E9CF9F 0%,#CFDCA6 100%)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.5), 0 14px 30px rgb(190 150 70 / 0.34)' }} aria-hidden={active !== 0}>
          {/* Mood tint: fades in over the gold, so the card never jumps between colours. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 transition-opacity duration-500" style={{ opacity: mood === 'down' ? 1 : 0, background: 'linear-gradient(135deg,#EBD3A0 0%,#E9C4B0 100%)' }} />
          {/* Diagonal card shine */}
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(115deg, transparent 40%, rgba(255,255,255,0.35) 48%, transparent 56%)' }} />
          {/* Glow: a soft light + little stars rise from the bottom to the top through the middle, every 5 seconds.
              Only mounted once the value is on screen (not loading) and while this card is in front, so the loop restarts fresh each time it comes back. */}
          {active === 0 && !loading && !emptyHint && (
            <div aria-hidden className="wallet-glow absolute inset-0 overflow-hidden">
              <span className="wallet-glow-beam" />
              {WALLET_STARS.map((st, i) => (
                <span key={i} className="wallet-glow-star" style={{ '--x': st.x, '--s': `${st.s}px`, '--d': `${st.d}s` } as CSSProperties} />
              ))}
            </div>
          )}
          <div className="relative h-full p-5 text-[#3f3006] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#3f3006]/85">
              <span className="inline-flex items-center gap-0.5">
                Net worth{includeSold ? ' · incl. sold' : ''}
                {onToggleSold && (
                  <button
                    type="button"
                    onClick={onToggleSold}
                    aria-pressed={!!includeSold}
                    aria-label={includeSold ? 'Show current values' : 'Include sold investments'}
                    className="-my-1 ml-0.5 rounded-md p-1 text-[#3f3006]/85 hover:bg-black/5"
                  >
                    <ChevronDown size={15} className={`transition-transform ${includeSold ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </span>
              {/* Period switcher: 1D / 1W / 1M / 1Y, compact, where the pager dots used to be. */}
              <div role="group" aria-label="Change period" className="inline-flex w-fit items-center gap-0.5 rounded-full bg-white/35 p-0.5">
                {(['1D', '1W', '1M', '1Y'] as const).map((k) => {
                  const enabled = hasPeriod(k);
                  const selected = period === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={!enabled}
                      aria-pressed={selected}
                      onClick={() => setPeriod(k)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none transition-colors ${
                        selected ? 'bg-white text-[#3f3006] shadow-sm' : 'text-[#3f3006]/70 hover:bg-white/30'
                      } ${enabled ? '' : 'cursor-not-allowed opacity-40 hover:bg-transparent'}`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-1 flex-col items-start justify-center text-left">
              <div className="text-[46px] leading-[52px] font-light tracking-[-0.03em] animate-value-in">
                {loading ? <LoadingDots /> : emptyHint ?? <BigAmount value={netWorth} />}
              </div>
            </div>

            {/* Gold EMV / SIM-style chip: metallic gold plate with the etched contact pads and a soft shine. */}
            <svg aria-hidden viewBox="0 0 46 36" className="pointer-events-none absolute right-5 bottom-[52px] h-[36px] w-[46px] drop-shadow-[0_1.5px_2px_rgba(80,55,10,0.35)]">
              <defs>
                <linearGradient id="chipGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#F6E6A6" />
                  <stop offset="0.35" stopColor="#DDB95E" />
                  <stop offset="0.65" stopColor="#B8902F" />
                  <stop offset="1" stopColor="#E9CF86" />
                </linearGradient>
                <linearGradient id="chipPad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#F9EDB9" />
                  <stop offset="0.5" stopColor="#E2C26B" />
                  <stop offset="1" stopColor="#C49B3A" />
                </linearGradient>
                <linearGradient id="chipShine" x1="0" y1="0" x2="1" y2="0.4">
                  <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
                  <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
                  <stop offset="0.7" stopColor="#fff" stopOpacity="0" />
                </linearGradient>
                <clipPath id="chipClip"><rect x="0.5" y="0.5" width="45" height="35" rx="6.5" /></clipPath>
              </defs>
              <rect x="0.5" y="0.5" width="45" height="35" rx="6.5" fill="url(#chipGold)" />
              <g clipPath="url(#chipClip)" fill="none" stroke="#7A5A14" strokeOpacity="0.6" strokeWidth="0.9" strokeLinecap="round">
                {/* contact segments */}
                <path d="M0 12H16M0 18H16M0 24H16M30 12H46M30 18H46M30 24H46" />
                <path d="M23 0V10M23 26V36" />
                <path d="M16 12V5.5Q16 3.5 14 3.5H10M30 12V5.5Q30 3.5 32 3.5H36M16 24V30.5Q16 32.5 14 32.5H10M30 24V30.5Q30 32.5 32 32.5H36" strokeOpacity="0.35" />
                <rect x="16" y="10" width="14" height="16" rx="3.2" fill="url(#chipPad)" />
              </g>
              <rect x="0.5" y="0.5" width="45" height="35" rx="6.5" fill="url(#chipShine)" />
              <rect x="0.5" y="0.5" width="45" height="35" rx="6.5" fill="none" stroke="#7A5A14" strokeOpacity="0.55" />
              <rect x="1.5" y="1.5" width="43" height="33" rx="5.6" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="0.7" />
            </svg>
            <span aria-hidden className="pointer-events-none absolute right-5 bottom-[18px] text-[11px] font-semibold tracking-[0.3em] text-[#3f3006]/55">AURAFIN</span>

            {!loading && shownChange && (
              <div className="mt-auto flex items-center gap-2.5 text-[13px] text-[#6b5d3a] pb-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap bg-white/45 ${
                    shownChange.positive ? 'text-[#1b7a34]' : 'text-[#b42318]'
                  }`}
                >
                  <TrendArrow up={shownChange.positive} />
                  {shownChange.amount}
                  <span className="hidden min-[370px]:inline"> · {shownChange.percent}</span>
                </span>
                <span className="whitespace-nowrap py-1">{shownLabel}</span>
              </div>
            )}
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

/** ● ○ ○ pager — the filled dot is the card in front (`pill` stretches it into a capsule). */
function Dots({ active, color = '#FFFFFF', pill = false }: { active: number; color?: string; pill?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: CARD_COUNT }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 rounded-full border-[1.5px] transition-all ${pill && i === active ? 'w-5' : 'w-2.5'}`}
          style={{ borderColor: color, backgroundColor: i === active ? color : 'transparent' }}
        />
      ))}
    </span>
  );
}

/** "₹1,08,938" with a smaller, raised, softer ₹. Anything else (e.g. privacy dots) is shown as is. */
function BigAmount({ value }: { value: string }) {
  if (!value.startsWith('₹')) return <>{value}</>;
  return (
    <>
      <span className="mr-0.5 align-[0.42em] text-[0.58em] opacity-70">₹</span>
      {value.slice(1)}
    </>
  );
}
