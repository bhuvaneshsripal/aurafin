import { useEffect } from 'react';
import { isViewOnly, VIEW_ONLY_BASE, VIEW_ONLY_PATHS } from '../utils/viewOnly';
import { notifyViewOnly } from '../utils/viewOnlyNotice';

/**
 * Share-link pages show the real app with every button in place, exactly like the owner sees it.
 * Nothing is hidden. Instead, tapping anything that would change data, or that opens a screen a
 * share link cannot show (Settings, Valuation, Import ...), is stopped here and answered with a
 * "not available in view mode" notice.
 *
 * It is a belt-and-braces layer: the write helpers also refuse to run in view-only mode and
 * Firestore only accepts writes from the owner, so a missed button still cannot change anything.
 */

// Button labels that start a change. Matched on short labels only (see looksLikeAction), so a
// holding named "New India Assurance" is never mistaken for a button.
const ACTION_WORDS =
  /^(?:\+\s*)?(?:add|new|edit|delete|remove|save|sell|buy|import|create|rename|pause|resume|top[\s-]?up|record|upload|undo|log|mark|make default|set as|manage|reorder|merge|archive|duplicate|update|move|dividend|quick add|send|submit|sign out|log ?out|feedback|notifications?|search aurafin|tutorial|settings)\b/i;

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

/** The path inside the share link ("/wealth"), or null if the link leaves the app. */
function appPathOf(a: HTMLAnchorElement): string | null {
  const href = a.getAttribute('href') || '';
  if (!href || href.startsWith('#') || /^(mailto:|tel:|sms:|javascript:)/i.test(href)) return null;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  let path = url.pathname;
  if (VIEW_ONLY_BASE && path.startsWith(VIEW_ONLY_BASE)) path = path.slice(VIEW_ONLY_BASE.length) || '/';
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

/** A link to an in-app screen that a share link cannot open. */
function blockedLink(el: Element): boolean {
  if (!(el instanceof HTMLAnchorElement)) return false;
  const path = appPathOf(el);
  if (path === null) return false;
  return !(VIEW_ONLY_PATHS as readonly string[]).includes(path);
}

function looksLikeAction(el: Element): boolean {
  if (blockedLink(el)) return true;
  // A link that only moves around the page / opens mail is never an action.
  if (el instanceof HTMLAnchorElement) return false;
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
  // Icon button with a short plain label next to a plus / pencil / bin icon.
  return !fromAttr && label.length <= 14 && ACTION_ICONS.some((c) => el.querySelector(`svg.${c}`));
}

/** What to call the blocked control in the notice. */
function friendlyName(el: Element): string {
  const label = labelOf(el);
  return label.replace(/^actions? for\b.*/i, 'Edit').replace(/\s*\(.*\)\s*$/, '').trim();
}

export default function ViewOnlyGuard() {
  useEffect(() => {
    if (!isViewOnly()) return;
    document.documentElement.dataset.viewOnly = '1';

    // Whatever would change data is stopped here, before the app's own handler sees it.
    const stop = (e: Event) => {
      const t = e.target as Element | null;
      if (!t?.closest || t.closest('[data-toast-root], [data-vo-allow]')) return;
      const el = t.closest(CLICKABLE);
      if (el && looksLikeAction(el)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        notifyViewOnly(friendlyName(el));
      }
    };
    const stopSubmit = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      notifyViewOnly();
    };
    document.addEventListener('click', stop, true);
    document.addEventListener('submit', stopSubmit, true);

    return () => {
      document.removeEventListener('click', stop, true);
      document.removeEventListener('submit', stopSubmit, true);
      delete document.documentElement.dataset.viewOnly;
    };
  }, []);

  return null;
}
