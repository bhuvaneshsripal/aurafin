import { useEffect } from 'react';

/**
 * Keeps the desktop top bar (indices strip, search, Add…) at a constant size when the page is
 * zoomed: browser zoom (Ctrl +/- / Ctrl+wheel) AND Settings → Screen size (`--app-zoom`).
 *
 * A web page can't opt one element out of browser zoom, so this works out the current browser
 * zoom level and publishes its inverse as `--bar-zoom` on <html>; index.css applies it, together
 * with the Screen-size correction, as a CSS `zoom` on `#app-topbar` (md+ only). Phones are
 * unaffected: pinch-zoom doesn't change devicePixelRatio.
 *
 * Browser zoom = devicePixelRatio / baseline, where the baseline is the DPR at 100% (1 on a
 * normal screen, 1.25 on a 125% Windows display…). The baseline is worked out from the window's
 * outer/inner width ratio and remembered per physical screen, so reloading while already zoomed
 * (or with a side panel open) still works.
 */
export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const OS_SCALES = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3];
const KEY = 'aurafin:baseDpr';

/** Baseline DPR (the DPR at 100% browser zoom) from what the window reports. Pure, for testing. */
export function pickBaseDpr(dpr: number, outerW: number, innerW: number, stored: number | null): { base: number; trusted: boolean } {
  const est = innerW > 0 && outerW > 0 ? outerW / innerW : NaN;
  let best: { step: number; os: number; off: number } | null = null;
  for (const step of ZOOM_STEPS) {
    for (const os of OS_SCALES) {
      if (Math.abs(step * os - dpr) / dpr > 0.012) continue;
      // How far this (zoom, OS scale) guess is from the measured ratio, in relative terms.
      const off = Number.isFinite(est) ? Math.abs(Math.log(step / est)) : 0.5 + Math.abs(Math.log(step));
      if (!best || off < best.off) best = { step, os, off };
    }
  }
  // The measured ratio is close to a real zoom step (browser chrome, scrollbars and borders move it a few %).
  if (best && Number.isFinite(est) && best.off < 0.09) return { base: best.os, trusted: true };
  if (stored) return { base: stored, trusted: false };
  // Unknown: assume the page is at 100% (nothing to compensate), unless the DPR is clearly a zoomed value.
  return { base: best && best.off < 0.4 ? best.os : dpr, trusted: false };
}

function storeKey(): string {
  // Physical screen size doesn't change with zoom (CSS size × DPR), unlike screen.width alone.
  const dpr = window.devicePixelRatio || 1;
  return `${KEY}:${Math.round((screen.width * dpr) / 10)}x${Math.round((screen.height * dpr) / 10)}`;
}

function readStored(): number | null {
  try {
    const v = Number(localStorage.getItem(storeKey()));
    return v > 0.5 && v < 5 ? v : null;
  } catch {
    return null;
  }
}

export function useTopbarZoomLock() {
  useEffect(() => {
    const root = document.documentElement;
    const { base, trusted } = pickBaseDpr(window.devicePixelRatio || 1, window.outerWidth, window.innerWidth, readStored());
    if (trusted) {
      try { localStorage.setItem(storeKey(), String(base)); } catch { /* best effort */ }
    }
    const apply = () => {
      const z = (window.devicePixelRatio || 1) / base;
      if (Math.abs(z - 1) < 0.02) root.style.removeProperty('--bar-zoom');
      else root.style.setProperty('--bar-zoom', (1 / z).toFixed(4));
    };
    apply();
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      root.style.removeProperty('--bar-zoom');
    };
  }, []);
}
