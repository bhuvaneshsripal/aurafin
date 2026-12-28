import { useEffect, useRef, type Dispatch, type MouseEvent, type PointerEvent, type SetStateAction } from 'react';

/** Short wait before closing, so the mouse can cross the gap from the button to its popup. */
const CLOSE_DELAY_MS = 250;

/**
 * Opens a popup when the mouse is over its button and hides it when the mouse moves away.
 * Touch screens have no hover, so there it keeps working by tapping.
 */
export function useHoverMenu(setOpen: Dispatch<SetStateAction<boolean>>, closeDelayMs = CLOSE_DELAY_MS) {
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);

  const leave = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    cancel();
    timer.current = window.setTimeout(() => setOpen(false), closeDelayMs);
  };

  return {
    /** For the button, or a wrapper around the button and its popup. */
    trigger: {
      onPointerEnter: (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        cancel();
        setOpen(true);
      },
      onPointerLeave: leave,
    },
    /** For a popup that sits outside the wrapper: keeps it open while the mouse is on it. */
    panel: { onPointerEnter: cancel, onPointerLeave: leave },
    /** A mouse click keeps it open (hover already opened it); taps and the keyboard still toggle. */
    onClick: (e: MouseEvent) => {
      cancel();
      const mouse = e.detail > 0 && window.matchMedia('(hover: hover)').matches;
      setOpen((o) => (mouse ? true : !o));
    },
  };
}
