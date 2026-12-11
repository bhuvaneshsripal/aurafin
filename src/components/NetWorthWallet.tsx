import { useBackState } from '../hooks/useBackState';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
// Google Sans Flex is now app-wide: self-hosted in src/assets/fonts and imported in src/main.tsx.
import LoadingDots from './LoadingDots';
import { useUiStore } from '../store/uiStore';
import { useDisplayName } from '../hooks/useDisplayName';
import { useAuthStore } from '../store/authStore';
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

/** The Net worth card always wears the ATM card's dark metallic face (same colours with the eye open or closed). */
const ATM_BG =
  'radial-gradient(120% 90% at 85% -10%, rgba(255,224,150,0.22) 0%, rgba(255,224,150,0) 55%), repeating-linear-gradient(115deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 5px), linear-gradient(135deg,#20262b 0%,#0d1013 52%,#232a30 100%)';

/** Sandal (warm beige) look for the Profit / loss card, so it stands apart from the black Net worth card. */
const SANDAL_BG = 'linear-gradient(135deg,#F0E4CB 0%,#E2CFA8 55%,#D3BB8D 100%)';
const SANDAL_SHADOW = '0 10px 24px rgb(120 90 40 / 0.30)';
const SANDAL_INK = '#3A2E1C';

/** The name + value shown on the corner of a card that is fanned out behind the front one. */
const PEEK = 'pointer-events-none absolute right-3.5 top-[1px] whitespace-nowrap text-[10.5px] leading-[12px] font-medium tracking-wide transition-opacity duration-300';

/** Shadow of each card when it is in front; a card behind casts only a faint one upward so nothing bleeds out at the sides or bottom. */
const FRONT_SHADOW = [
  'inset 0 0 0 1px rgba(255,255,255,0.14), inset 0 1px 0 rgba(255,255,255,0.22), 0 14px 30px rgb(8 12 16 / 0.45)',
  '0 10px 24px rgb(70 160 180 / 0.28)',
  SANDAL_SHADOW,
] as const;
const BACK_SHADOW = [
  'inset 0 0 0 1px rgba(255,255,255,0.14), inset 0 1px 0 rgba(255,255,255,0.22), 0 -3px 8px -4px rgb(0 0 0 / 0.3)',
  '0 -3px 8px -4px rgb(0 0 0 / 0.2)',
  '0 -3px 8px -4px rgb(0 0 0 / 0.2)',
] as const;

const CARD_COUNT = 3;
const LEAVE_MS = 760;
/** How long the eye-toggle wipe takes (keep in step with .atm-fade-in / .atm-fade-out in index.css). */
const ATM_WIPE_MS = 1000;

/** Resting pose of a card by how far back it is in the stack (0 = front). The cards behind sit straight,
 *  slightly narrower and raised, so only a thin strip of each shows above the front card (with its name and
 *  value); nothing shows at the sides or the bottom. Scaling is about the bottom centre. */
const POSE = [
  { y: 0, s: 1, r: 0, z: 30 },
  { y: -24, s: 0.96, r: 0, z: 20 },
  { y: -46, s: 0.92, r: 0, z: 10 },
] as const;
/** Room above the front card for the fanned cards to rise into. */
const FAN_TOP = 44;

