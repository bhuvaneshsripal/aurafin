import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Height (CSS px) that makes the Settings menu end right under the row marked `data-menu-end`, so
 * both Settings panes can use it: the rest of the menu scrolls inside, and the page scrolls on to the
 * footer. Laptop/desktop only; undefined on phones. `menu` must be positioned (`relative`).
 */
export function useMenuHeight(menu: RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    const measure = () => {
      const nav = menu.current;
      const end = nav?.querySelector<HTMLElement>('[data-menu-end]');
      if (!nav || !end || !wide.matches || !end.offsetHeight) return setHeight(undefined);
      // offset* values ignore CSS zoom and how far the menu is scrolled. The last term is the border.
      setHeight(end.offsetTop + end.offsetHeight + nav.offsetHeight - nav.clientHeight);
    };
    measure();
    // The profile block above the rows can change height (photo or name arriving).
    const ro = new ResizeObserver(measure);
    if (menu.current?.firstElementChild) ro.observe(menu.current.firstElementChild);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [menu]);

  return height;
}
