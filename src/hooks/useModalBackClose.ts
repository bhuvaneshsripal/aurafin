import { useEffect, useRef } from 'react';

/**
 * Makes the phone/PWA Back button close an open modal instead of navigating
 * the whole app away from the page underneath it.
 *
 * While `isOpen` is true, one extra "guard" history entry is pushed (same
 * URL, no route change). Pressing Back then just pops that guard — which
 * this hook catches via `popstate` and turns into `onClose()` — instead of
 * leaving the current page. Closing the modal any other way (X button,
 * save, backdrop click) is also kept in sync: the moment `isOpen` flips to
 * false, the unused guard entry is quietly popped so Back keeps behaving
 * normally afterwards.
 *
 * Several call sites can be active in the same component (e.g. AssetsTab
 * uses this for the "viewing asset" screen, the Edit modal, and the tag
 * modal). A single guard entry is shared across all of them via a small
 * module-level stack, rather than each instance pushing/popping its own:
 * one component swapping "close screen A, open modal B" in a single React
 * update (for example, tapping Edit from the asset-detail view) closes A
 * and opens B in the very same commit. If each instance managed its own
 * history entry, A's cleanup would call `history.back()` after B had
 * already pushed its entry, popping B's guard instead of A's and closing
 * the modal that had just opened. Deferring the "pop" by one tick lets a
 * same-commit open cancel a same-commit close before any navigation
 * happens, so the net stack size (not the raw open/close order) is what
 * decides whether a history entry actually gets pushed or popped.
 *
 * Usage: just call it alongside the existing open/close state —
 *   useModalBackClose(modalOpen, () => setModalOpen(false));
 * No changes needed at the call sites that already toggle that state.
 */
let guardStack: Array<() => void> = [];
let entryPushed = false;
let listenerAdded = false;
let pendingCollapse: ReturnType<typeof setTimeout> | null = null;
// When the shared guard entry became the active one (performance.now()). A popstate event that was
// created BEFORE this moment belongs to an earlier navigation, not to the guard being popped.
let guardReadyAt = 0;
// True from the moment we call history.back() to drop an unused guard until its popstate arrives.
let backInFlight = false;

function pushGuard() {
  window.history.pushState(
    { __modalGuard: true, key: `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` },
    '',
    window.location.href,
  );
  entryPushed = true;
  guardReadyAt = performance.now();
}

function ensurePopstateListener() {
  if (listenerAdded) return;
  listenerAdded = true;
  window.addEventListener('popstate', (event) => {
    if (backInFlight) {
      // The pop we started ourselves, to drop an unused guard entry. Nothing to close.
      backInFlight = false;
      return;
    }
    // Only treat this as "the guard entry got popped" if we actually have
    // one active. Note we can't identify the guard by checking
    // `event.state` here: pushState() attaches the state object to the
    // entry being pushed (the guard), but popstate.state reflects the
    // entry the browser just landed *on* — i.e. the one beneath the guard,
    // whatever state (if any) that carries. So the guard's own tag is
    // never present on the event that pops it; we just track "is a guard
    // currently the active top history entry" ourselves instead.
    if (!entryPushed || guardStack.length === 0) {
      return;
    }
    // Coming Back from another page onto a screen that was open (e.g. Holding details -> stock
    // page -> Back) lands on this screen's old guard entry. React handles that popstate first
    // (router location change -> the screen is restored from the URL -> it registers a guard) and
    // flushes synchronously BEFORE this listener runs. Without this check, that very same event
    // would then be mistaken for "the guard was popped" and close the screen it just restored.
    if (event.timeStamp < guardReadyAt) {
      return;
    }
    entryPushed = false;
    const top = guardStack.pop();
    // Something is still open underneath (e.g. a dialog was over the notifications panel):
    // give it its own guard, or the next Back would leave the page.
    if (guardStack.length > 0) pushGuard();
    top?.();
  });
}

export function useModalBackClose(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const handleRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    ensurePopstateListener();

    // Cancel any pop that a modal closing in this same render was about to
    // perform once its timer fires — this one reclaims the shared guard
    // entry instead.
    if (pendingCollapse !== null) {
      clearTimeout(pendingCollapse);
      pendingCollapse = null;
    }

    const handle = () => onCloseRef.current();
    handleRef.current = handle;
    guardStack.push(handle);
    if (!entryPushed) {
      // Already sitting on a guard entry (we came Back onto one, or the page was refreshed on
      // one)? Adopt it instead of stacking a second guard on top of it, so a single Back press
      // closes the screen and no dead entry is left behind.
      if (!backInFlight && !window.history.state?.__modalGuard) {
        // The guard gets its own key, so the router (and the scroll memory) treat it as a separate screen
        // instead of sharing one "default" key between every guard in the app.
        pushGuard();
      }
      entryPushed = true;
      guardReadyAt = performance.now();
    }

    return () => {
      const idx = guardStack.lastIndexOf(handle);
      if (idx !== -1) guardStack.splice(idx, 1);
      handleRef.current = null;

      if (guardStack.length === 0 && entryPushed) {
        // Don't pop immediately — give any modal opening in this same tick
        // a chance to reclaim the guard entry first (see comment above).
        pendingCollapse = setTimeout(() => {
          pendingCollapse = null;
          if (guardStack.length === 0 && entryPushed) {
            entryPushed = false;
            // Only step back if we're still sitting on our guard entry. If the
            // modal closed because the person navigated (e.g. tapped a link in
            // the More sheet), the current entry is the new page — going back
            // here would bounce them straight back to where they came from.
            if (window.history.state?.__modalGuard) {
              backInFlight = true;
              window.history.back();
            }
          }
        }, 0);
      }
    };
  }, [isOpen]);
}
