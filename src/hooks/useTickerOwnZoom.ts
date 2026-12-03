import { useEffect, useRef, useState, type RefObject } from 'react';

const KEY = 'aurafin:tickerZoom';
const MIN = 0.8;
const MAX = 1.8;
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n * 100) / 100));

/**
 * Own zoom for the indices strip. Click the strip, then zoom (Ctrl +/- /
 * Ctrl+wheel / Ctrl+0): only the strip zooms, the rest of the page stays put.
 * Click anywhere else and zoom goes back to normal browser zoom.
 */
export function useTickerOwnZoom(ref: RefObject<HTMLElement | null>) {
  const [zoom, setZoom] = useState(() => {
    try {
      const v = Number(localStorage.getItem(KEY));
      return v ? clamp(v) : 1;
    } catch {
      return 1;
    }
  });
  const [active, setActive] = useState(false);
  const activeRef = useRef(false);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    const set = (z: number) => {
      const v = clamp(z);
      setZoom(v);
      try { localStorage.setItem(KEY, String(v)); } catch { /* best effort */ }
    };
    const onDown = (e: PointerEvent) => {
      const inside = !!ref.current && ref.current.contains(e.target as Node);
      activeRef.current = inside;
      setActive(inside);
    };
    const onWheel = (e: WheelEvent) => {
      if (!activeRef.current || !e.ctrlKey) return;
      e.preventDefault();
      set(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    };
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current || !(e.ctrlKey || e.metaKey)) return;
      if (e.key === '+' || e.key === '=') set(zoomRef.current + 0.1);
      else if (e.key === '-' || e.key === '_') set(zoomRef.current - 0.1);
      else if (e.key === '0') set(1);
      else return;
      e.preventDefault();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [ref]);

  return { zoom, active };
}
