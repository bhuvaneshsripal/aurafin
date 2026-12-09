import { useEffect } from 'react';
import { isViewOnly } from '../utils/viewOnly';

/**
 * Share-link pages show the real app, so its Add / Edit / Delete / Sell / Import buttons exist in
 * the screens' code. This hides them (and refuses their clicks) so the page is truly read-only.
 *
 * It is a belt-and-braces layer: the write helpers also refuse to run in view-only mode and
 * Firestore only accepts writes from the owner, so a missed button still cannot change anything.
 */

// Button labels that start a change. Matched on short labels only (see looksLikeAction), so a
// holding named "New India Assurance" is never mistaken for a button.
const ACTION_WORDS =
  /^(?:\+\s*)?(?:add|new|edit|delete|remove|save|sell|buy|import|create|rename|pause|resume|top[\s-]?up|record|upload|undo|log|mark|make default|set as|manage|reorder|merge|archive|duplicate|update|move|dividend)\b/i;

// Icon-only buttons: the lucide icons used for adding, editing and deleting.
const ACTION_ICONS = [
  'lucide-plus',
  'lucide-circle-plus',
  'lucide-plus-circle',
  'lucide-pencil',
  'lucide-pen',
  'lucide-square-pen',
  'lucide-pen-line',
  'lucide-trash',
  'lucide-trash-2',
  'lucide-upload',
  'lucide-file-up',
  'lucide-file-plus',
  'lucide-save',
];

const CLICKABLE = 'button, a[href], [role="button"], [role="menuitem"], summary';

function labelOf(el: Element): string {
  const aria = el.getAttribute('aria-label') || el.getAttribute('title') || '';
  if (aria) return aria.trim();
  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

function looksLikeAction(el: Element): boolean {
  // A link that only moves around the page is never an action.
  if (el instanceof HTMLAnchorElement) {
    const href = el.getAttribute('href') || '';
    if (/^(mailto:|tel:)/i.test(href)) return false;
  }
  const label = labelOf(el);
  if (!label) {
    // No text at all: judge by the icon inside.
    return ACTION_ICONS.some((c) => el.querySelector(`svg.${c}`));
  }
  if (/^actions? for\b/i.test(label)) return true;
  if (label.length > 32) return false;
  // Buttons that show a number or amount are data rows, not commands.
  const fromAttr = !!(el.getAttribute('aria-label') || el.getAttribute('title'));
  if (!fromAttr && /[0-9₹$€£%]/.test(label)) return false;
  if (ACTION_WORDS.test(label)) return true;
  // The per-row "Actions for <name>" menus only hold Edit / Duplicate / Move / Delete.
  if (/^actions? for\b/i.test(label)) return true;
  // Icon button with a short plain label next to a plus / pencil / bin icon.
  return !fromAttr && label.length <= 14 && ACTION_ICONS.some((c) => el.querySelector(`svg.${c}`)) && !el.closest('a[href]');
}

function sweep(root: ParentNode) {
  root.querySelectorAll<HTMLElement>(CLICKABLE).forEach((el) => {
    const action = looksLikeAction(el);
    if (action !== el.classList.contains('vo-hidden')) el.classList.toggle('vo-hidden', action);
  });
}

export default function ViewOnlyGuard() {
  useEffect(() => {
    if (!isViewOnly()) return;
    const html = document.documentElement;
    html.dataset.viewOnly = '1';

    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        sweep(document.body);
      });
    };
    sweep(document.body);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });

    // Whatever slips past the hiding is stopped here, before the app's own handler sees it.
    const stop = (e: Event) => {
      const t = e.target as Element | null;
      const el = t?.closest?.(CLICKABLE);
      if (el && looksLikeAction(el)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };
    const stopSubmit = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('click', stop, true);
    document.addEventListener('submit', stopSubmit, true);

    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('click', stop, true);
      document.removeEventListener('submit', stopSubmit, true);
      delete html.dataset.viewOnly;
    };
  }, []);

  return null;
}
