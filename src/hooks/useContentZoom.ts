import { useEffect } from 'react';

const KEY = 'aurafin:contentZoom';
const MIN = 0.8;
const MAX = 1.75;
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n * 1000) / 1000));

/**
 * Computer screens: trackpad pinch, Ctrl+scroll and Ctrl +/-/0 zoom only the page content, so the
 * sidebar, top bar and indices strip keep their normal size. Over the indices strip (marked
 * `data-own-zoom`) the strip handles the zoom itself (see useTickerOwnZoom).
 */
export function useContentZoom() {
  useEffect(() => {
    const root = document.documentElement;
    const desktop = window.matchMedia('(min-width: 768px)');
    let zoom = 1;
    try {
      const saved = Number(localStorage.getItem(KEY));
      if (saved) zoom = clamp(saved);
    } catch { /* storage unavailable */ }

    const set = (z: number) => {
      zoom = clamp(z);
      root.style.setProperty('--content-zoom', String(zoom));
      try { localStorage.setItem(KEY, String(zoom)); } catch { /* best effort */ }
    };
    set(zoom);

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || !desktop.matches) return;
      e.preventDefault(); // stops the browser magnifying the whole window
      if (e.target instanceof Element && e.target.closest('[data-own-zoom]')) return;
      // A pinch sends many small steps, a mouse wheel a few big ones: cap each at 10%.
      set(zoom * Math.min(1.1, Math.max(1 / 1.1, Math.exp(-e.deltaY * 0.01))));
    };
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || !desktop.matches) return;
      const step = e.key === '+' || e.key === '=' ? 0.1 : e.key === '-' || e.key === '_' ? -0.1 : e.key === '0' ? 0 : null;
      if (step === null) return;
      e.preventDefault();
      if (document.querySelector('[data-own-zoom]:hover')) return;
      set(step === 0 ? 1 : zoom + step);
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      root.style.removeProperty('--content-zoom');
    };
  }, []);
}
