/**
 * Every account's data belongs to that account (its email / sign-in), never to the device.
 *
 * The device keeps copies in localStorage / sessionStorage / IndexedDB only as a fast,
 * offline cache. This file makes sure that cache can never leak from one account to another:
 *  - the device remembers WHICH account its cached data belongs to (OWNER_KEY);
 *  - signing out wipes every account-owned copy from the device;
 *  - if a different account (or the demo) signs in while another account's copy is still on
 *    the device, the copy is wiped and the app reloads empty before anything is shown.
 * The signed-in account then reloads its own data from the cloud (users/{uid}/...).
 *
 * Only plain device preferences (theme, text size, zoom, update banners, public market-data
 * caches) survive, because they say nothing about anyone's account.
 */

const OWNER_KEY = 'aurafin:data-owner';
/** Stops a reload loop if storage ever refuses to be written. */
const RELOAD_GUARD = 'aurafin:owner-reload';

/** Device-only keys that hold no account data. Everything else that starts with "aurafin" is account data. */
const DEVICE_KEYS = new Set<string>([
  OWNER_KEY,
  'aurafin-theme',
  'aurafin-font-scale',
  'aurafin-screen-scale',
  'aurafin-sidebar-collapsed',
  'aurafin:tickerZoom',
  'aurafin_install_banner_seen',
  'aurafin-dismissed-update',
  'aurafin-chunk-reload',
  'aurafin-last-auto-hard-refresh',
  'aurafin-last-seen',
  'aurafin-resume-reload-at',
  'aurafin-scroll-reload',
  'aurafin:keepPageOnce',
  'aurafin:notifPromptAskedAt',
  'aurafin.tickerQuotes',
  'aurafin.indexBaseline',
  RELOAD_GUARD,
]);
// Onboarding flags are already per-uid ("aurafin-needs-onboarding-<uid>"), so they cannot leak.
const DEVICE_PREFIXES = ['aurafin:baseDpr', 'aurafin.detail.', 'aurafin.workingNotice.', 'aurafin-needs-onboarding-'];

const isAccountKey = (k: string) =>
  /^aurafin/i.test(k) && !DEVICE_KEYS.has(k) && !DEVICE_PREFIXES.some((p) => k.startsWith(p));

function wipeStorage(store: Storage | undefined) {
  if (!store) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && isAccountKey(k)) keys.push(k);
    }
    keys.forEach((k) => store.removeItem(k));
  } catch {
    /* storage blocked */
  }
}

/** Removes every account-owned copy from this device (localStorage, sessionStorage, notification inbox)
 *  and stops this device receiving the previous account's push alerts. */
export async function wipeAccountDataFromDevice(): Promise<void> {
  wipeStorage(typeof localStorage !== 'undefined' ? localStorage : undefined);
  wipeStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);

  // The saved copy of the old account's profile photo.
  try {
    await globalThis.caches?.delete('profile-photos');
  } catch {
    /* ignore */
  }

  // Pushed notifications waiting to be filed into the Notifications list.
  try {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('aurafin-inbox');
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
      setTimeout(resolve, 800);
    });
  } catch {
    /* ignore */
  }

  // The old account's push subscription lives on this browser: drop it so its alerts stop arriving here.
  // The new account subscribes again when its alerts are switched on.
  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.getRegistration(),
        new Promise<undefined>((r) => setTimeout(() => r(undefined), 800)),
      ]);
      const sub = await reg?.pushManager?.getSubscription();
      await sub?.unsubscribe();
    }
  } catch {
    /* ignore */
  }
}

function readOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}
function writeOwner(v: string) {
  try {
    localStorage.setItem(OWNER_KEY, v);
  } catch {
    /* ignore */
  }
}

/** Marks the device copy as empty (after sign-out). */
export function markDeviceDataCleared() {
  writeOwner('');
}

/**
 * Called as soon as Firebase says who is signed in, before the app shows anything.
 * Returns true when another account's data was on the device: it has been wiped and the caller
 * must reload so no in-memory copy of it survives.
 */
export async function claimDeviceDataFor(user: { uid: string; isAnonymous?: boolean }): Promise<boolean> {
  const owner = readOwner();
  if (owner === user.uid) {
    try { sessionStorage.removeItem(RELOAD_GUARD); } catch { /* ignore */ }
    return false;
  }
  // Clean device (after a sign-out with this version): nothing to wipe.
  // A real account on a device from an older version (no owner recorded yet) keeps its copy;
  // the demo never inherits an unmarked copy.
  if (owner === '' || (owner === null && user.isAnonymous !== true)) {
    writeOwner(user.uid);
    return false;
  }
  try {
    if (sessionStorage.getItem(RELOAD_GUARD) === user.uid) {
      // Already reloaded once for this account and storage still disagrees: carry on without looping.
      writeOwner(user.uid);
      return false;
    }
    sessionStorage.setItem(RELOAD_GUARD, user.uid);
  } catch {
    /* ignore */
  }
  await wipeAccountDataFromDevice();
  writeOwner(user.uid);
  return true;
}
