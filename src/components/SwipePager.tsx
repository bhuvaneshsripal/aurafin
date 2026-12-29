import { Suspense, memo, startTransition, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { startsInSideScroller } from '../hooks/useHorizontalSwipe';
import { isReordering } from '../hooks/useCardReorder';

/** A tab's content. Memoised so that showing the neighbour mid-swipe doesn't redraw the tab already on screen. */
const Pane = memo(function Pane({ tab, render }: { tab: string; render: (tab: any) => ReactNode }) {
  return <Suspense fallback={null}>{render(tab)}</Suspense>;
});

/**
 * Phone: tabs that follow the finger. While dragging sideways the neighbouring tab is visible beside
 * the current one; letting go past a third of the screen (or with a quick flick) moves to it,
 * otherwise it glides back. Tapping the tab strip keeps the usual short slide.
 */
export default function SwipePager<T extends string>({
  order,
  value,
  onChange,
  render,
  enabled,
  className = '',
}: {
  order: readonly T[];
  value: T;
  onChange: (next: T) => void;
  render: (tab: T) => ReactNode;
  enabled?: () => boolean;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState<{ tab: T; side: 1 | -1; top: number } | null>(null);
  const swiped = useRef<T | null>(null);
  const prev = useRef(value);
  const slide = useRef('');
  if (prev.current !== value) {
    const dir = order.indexOf(value) > order.indexOf(prev.current) ? 'next' : 'prev';
    slide.current = swiped.current === value ? '' : `animate-tab-slide-${dir}`;
    swiped.current = null;
    prev.current = value;
  }

  const live = useRef({ order, value, onChange, enabled });
  live.current = { order, value, onChange, enabled };

  // The new tab is in place: drop the drag offset before the screen is painted.
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (track) track.style.transition = track.style.transform = track.style.willChange = '';
    setPeek(null);
    if (swiped.current === null) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [value]);

  useEffect(() => {
    let start: { x: number; y: number; t: number } | null = null;
    let target: { tab: T; side: 1 | -1 } | null = null;
    let dragging = false;
    let settling = false;
    let dx = 0;
    let timer = 0;

    const move = (x: number, animate: boolean) => {
      const track = trackRef.current;
      if (!track) return;
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.style.transition = animate && !still ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      track.style.willChange = 'transform';
      track.style.transform = `translate3d(${x}px,0,0)`;
    };
    const rest = () => {
      const track = trackRef.current;
      if (track) track.style.transition = track.style.transform = track.style.willChange = '';
      setPeek(null);
      settling = false;
    };
    const settle = (commit: boolean) => {
      const width = rootRef.current?.clientWidth ?? window.innerWidth;
      const to = commit ? target : null;
      settling = true;
      move(to ? -to.side * width : 0, true);
      timer = window.setTimeout(() => {
        if (!to) return rest();
        settling = false;
        swiped.current = to.tab;
        window.scrollTo({ top: 0, behavior: 'instant' });
        live.current.onChange(to.tab);
      }, 230);
    };

    const onStart = (e: TouchEvent) => {
      start = null;
      if (settling || e.touches.length !== 1 || !window.matchMedia('(max-width: 767.98px)').matches) return;
      if (live.current.enabled && !live.current.enabled()) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]') || startsInSideScroller(e.target)) return;
      const t = e.touches[0];
      if (t.clientX < 16 || t.clientX > window.innerWidth - 16) return; // system back gesture
      start = { x: t.clientX, y: t.clientY, t: e.timeStamp };
      target = null;
      dragging = false;
      dx = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1 || isReordering()) return onCancel();
      dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!dragging) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) start = null; // a vertical scroll
        if (!start || Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        dragging = true;
      }
      const { order: o, value: cur } = live.current;
      const side = dx < 0 ? 1 : -1;
      const tab = o[o.indexOf(cur) + side];
      if (tab === undefined) {
        target = null;
        setPeek(null);
        move(dx * 0.2, false); // no tab that way: resist
        return;
      }
      if (target?.tab !== tab) {
        target = { tab, side };
        const top = Math.max(0, -(rootRef.current?.getBoundingClientRect().top ?? 0));
        move(dx, false);
        // Low priority: building the next tab must not hold up the finger.
        startTransition(() => setPeek({ tab, side, top }));
        return;
      }
      move(dx, false);
    };
    const onEnd = (e: TouchEvent) => {
      if (!start) return;
      const speed = Math.abs(dx) / Math.max(1, e.timeStamp - start.t);
      start = null;
      if (!dragging) return;
      const width = rootRef.current?.clientWidth ?? window.innerWidth;
      const rightWay = !!target && Math.sign(dx) === -target.side;
      settle(rightWay && (Math.abs(dx) > width * 0.25 || (speed > 0.5 && Math.abs(dx) > 40)));
    };
    const onCancel = () => {
      start = null;
      if (dragging) settle(false);
      dragging = false;
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, []);

  // Panes are keyed by tab, so the previewed one stays mounted when it becomes current (no flash).
  const panes = peek && peek.tab !== value ? [value, peek.tab] : [value];
  return (
    <div ref={rootRef} className="relative min-h-[calc(100dvh-15rem)] [overflow-x:clip] max-md:[touch-action:pan-y_pinch-zoom]">
      <div ref={trackRef} className="relative">
        {panes.map((tab) => {
          const beside = tab !== value;
          return (
            <div
              key={tab}
              aria-hidden={beside || undefined}
              className={`${className} ${beside ? 'pointer-events-none absolute w-full' : slide.current}`}
              style={beside ? { top: peek!.top, left: `calc(${peek!.side * 100}% + ${peek!.side * 16}px)` } : undefined}
            >
              <Pane tab={tab} render={render} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
