import { useEffect } from 'react';

/**
 * Number of overlays (sheets, dialogs, panels) that want the phone bottom bar out of the way.
 * Reference-counted like useBodyScrollLock, so overlays can open and close in any order.
 * The bar listens for the `data-hide-bottom-nav` attribute on <html> (see BottomNav and index.css).
 */
let hideCount = 0;

export function useHideBottomNav(active: boolean) {
  useEffect(() => {
    if (!active) return;
    hideCount += 1;
    document.documentElement.setAttribute('data-hide-bottom-nav', '');
    return () => {
      hideCount = Math.max(0, hideCount - 1);
      if (hideCount === 0) document.documentElement.removeAttribute('data-hide-bottom-nav');
    };
  }, [active]);
}
