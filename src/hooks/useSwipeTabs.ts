import { useLayoutEffect, useRef } from 'react';
import { useHorizontalSwipe } from './useHorizontalSwipe';

/**
 * Phone: swipe sideways anywhere on the page to move to the next / previous tab, and the new tab's
 * content slides in from the side it lives on (same feel as Wealth and Watchlist).
 *
 * Use the returned `slideCls` together with `key={tab}` on the element wrapping the tab's content:
 *   const { slideCls } = useSwipeTabs(['a', 'b'], tab, setTab);
 *   <div key={tab} className={slideCls}>…</div>
 * Works for taps on the tab strip too (the direction follows the tab order).
 */
export function useSwipeTabs<T extends string>(
  order: readonly T[],
  tab: T,
  setTab: (next: T) => void,
  opts: { enabled?: () => boolean } = {}
) {
  const slide = useRef<{ tab: T; idx: number; dir: 'next' | 'prev'; animate: boolean }>({
    tab,
    idx: order.indexOf(tab),
    dir: 'next',
    animate: false,
  });
  if (slide.current.tab !== tab) {
    const idx = order.indexOf(tab);
    slide.current = { tab, idx, dir: idx >= slide.current.idx ? 'next' : 'prev', animate: true };
  }
  const slideCls = slide.current.animate
    ? slide.current.dir === 'next'
      ? 'animate-tab-slide-next'
      : 'animate-tab-slide-prev'
    : '';

  const live = useRef({ order, tab, setTab, enabled: opts.enabled });
  live.current = { order, tab, setTab, enabled: opts.enabled };

  // The whole page area, so a swipe in the empty space under short content also works.
  const areaRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    areaRef.current = document.getElementById('main-content');
  }, []);

  // A new tab always opens from the top of the page, not at the old tab's scroll depth.
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [tab]);

  useHorizontalSwipe(areaRef, {
    enabled: () => !live.current.enabled || live.current.enabled(),
    onSwipe: (dir) => {
      const { order: o, tab: cur, setTab: set } = live.current;
      const next = o[o.indexOf(cur) + (dir === 'next' ? 1 : -1)];
      if (next) set(next);
    },
  });

  return { slideCls };
}
