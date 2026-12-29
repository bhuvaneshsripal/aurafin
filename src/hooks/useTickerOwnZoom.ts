import { useEffect, useRef, useState, type RefObject } from 'react';

const KEY = 'aurafin:tickerZoom';
const MIN = 0.8;
const MAX = 1.8;
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n * 100) / 100));

/**
 * Own zoom for the indices strip. Point at the strip, then zoom (pinch / Ctrl+wheel /
 * Ctrl +/- / Ctrl+0): only the strip zooms. Move away and zoom goes to the page content again.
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
    const el = ref.current;
    const hover = (inside: boolean) => {
      activeRef.current = inside;
      setActive(inside);
    };
    const onEnter = () => hover(true);
    const onLeave = () => hover(false);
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
    el?.addEventListener('pointerenter', onEnter);
    el?.addEventListener('pointerleave', onLeave);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    return () => {
      el?.removeEventListener('pointerenter', onEnter);
      el?.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [ref]);

  return { zoom, active };
}
