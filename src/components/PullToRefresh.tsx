import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { isReordering } from '../hooks/useCardReorder';
import { ArrowDown, Loader2, RefreshCw } from 'lucide-react';
import { useLivePricesStore } from '../store/livePricesStore';
import { requestPriceRefresh } from '../utils/refreshPrices';
import { formatUpdatedTime } from './ui/LastUpdated';
import { cn } from './ui';

/** How far (px, after damping) the page must be pulled before letting go refreshes. */
const THRESHOLD = 64;
/** The most the page follows the finger. */
const MAX_PULL = 96;
/** Keep the spinner up at least this long so a fast refresh is still visible. */
const MIN_SPIN_MS = 600;

/** When quotes last arrived (null until the first live price). */
export function useQuotesUpdatedAt() {
  return useLivePricesStore((s) => s.pricesUpdatedAt ?? s.lastUpdated);
}

/** Shared "refresh the prices now" action with a busy flag. */
export function useRefreshPrices() {
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    const started = Date.now();
    try {
      await requestPriceRefresh();
      const rest = MIN_SPIN_MS - (Date.now() - started);
      if (rest > 0) await new Promise((r) => setTimeout(r, rest));
    } finally {
      busy.current = false;
      setRefreshing(false);
    }
  }, []);
  return { refreshing, refresh };
}

/** True while an overlay (modal, sheet, search) is holding the page still: no pulling then. */
export const pageIsLocked = () => getComputedStyle(document.documentElement).overflowY === 'hidden';

/** True when the touch started inside something that scrolls on its own (a chip row, a table, a modal body). */
export function insideScroller(el: EventTarget | null): boolean {
  let n = el instanceof Element ? el : null;
  while (n && n !== document.documentElement && n !== document.body) {
    const cs = getComputedStyle(n);
    const y = /(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight;
    const x = /(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth;
    if (y || x) return true;
    n = n.parentElement;
  }
  return false;
}

/**
 * Pull down from the top of the page to refresh the live prices. Touch screens only; on a computer the
 * "Updated" button next to the page title does the same thing.
 *
 * It listens on the document (so any part of the page can be dragged) but only starts when the page is
 * scrolled to the very top, the finger moves mostly downwards and nothing else (an overlay, a
 * horizontally scrolling strip) wants the gesture. While pulling it also cancels the browser's own
 * pull-to-refresh, which would reload the whole app instead.
 */
export default function PullToRefresh({ children, className }: { children: ReactNode; className?: string }) {
  const { refreshing, refresh } = useRefreshPrices();
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const pullRef = useRef(0);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const busyRef = useRef(false);
  busyRef.current = refreshing;

  useEffect(() => {
    let startY = 0;
    let startX = 0;
    let armed = false;
    let active = false;

    const setDistance = (v: number) => {
      pullRef.current = v;
      setPull(v);
    };
    const reset = () => {
      armed = false;
      active = false;
      setDragging(false);
      setDistance(0);
    };

    const onStart = (e: TouchEvent) => {
      armed = false;
      active = false;
      if (e.touches.length !== 1 || busyRef.current) return;
      if ((document.scrollingElement?.scrollTop ?? window.scrollY) > 0) return;
      if (pageIsLocked() || insideScroller(e.target)) return;
      const ae = document.activeElement;
      if (ae instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      armed = true;
    };

    const onMove = (e: TouchEvent) => {
      if (!armed) return;
      if (isReordering()) return reset();
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;
      if (!active) {
        // Decide the gesture's direction once: up or sideways means this isn't a pull.
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
          armed = false;
          return;
        }
        active = true;
        setDragging(true);
      }
      if ((document.scrollingElement?.scrollTop ?? window.scrollY) > 0) {
        reset();
        return;
      }
      if (e.cancelable) e.preventDefault();
      // Rubber-band: the page follows at about half the finger's speed.
      setDistance(Math.min(MAX_PULL, Math.max(0, dy * 0.5)));
    };

    const onEnd = () => {
      if (!armed) return;
      const reached = active && pullRef.current >= THRESHOLD;
      armed = false;
      active = false;
      setDragging(false);
      setDistance(0);
      if (reached) void refreshRef.current();
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', reset, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', reset);
    };
  }, []);

  // While refreshing the spinner holds a fixed height; while pulling it follows the finger.
  const height = refreshing ? 44 : pull;
  const ready = pull >= THRESHOLD;
  return (
    <div className={className}>
      <div
        aria-hidden={height === 0}
        className={cn('flex items-center justify-center overflow-hidden text-muted', !dragging && 'transition-[height] duration-200')}
        style={{ height }}
      >
        {height > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
            {refreshing ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Refreshing…
              </>
            ) : (
              <>
                <ArrowDown size={14} className={cn('transition-transform', ready && 'rotate-180')} />
                {ready ? 'Release to refresh' : 'Pull down to refresh'}
              </>
            )}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * "↻ Updated 12:58": when the prices on this page last arrived. Tapping it refreshes them now, which is
 * the way to do it with a mouse (touch screens can also pull down).
 */
export function UpdatedStamp({ className }: { className?: string }) {
  const updatedAt = useQuotesUpdatedAt();
  const { refreshing, refresh } = useRefreshPrices();
  const time = formatUpdatedTime(updatedAt);
  return (
    <button
      type="button"
      onClick={() => void refresh()}
      disabled={refreshing}
      title="Refresh prices"
      aria-label={time ? `Prices updated ${time}. Refresh now` : 'Refresh prices'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-muted hover:text-ink hover:bg-surface-hover transition-colors disabled:opacity-70',
        className
      )}
    >
      <RefreshCw size={12} className={refreshing ? 'animate-spin' : undefined} aria-hidden />
      <span className="font-numeric whitespace-nowrap">{refreshing ? 'Refreshing…' : time ? `Updated ${time}` : 'Refresh'}</span>
    </button>
  );
}
