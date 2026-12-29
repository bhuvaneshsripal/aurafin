import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw } from 'lucide-react';
import { insideScroller, pageIsLocked } from './PullToRefresh';
import { isReordering } from '../hooks/useCardReorder';

/** Finger travel (after damping) needed before letting go refreshes. */
const THRESHOLD = 64;
const MAX_PULL = 96;
/** Wheel / trackpad travel needed. High enough that one stray notch does nothing. */
const WHEEL_THRESHOLD = 240;
/** A wheel gesture ends after this long without an event. */
const WHEEL_IDLE_MS = 220;
const MIN_SPIN_MS = 700;

const atTop = () => (document.scrollingElement?.scrollTop ?? window.scrollY) <= 0;

/**
 * Pull-to-refresh for the Overview page: drag down with a finger, or keep scrolling up with a mouse or
 * trackpad once the page is already at the top.
 *
 * A small round badge floats over the page, so nothing in the layout moves. While dragging it is moved
 * directly through its style (no React re-render per frame), which keeps it smooth on a heavy page.
 */
export default function OverviewPullRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const badge = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const [refreshing, setRefreshing] = useState(false);
  const action = useRef(onRefresh);
  action.current = onRefresh;

  useEffect(() => {
    let alive = true;
    let busy = false;

    /** Place the badge for a pull of `distance` px; `smooth` animates the change. */
    const show = (distance: number, smooth: boolean) => {
      const el = badge.current;
      if (!el || !icon.current) return;
      if (distance > 0) {
        // Just below the top bar (and the phone index strip), centred on the page content.
        const bar = document.getElementById('app-topbar')?.getBoundingClientRect().bottom ?? 0;
        const strip = document.getElementById('app-marquee')?.getBoundingClientRect().bottom ?? 0;
        const main = document.getElementById('main-content')?.getBoundingClientRect();
        el.style.top = `${Math.max(0, bar, strip)}px`;
        el.style.left = `${main ? main.left + main.width / 2 : window.innerWidth / 2}px`;
      }
      el.style.transition = smooth ? 'transform .25s ease, opacity .25s ease' : 'none';
      el.style.transform = `translate(-50%, ${distance > 0 ? distance - 36 : -36}px)`;
      el.style.opacity = String(Math.min(1, distance / 32));
      el.style.color = distance >= THRESHOLD ? 'var(--color-brand-600)' : '';
      icon.current.style.transform = `rotate(${distance * 3}deg)`;
    };

    const run = async () => {
      if (busy) return;
      busy = true;
      setRefreshing(true);
      show(THRESHOLD, true);
      const started = Date.now();
      try {
        await action.current();
      } catch {
        // A failed fetch keeps the old figures; the page's own status shows it.
      }
      await new Promise((r) => setTimeout(r, Math.max(0, MIN_SPIN_MS - (Date.now() - started))));
      busy = false;
      if (!alive) return;
      setRefreshing(false);
      show(0, true);
    };

    /* Touch */
    let startX = 0;
    let startY = 0;
    let armed = false;
    let active = false;
    let pull = 0;
    const cancel = () => {
      armed = false;
      active = false;
      pull = 0;
      if (!busy) show(0, true);
    };
    const onStart = (e: TouchEvent) => {
      armed = false;
      active = false;
      pull = 0;
      if (busy || e.touches.length !== 1 || !atTop() || pageIsLocked() || insideScroller(e.target)) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      armed = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!armed) return;
      if (e.touches.length !== 1 || isReordering() || !atTop()) return cancel();
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (!active) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
          armed = false;
          return;
        }
        active = true;
      }
      if (e.cancelable) e.preventDefault(); // stop the browser reloading the whole app
      pull = Math.min(MAX_PULL, Math.max(0, dy * 0.5));
      show(pull, false);
    };
    const onEnd = () => {
      if (!armed) return;
      if (active && pull >= THRESHOLD) {
        armed = false;
        active = false;
        void run();
      } else cancel();
    };

    /* Mouse wheel / trackpad */
    let travel = 0;
    let blocked = false;
    let last = 0;
    let idle: number | undefined;
    const onWheel = (e: WheelEvent) => {
      const fresh = e.timeStamp - last > WHEEL_IDLE_MS;
      last = e.timeStamp;
      // A gesture that began lower down the page (including its momentum) never refreshes.
      if (fresh) {
        travel = 0;
        blocked = !atTop();
      }
      if (blocked || busy) return;
      if (e.ctrlKey || e.deltaY >= 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !atTop() || pageIsLocked() || insideScroller(e.target)) {
        if (travel > 0) show(0, true);
        travel = 0;
        return;
      }
      travel += -e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      window.clearTimeout(idle);
      if (travel >= WHEEL_THRESHOLD) {
        travel = 0;
        blocked = true;
        void run();
        return;
      }
      show((travel / WHEEL_THRESHOLD) * THRESHOLD * 0.95, true);
      idle = window.setTimeout(() => {
        travel = 0;
        if (!busy) show(0, true);
      }, WHEEL_IDLE_MS);
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', cancel, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      alive = false;
      window.clearTimeout(idle);
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', cancel);
      window.removeEventListener('wheel', onWheel);
    };
  }, []);

  return createPortal(
    <div
      ref={badge}
      role="status"
      className="fixed z-[80] grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-muted shadow-md pointer-events-none"
      style={{ top: 0, left: '50%', opacity: 0, transform: 'translate(-50%, -36px)', willChange: 'transform, opacity' }}
    >
      <span ref={icon} className="grid place-items-center">
        <RefreshCw size={16} className={refreshing ? 'animate-spin' : undefined} aria-hidden />
      </span>
      <span className="sr-only">{refreshing ? 'Refreshing' : ''}</span>
    </div>,
    document.body,
  );
}
