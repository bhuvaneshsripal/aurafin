import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const HOLD_MS = 350; // press this long to pick a card up
const DOUBLE_MS = 320; // two taps within this time also pick it up
const SLOP = 8; // px a finger may wobble and still count as a press or tap
const EDGE = 90; // px from the top / bottom of the screen where dragging scrolls the page
const SLIDE: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

let dragging = false;
let droppedAt = 0;
/** True during a card drag (and just after), so page swipes and pull-to-refresh stay out of the way. */
export const isReordering = () => dragging || Date.now() - droppedAt < 300;

/** For lists that run their own drag (the holdings table). */
export const setReordering = (on: boolean) => {
  if (dragging && !on) droppedAt = Date.now();
  dragging = on;
};

const moved = (list: string[], key: string, to: number) => {
  const next = list.filter((k) => k !== key);
  next.splice(to, 0, key);
  return next;
};

/**
 * Reorder a grid of cards: long press a card and drag it, or double tap it first and then drag.
 * The held card follows the pointer and the others slide out of the way. Arrow keys move a focused
 * card. Cards are re-ordered with CSS `order`; give the grid `containerRef` and `relative`.
 */
export function useCardReorder(keys: string[], onReorder: (next: string[]) => Promise<unknown>, enabled = true) {
  const [preview, setPreview] = useState<string[] | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [armedKey, setArmedKey] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastTap = useRef({ key: '', at: 0 });
  const before = useRef<Map<string, DOMRect> | null>(null);
  const follow = useRef<(() => void) | null>(null);
  const cancel = useRef<(() => void) | null>(null);

  // Ignore a preview that no longer matches the cards on screen (one added or removed meanwhile).
  const order = preview && preview.length === keys.length && keys.every((k) => preview.includes(k)) ? preview : keys;

  const cards = () => [...(containerRef.current?.querySelectorAll<HTMLElement>('[data-reorder-key]') ?? [])];
  /** Remembers where every card is drawn, so the next render can slide them from there. */
  const remember = () => {
    before.current = new Map(cards().map((el) => [el.dataset.reorderKey!, el.getBoundingClientRect()]));
  };

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (from) {
      for (const el of cards()) {
        const key = el.dataset.reorderKey!;
        const old = from.get(key);
        if (!old || key === dragKey) continue;
        el.getAnimations().forEach((a) => a.cancel());
        const now = el.getBoundingClientRect();
        const dx = old.left - now.left;
        const dy = old.top - now.top;
        if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], SLIDE);
      }
    }
    follow.current?.(); // the held card's slot may have changed
  }, [order.join(), dragKey]);

  useEffect(() => {
    // Must be non-passive and already in place when the finger lands, or the page scrolls instead.
    const block = (e: TouchEvent) => {
      if (dragging && e.cancelable) e.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false });
    return () => {
      document.removeEventListener('touchmove', block);
      cancel.current?.();
    };
  }, []);

  // A double-tapped card is put down again by tapping elsewhere or pressing Escape.
  useEffect(() => {
    if (!armedKey) return;
    const down = (e: PointerEvent) => {
      const card = (e.target as Element).closest?.<HTMLElement>('[data-reorder-key]');
      if (card?.dataset.reorderKey !== armedKey) setArmedKey(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setArmedKey(null);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', esc);
    };
  }, [armedKey]);

  const save = async (next: string[]) => {
    if (next.join() === keys.join()) return setPreview(null);
    setPreview(next);
    try {
      await onReorder(next);
    } finally {
      // Keep the preview if another move started while this one was saving.
      setPreview((p) => (p === next ? null : p));
    }
  };

  const press = (key: string, e: React.PointerEvent<HTMLElement>) => {
    if (!enabled || e.button !== 0 || !e.isPrimary || cancel.current) return;
    // The card's own buttons keep working as normal.
    if ((e.target as Element).closest('button, a, input, select, textarea')) return;
    const el = e.currentTarget;
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    let x = startX;
    let y = startY;
    let grabX = 0;
    let grabY = 0;
    let held = false;
    let current = order;
    let over = key;
    let frame = 0;
    let timer = 0;

    const place = () => {
      const grid = containerRef.current?.getBoundingClientRect();
      if (!grid) return;
      el.style.transform = `translate(${x - grid.left - grabX - el.offsetLeft}px, ${y - grid.top - grabY - el.offsetTop}px) scale(1.03)`;
    };
    // Uses each card's resting slot (not its sliding position), so cards can't flicker back and forth.
    const hitTest = () => {
      const grid = containerRef.current?.getBoundingClientRect();
      if (!grid) return;
      const px = x - grid.left;
      const py = y - grid.top;
      const target = cards().find(
        (c) => px >= c.offsetLeft && px <= c.offsetLeft + c.offsetWidth && py >= c.offsetTop && py <= c.offsetTop + c.offsetHeight,
      )?.dataset.reorderKey;
      if (!target || target === key) {
        over = key;
        return;
      }
      if (target === over) return;
      over = target;
      remember();
      current = moved(current, key, current.indexOf(target));
      setPreview(current);
    };
    const pickUp = () => {
      held = true;
      dragging = true;
      el.getAnimations().forEach((a) => a.cancel());
      const box = el.getBoundingClientRect();
      grabX = x - box.left;
      grabY = y - box.top;
      follow.current = place;
      setDragKey(key);
      setArmedKey(null);
      el.style.zIndex = '30';
      place();
      window.getSelection()?.removeAllRanges();
      try {
        navigator.vibrate?.(12);
      } catch {
        /* haptics are best-effort */
      }
      frame = requestAnimationFrame(function scroll() {
        const step = y < EDGE ? -10 : y > window.innerHeight - EDGE ? 10 : 0;
        if (step) {
          window.scrollBy(0, step);
          place();
          hitTest();
        }
        frame = requestAnimationFrame(scroll);
      });
    };
    const end = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', abort);
      cancel.current = null;
      follow.current = null;
    };
    const settle = () => {
      dragging = false;
      droppedAt = Date.now();
      const from = el.style.transform;
      el.style.transform = '';
      setDragKey(null);
      const slide = el.animate([{ transform: from }, { transform: 'none' }], SLIDE);
      slide.onfinish = slide.oncancel = () => {
        el.style.zIndex = '';
      };
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      x = ev.clientX;
      y = ev.clientY;
      if (held) {
        place();
        hitTest();
      } else if (Math.hypot(x - startX, y - startY) > SLOP) {
        // Moved before the hold finished: a scroll or swipe. A double-tapped card starts moving.
        if (armedKey === key) pickUp();
        else end();
      }
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      end();
      if (held) {
        settle();
        void save(current);
        return;
      }
      const now = Date.now();
      if (lastTap.current.key === key && now - lastTap.current.at < DOUBLE_MS) {
        setArmedKey((a) => (a === key ? null : key));
        lastTap.current = { key: '', at: 0 };
      } else lastTap.current = { key, at: now };
    };
    const abort = () => {
      end();
      if (!held) return;
      remember();
      setPreview(null);
      settle();
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', abort);
    cancel.current = () => {
      end();
      dragging = false;
    };
    if (armedKey !== key) timer = window.setTimeout(pickUp, HOLD_MS);
  };

  const cardProps = (key: string) => ({
    'data-reorder-key': key,
    tabIndex: enabled ? 0 : undefined,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => press(key, e),
    onContextMenu: (e: React.MouseEvent) => {
      if (enabled) e.preventDefault(); // long press must not open the browser menu
    },
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!enabled || e.target !== e.currentTarget) return;
      const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      const to = order.indexOf(key) + step;
      if (to < 0 || to >= order.length) return;
      remember();
      void save(moved(order, key, to));
    },
    style: {
      order: order.indexOf(key),
      // Only a picked-up card stops the finger from scrolling the page.
      touchAction: armedKey === key || dragKey === key ? ('none' as const) : undefined,
      WebkitTouchCallout: enabled ? ('none' as const) : undefined,
    },
  });

  return { containerRef, dragKey, armedKey, cardProps };
}