export default function NetWorthWallet(props: NetWorthWalletProps) {
  const { loading, netWorth, dayChange, periods, invested, investedCompact, pnl, pnlCompact, pnlPercent, pnlPositive, pnlNeutral, xirr, includeSold, onToggleSold, emptyHint } = props;

  const [active, setActive] = useBackState('wallet.active', 0);

  // Eye closed -> the Net worth card turns into a bank / ATM card (flips in); eye open -> flips away.
  const privacyMode = useUiStore((st) => st.privacyMode);
  const holderName = useDisplayName('Aurafin member');
  const cardSeed = useAuthStore((st) => st.user?.uid ?? st.user?.email ?? '');
  const cardNumber = useMemo(() => makeCardNumber(cardSeed || holderName), [cardSeed, holderName]);
  const [atmMounted, setAtmMounted] = useState(privacyMode);
  const [atmLeaving, setAtmLeaving] = useState(false);
  const [atmAnimate, setAtmAnimate] = useState(false);
  // While the card wipes over to the ATM face (eye just closed), keep showing the real numbers until the
  // wipe edge passes over them, instead of turning them into dots right away.
  const [holdOpen, setHoldOpen] = useState(false);
  const [seenPrivacy, setSeenPrivacy] = useState(privacyMode);
  if (seenPrivacy !== privacyMode) {
    setSeenPrivacy(privacyMode);
    setHoldOpen(privacyMode);
  }
  useEffect(() => {
    if (!holdOpen) return;
    const t = window.setTimeout(() => setHoldOpen(false), ATM_WIPE_MS);
    return () => window.clearTimeout(t);
  }, [holdOpen]);
  useEffect(() => {
    if (privacyMode) {
      setAtmLeaving(false);
      setAtmMounted(true);
      setAtmAnimate(true);
      return;
    }
    if (!atmMounted) return;
    setAtmLeaving(true);
    const t = window.setTimeout(() => {
      setAtmMounted(false);
      setAtmLeaving(false);
    }, ATM_WIPE_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [privacyMode]);
  // Which span the front card shows: 1D (today) or one of the saved-history periods.
  const [period, setPeriod] = useBackState<'1D' | '1W' | '1M' | '1Y'>('wallet.period', '1D');
  const periodData = period === '1D' ? null : periods?.find((x) => x.key === period) ?? null;
  const shownChange: WalletDayChange | null | undefined = periodData ?? (period === '1D' ? dayChange : null);
  const liveFront = { netWorth, shownChange };
  const lastOpenFront = useRef(liveFront);
  if (!privacyMode) lastOpenFront.current = liveFront;
  const front = holdOpen && privacyMode ? lastOpenFront.current : liveFront;
  const shownLabel = periodData ? periodData.label ?? ({ '1W': 'past week', '1M': 'past month', '1Y': 'past year' } as const)[periodData.key] : 'today';
  // A span can be picked only when it has data (1D needs today's move; the rest need saved history).
  const hasPeriod = (k: '1D' | '1W' | '1M' | '1Y') => (k === '1D' ? !!dayChange : !!periods?.find((x) => x.key === k));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      el.style.transform = `translateY(${POSE[0].y}px) rotate(${POSE[0].r}deg) scale(${POSE[0].s})`;
    }
  };
  const onPointerCancel = () => {
    const d = drag.current;
    drag.current = null;
    const el = cardEl(active);
    if (d?.moved && el) {
      el.style.transition = '';
      el.style.transform = `translateY(${POSE[0].y}px) rotate(${POSE[0].r}deg) scale(${POSE[0].s})`;
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); flyDir(1, 0); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); flyDir(-1, 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); flyDir(0, -1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); flyDir(0, 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(active + 1); }
  };

  
  const pnlTone = pnlNeutral ? 'text-[#3A2E1C]' : pnlPositive ? 'text-[#15803d]' : 'text-[#b91c1c]';

  const cardStyle = (i: number): CSSProperties => {
    const p = (i - active + CARD_COUNT) % CARD_COUNT;
    const pose = POSE[p];
    const isLeaving = leaving.includes(i);
    const isEntering = leaving.length > 0 && p === 0;
    return {
      top: FAN_TOP,
      transform: `translateY(${pose.y}px) rotate(${pose.r}deg) scale(${pose.s})`,
      zIndex: isEntering ? 25 : pose.z,
      boxShadow: (p === 0 ? FRONT_SHADOW : BACK_SHADOW)[i],
      // The sinking card animates from the front to wherever it ends up.
      ...(isLeaving ? ({ '--end-y': `${pose.y}px`, '--end-s': pose.s, '--end-r': `${pose.r}deg` } as CSSProperties) : null),
    };
  };
  const cardClass = (i: number) =>
    `wallet-card absolute left-3 h-[206px] w-[calc(100%-42px)] rounded-[24px] overflow-hidden ${leaving.includes(i) ? 'wallet-leave' : ''}`;

  const caption = (i: number) => (active === i ? 'opacity-0' : 'opacity-100');

  // "Include sold" is on: the stack is replaced by ONE card that shows only the realized profit / loss.
  // The same arrow (now pointing up) brings the normal three-card wallet back.
  if (includeSold) {
    const tone = loading || pnlNeutral ? 'text-[#3A2E1C]' : pnlPositive ? 'text-[#15803d]' : 'text-[#b91c1c]';
    return (
      <div className="font-wallet relative isolate z-10" style={{ height: 212 }}>
        <div
          className="absolute inset-x-0 top-0 h-[206px] rounded-[24px] overflow-hidden"
          style={{ background: SANDAL_BG, boxShadow: SANDAL_SHADOW }}
        >
          <div className="relative h-full p-5 text-[#3A2E1C] flex flex-col">
            <div className="flex items-center text-[11px] font-medium tracking-wide text-[#3A2E1C]/45">
              <span className="inline-flex items-center gap-0.5">
                Realized
                {onToggleSold && (
                  <button
                    type="button"
                    onClick={onToggleSold}
                    aria-pressed
                    aria-label="Show current values"
                    className="-my-1 ml-0.5 rounded-md p-1 text-[#3A2E1C]/45 hover:bg-black/5"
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
            <div className="mt-auto flex items-center text-[12.5px] text-[#3A2E1C]/80 pb-1">
              <span>Net worth incl. sold <b className="font-semibold text-[#3A2E1C]">{netWorth}</b></span>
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
    <div className="font-wallet relative isolate z-10" style={{ height: FAN_TOP + 206 + 8 }}>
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
        <div data-wc="2" className={cardClass(2)} style={{ ...cardStyle(2), background: SANDAL_BG }} aria-hidden={active !== 2}>
          <div className="relative h-full p-5 text-[#3A2E1C] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#3A2E1C]/70">
              <span>Profit / loss{includeSold ? ' · Realized' : ''}</span>
              <span className={`transition-opacity duration-300 ${active === 2 ? '' : 'opacity-0'}`}><Dots active={2} color={SANDAL_INK} /></span>
            </div>
            <div className="flex flex-1 flex-col items-start justify-center text-left">
              <div className={`text-[34px] leading-[44px] font-medium tracking-[-0.02em] ${pnlTone}`}>
                {loading ? <LoadingDots /> : pnl}
              </div>
              {!loading && pnlPercent && (
                <div className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-black/10 px-2.5 py-1 text-[13px] font-medium">
                  <TrendArrow up={pnlPositive} />
                  {pnlPercent}
                </div>
              )}
            </div>
            <div className="mt-auto flex items-center justify-between text-[12.5px] text-[#3A2E1C]/80 pb-1">
              <span>Invested <b className="font-semibold text-[#3A2E1C]">{investedCompact}</b></span>
              <span>XIRR <b className="font-semibold text-[#3A2E1C]">{xirr}</b></span>
            </div>
            <span className={`${PEEK} text-[#3A2E1C] ${caption(2)}`}>Profit / loss <b className="font-semibold">{loading || privacyMode ? '' : pnlCompact}</b></span>
          </div>
        </div>

        {/* ───────── 2 · Total invested (middle) ───────── */}
        <div data-wc="1" className={cardClass(1)} style={{ ...cardStyle(1), background: 'linear-gradient(135deg,#CDEFF2 0%,#9FDDE6 100%)' }} aria-hidden={active !== 1}>
          <div className="relative h-full p-5 text-[#073B4C] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#073B4C]/70">
              <span>Total invested{includeSold ? ' · incl. sold' : ''}</span>
              <span className={`transition-opacity duration-300 ${active === 1 ? '' : 'opacity-0'}`}><Dots active={1} color="#073B4C" /></span>
            </div>
            <div className="flex flex-1 items-center justify-start text-left text-[34px] leading-[44px] font-medium tracking-[-0.02em]">
              {loading ? <LoadingDots /> : invested}
            </div>
            <div className="mt-auto flex items-center justify-between text-[12.5px] text-[#073B4C]/80 pb-1">
              <span>Net worth <b className="font-semibold text-[#073B4C]">{netWorth}</b></span>
              <span>P&amp;L <b className="font-semibold text-[#073B4C]">{pnlCompact}</b></span>
            </div>
            <span className={`${PEEK} text-[#073B4C] ${caption(1)}`}>Total invested <b className="font-semibold">{loading || privacyMode ? '' : investedCompact}</b></span>
          </div>
        </div>

        {/* ───────── 1 · Net worth (front) ───────── */}
        <div data-wc="0" className={cardClass(0)} style={{ ...cardStyle(0), background: ATM_BG }} aria-hidden={active !== 0}>
          {atmMounted && <AtmFace name={holderName} number={cardNumber} leaving={atmLeaving} animate={atmAnimate} />}
          <div className="relative h-full p-5 text-[#f3e6c0] flex flex-col">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#ece0c2]/80">
              <span className="inline-flex items-center gap-0.5">
                Net worth{includeSold ? ' · incl. sold' : ''}
                {onToggleSold && (
                  <button
                    type="button"
                    onClick={onToggleSold}
                    aria-pressed={!!includeSold}
                    aria-label={includeSold ? 'Show current values' : 'Include sold investments'}
                    className="-my-1 ml-0.5 rounded-md p-1 text-[#ece0c2]/85 hover:bg-white/10"
                  >
                    <ChevronDown size={15} className={`transition-transform ${includeSold ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </span>
            </div>

            <div className="flex flex-1 flex-col items-start justify-center text-left">
              <div className="text-[46px] leading-[52px] font-light tracking-[-0.03em] animate-value-in">
                {loading ? <LoadingDots /> : emptyHint ?? <BigAmount value={front.netWorth} />}
              </div>
            </div>

            {/* Period switcher: 1D / 1W / 1M / 1Y, stacked down the right side. Shown only once the values have loaded. */}
            {!loading && (
              <div
                role="group"
                aria-label="Change period"
                className={`animate-value-in absolute right-3 top-1/2 flex -translate-y-1/2 flex-col items-stretch gap-0.5 rounded-full bg-white/10 p-0.5 transition-opacity duration-300 ${active === 0 && !privacyMode ? '' : 'pointer-events-none'} ${active === 0 ? '' : 'opacity-0'}`}
              >
                {(['1D', '1W', '1M', '1Y'] as const).map((k) => {
                  const enabled = hasPeriod(k);
                  const selected = period === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={!enabled}
                      tabIndex={privacyMode ? -1 : undefined}
                      aria-pressed={selected}
                      onClick={() => setPeriod(k)}
                      className={`rounded-full px-2.5 py-1.5 text-center text-[11px] font-semibold leading-none transition-colors ${
                        selected ? 'bg-[#ece0c2] text-[#16191c] shadow-sm' : 'text-[#ece0c2]/70 hover:bg-white/10'
                      } ${enabled ? '' : 'cursor-not-allowed opacity-40 hover:bg-transparent'}`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            )}

            {!loading && front.shownChange && (
              <div className="mt-auto flex items-center gap-2.5 text-[13px] text-[#ece0c2]/65 pb-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap bg-white/10 ${
                    front.shownChange.positive ? 'text-[#86efac]' : 'text-[#fca5a5]'
                  }`}
                >
                  <TrendArrow up={front.shownChange.positive} />
                  {front.shownChange.amount}
                  <span className="hidden min-[370px]:inline"> · {front.shownChange.percent}</span>
                </span>
                {period !== '1D' && <span className="whitespace-nowrap py-1">{shownLabel}</span>}
              </div>
            )}
            <span className={`${PEEK} text-[#ece0c2] ${caption(0)}`}>Net worth <b className="font-semibold">{loading || privacyMode ? '' : netWorth}</b></span>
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


/** The Net worth card as a real bank / ATM card (shown while the eye is closed). Decorative only:
 *  the number is dots, so nothing about the person's money is shown. */
function AtmFace({ name, number, leaving, animate }: { name: string; number: string; leaving: boolean; animate: boolean }) {
  return (
    <div aria-hidden className={`atm-face font-wallet ${leaving ? 'atm-fade-out' : animate ? 'atm-fade-in' : ''}`}>
      <div className="atm-sheen" />
      <div className="relative h-full p-5 text-[#ece0c2] flex flex-col">
        {/* top row: brand, card type, contactless */}
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[17px] font-semibold tracking-[0.22em] text-[#f3e6c0]">AURAFIN</div>
            <div className="mt-0.5 text-[9px] font-medium tracking-[0.32em] text-[#ece0c2]/60">NET WORTH · PLATINUM</div>
          </div>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ece0c2" strokeOpacity="0.85" strokeWidth="1.8" strokeLinecap="round">
            <path d="M7 8.5c1.6 2 1.6 5 0 7" />
            <path d="M10.8 6.3c2.8 3.3 2.8 8.1 0 11.4" />
            <path d="M14.6 4.2c4 4.7 4 10.9 0 15.6" />
          </svg>
        </div>

        {/* chip + hologram */}
        <div className="mt-3 flex items-center gap-3">
          <svg aria-hidden viewBox="0 0 46 36" className="h-[34px] w-[44px] drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.5)]">
            <defs>
              <linearGradient id="atmChipGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#F6E6A6" />
                <stop offset="0.35" stopColor="#DDB95E" />
                <stop offset="0.65" stopColor="#B8902F" />
                <stop offset="1" stopColor="#E9CF86" />
              </linearGradient>
              <clipPath id="atmChipClip"><rect x="0.5" y="0.5" width="45" height="35" rx="6.5" /></clipPath>
            </defs>
            <rect x="0.5" y="0.5" width="45" height="35" rx="6.5" fill="url(#atmChipGold)" />
            <g clipPath="url(#atmChipClip)" fill="none" stroke="#7A5A14" strokeOpacity="0.65" strokeWidth="0.9" strokeLinecap="round">
              <path d="M0 12H16M0 18H16M0 24H16M30 12H46M30 18H46M30 24H46" />
              <path d="M23 0V10M23 26V36" />
              <rect x="16" y="10" width="14" height="16" rx="3.2" />
            </g>
          </svg>
          <span className="atm-holo block h-[22px] w-[30px] rounded-[5px] border border-white/30" />
        </div>

        {/* embossed card number (decorative, see makeCardNumber) */}
        <div
          className="atm-emboss mt-auto whitespace-nowrap font-semibold leading-none"
          style={{ fontFamily: '"OCR A Std","Courier New",ui-monospace,monospace', fontSize: 'clamp(15px, 5.6vw, 22px)', letterSpacing: '0.12em', fontVariantNumeric: 'tabular-nums' }}
        >
          {number}
        </div>

        {/* holder, expiry, network mark */}
        <div className="mt-3 flex items-end justify-between pb-0.5">
          <div className="min-w-0">
            <div className="text-[8px] font-medium tracking-[0.3em] text-[#ece0c2]/55">CARDHOLDER</div>
            <div className="atm-emboss max-w-[190px] truncate text-[13px] font-semibold uppercase tracking-[0.14em]">{name}</div>
          </div>
          <div className="mx-3 shrink-0 text-center">
            <div className="text-[7px] font-medium tracking-[0.26em] text-[#ece0c2]/55">VALID THRU</div>
            <div className="atm-emboss text-[13px] font-semibold tracking-[0.1em]">12/30</div>
          </div>
          <div className="relative h-[28px] w-[44px] shrink-0">
            <span className="absolute left-0 top-0 h-[28px] w-[28px] rounded-full bg-[#d9b25a]/90" />
            <span className="absolute right-0 top-0 h-[28px] w-[28px] rounded-full bg-[#7fb99a]/85 mix-blend-screen" />
          </div>
        </div>
      </div>
    </div>
  );
}


/**
 * A decorative 16-digit card number, "9xxx xxxx xxxx xxxx". It is made from the account id only (so it is
 * the same every time and on every device) and has nothing to do with money or any real card. It starts
 * with 9 and is not checksum-valid on purpose, so it can never be mistaken for a real payment card.
 */
function makeCardNumber(seed: string): string {
  let h = 2166136261 >>> 0; // FNV-1a
  const next = () => {
    h ^= h >>> 15;
    h = Math.imul(h, 2246822519) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 3266489917) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  };
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let digits = '9';
  while (digits.length < 16) digits += String(next()).padStart(10, '0').slice(-5);
  digits = digits.slice(0, 16);
  return digits.match(/.{4}/g)!.join(' ');
}
