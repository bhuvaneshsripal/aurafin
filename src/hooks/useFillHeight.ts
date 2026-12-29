import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Height that makes `box` end exactly at the bottom of the window (laptop/desktop only), leaving
 * room for `footer` under it, so the page itself doesn't scroll and the panes inside scroll instead.
 * Measured rather than a fixed calc() because the header, banners and Settings → Screen size (CSS
 * zoom) all change where the box starts. Undefined on phones.
 */
export function useFillHeight(box: RefObject<HTMLElement | null>, footer: RefObject<HTMLElement | null>, min = 320) {
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    const measure = () => {
      const el = box.current;
      const main = el?.closest('main');
      if (!el || !main || !wide.matches || !el.offsetWidth) return setHeight(undefined);
      const rect = el.getBoundingClientRect();
      const zoom = rect.width / el.offsetWidth || 1;
      const below = footer.current ? footer.current.getBoundingClientRect().bottom - rect.bottom : 0;
      const free = window.innerHeight - (rect.top + window.scrollY) - below;
      setHeight(Math.max(min, Math.floor(free / zoom - parseFloat(getComputedStyle(main).paddingBottom))));
    };
    measure();
    // Banners appearing, or the header changing size, move the box.
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [box, footer, min]);

  return height;
}
