/**
 * View-only mode: the page opened from a share link (/share/<token>/...).
 *
 * In this mode the real app is shown (same layout, charts and styling), fed from the owner's
 * shared copy instead of an account. Nothing can be added, edited, deleted or saved:
 *   1. the controls that change data are hidden (see components/ViewOnlyGuard),
 *   2. every write helper refuses to run (see assertWritable / isViewOnly in useFirestoreSync),
 *   3. Firestore rules only let the owner write, and the viewer is never signed in.
 */
const SHARE_PATH = /^\/share\/([A-Za-z0-9_-]{20,})(?:\/|$)/;

const match = typeof window !== 'undefined' ? SHARE_PATH.exec(window.location.pathname) : null;

/** True for the whole life of a page opened on a share link (the address never leaves /share/<token>). */
export const VIEW_ONLY: boolean = !!match;

/** The link's token, or null outside view-only mode. */
export const VIEW_ONLY_TOKEN: string | null = match ? match[1] : null;

/** Router basename for view-only mode, so every in-app link (/wealth, /transactions...) stays inside the share link. */
export const VIEW_ONLY_BASE: string = match ? `/share/${match[1]}` : '';

export function isViewOnly(): boolean {
  return VIEW_ONLY;
}

/** Screens a share link can open (everything else bounces back to the Overview). */
export const VIEW_ONLY_PATHS = [
  '/',
  '/wealth',
  '/wealth/performance',
  '/transactions',
  '/indices',
  // Read-only tools and pages. Settings, Import, Watchlist and Feedback stay closed on a share link.
  '/essentials',
  '/aura-today',
  '/valuation',
  '/stock',
  '/calculators',
  '/volume',
  '/swing',
] as const;
