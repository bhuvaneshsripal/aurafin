import { useEffect, type RefObject } from 'react';

/**
 * Makes a horizontally scrollable row (chip bars, tab strips) easy to move with a mouse:
 *  - press and drag (also works after a double-click) to pan it left/right,
 *  - the mouse wheel / trackpad vertical scroll moves it sideways while the pointer is over it.
 * Touch screens keep their normal native swipe. A drag never counts as a click on a chip,
 * and at either end the wheel hands scrolling back to the page, so nothing gets stuck.
 */
export function useDragScroll(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    let down = false;
    let moved = false;
    let startX = 0;
    let startLeft = 0;
    let pointerId = -1;
    const THRESHOLD = 4;

    const canScroll = () => el.scrollWidth > el.clientWidth + 1;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !canScroll()) return;
      down = true;
      moved = false;
      startX = e.clientX;
      startLeft = el.scrollLeft;
      pointerId = e.pointerId;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) < THRESHOLD) return;
      if (!moved) {
        moved = true;
        el.setPointerCapture?.(pointerId);
        el.style.cursor = 'grabbing';
        el.style.userSelect = 'none';
      }
      el.scrollLeft = startLeft - dx;
      e.preventDefault();
    };
    const end = (e: PointerEvent) => {
      if (!down || e.pointerId !== pointerId) return;
      down = false;
      if (moved) {
        el.releasePointerCapture?.(pointerId);
        el.style.cursor = '';
        el.style.userSelect = '';
      }
    };
    // a drag must not "click" the chip it ended on
    const onClickCapture = (e: MouseEvent) => {
      if (!moved) return;
      e.preventDefault();
      e.stopPropagation();
      moved = false;
    };
    const onDragStart = (e: Event) => e.preventDefault();
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || !canScroll()) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; // already a sideways gesture
      const max = el.scrollWidth - el.clientWidth;
      const next = Math.max(0, Math.min(max, el.scrollLeft + e.deltaY));
      if (next === el.scrollLeft) return; // at an end: let the page scroll
      el.scrollLeft = next;
      e.preventDefault();
    };

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', onClickCapture, true);
    el.addEventListener('dragstart', onDragStart);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.removeEventListener('click', onClickCapture, true);
      el.removeEventListener('dragstart', onDragStart);
      el.removeEventListener('wheel', onWheel);
      el.style.cursor = '';
      el.style.userSelect = '';
    };
  }, [ref, enabled]);
}
