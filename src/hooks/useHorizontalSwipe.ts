import { useEffect, useRef, type RefObject } from 'react';
import { isReordering } from './useCardReorder';

interface Options {
  /** Called with 'next' for a swipe to the left (finger moves left) and 'prev' for a swipe right. */
  onSwipe: (dir: 'next' | 'prev') => void;
  /** Return false to ignore swipes right now (e.g. an edit mode is on). */
  enabled?: () => boolean;
}

const MIN_DX = 48; // px the finger must travel sideways
const DOMINANCE = 1.4; // sideways travel must beat vertical travel by this factor
const MAX_MS = 1100;
const EDGE = 16; // ignore swipes that start at the screen edge (system back gesture)

/** True when the touch started somewhere that handles sideways movement itself. */
export function startsInSideScroller(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.documentElement) {
    if (el instanceof HTMLElement) {
      const tag = el.tagName;
      // Popups, sheets and dialogs own their gestures.
      if (el.getAttribute('role') === 'dialog' || el.getAttribute('role') === 'alertdialog' || el.getAttribute('aria-modal') === 'true') return true;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
      if (el.dataset.noSwipe !== undefined || el.getAttribute('role') === 'tablist' || el.getAttribute('role') === 'slider') return true;
      if (el.scrollWidth > el.clientWidth + 1) {
        const ox = getComputedStyle(el).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Phone-only sideways swipe. It listens on the whole screen (not just the page's own box), so a
 * swipe that starts in blank space — under short content, beside it, or on the page margins —
 * changes the page too. It never blocks scrolling (all listeners are passive) and only fires on
 * touch-end for a clearly horizontal, quick, single-finger swipe that did not begin on a tab
 * strip, input, side-scrolling table, dialog or the screen edge.
 * `_ref` is kept so existing callers keep working; it is no longer needed.
 */
export function useHorizontalSwipe(_ref: RefObject<HTMLElement | null> | undefined, { onSwipe, enabled }: Options) {
  const latest = useRef({ onSwipe, enabled });
  latest.current = { onSwipe, enabled };

  useEffect(() => {
    const el: Document = document;
    let s: { x: number; y: number; t: number } | null = null;

    const onStart = (e: TouchEvent): void => {
      s = null;
      if (e.touches.length !== 1) return;
      if (!window.matchMedia('(max-width: 767.98px)').matches) return;
      if (latest.current.enabled && !latest.current.enabled()) return;
      const t = e.touches[0];
      if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return; // a popup / sheet is open
      if (startsInSideScroller(e.target)) return;
      // A text selection in progress shouldn't turn into a page change.
      if (window.getSelection()?.toString()) return;
      s = { x: t.clientX, y: t.clientY, t: e.timeStamp };
    };
    const onEnd = (e: TouchEvent): void => {
      if (!s) return;
      const start = s;
      s = null;
      if (e.touches.length > 0 || isReordering()) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) < MIN_DX) return;
      if (Math.abs(dx) < Math.abs(dy) * DOMINANCE) return;
      if (e.timeStamp - start.t > MAX_MS) return;
      if (latest.current.enabled && !latest.current.enabled()) return;
      try { navigator.vibrate?.(6); } catch { /* haptics are best-effort */ }
      latest.current.onSwipe(dx < 0 ? 'next' : 'prev');
    };
    const cancel = () => {
      s = null;
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchend', onEnd, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', cancel);
    };
  }, []);
}
