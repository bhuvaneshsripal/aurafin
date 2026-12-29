import { useEffect, useState } from 'react';
import { deleteDoc, doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuthStore } from '../store/authStore';
import { useAlertsStore } from '../store/alertsStore';

/** Public VAPID key (set VITE_VAPID_PUBLIC_KEY; see PUSH_SETUP.md). Cleaned the same way the server
 *  cleans it, so a pasted key with quotes, spaces, "=" padding or +/ characters still works. */
const VAPID_PUBLIC_KEY = String((import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '')
  .trim()
  .replace(/^(['"`])([\s\S]*)\1$/, '$2')
  .replace(/\s+/g, '')
  .replace(/=+$/, '')
  .replace(/\+/g, '-')
  .replace(/\//g, '_');

function keyToBytes(base64Url: string): Uint8Array<ArrayBuffer> | null {
  try {
    const pad = '='.repeat((4 - (base64Url.length % 4)) % 4);
    const raw = atob((base64Url + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    // A real VAPID public key is an uncompressed P-256 point: exactly 65 bytes, starting with 0x04.
    // Anything else (the private key pasted by mistake, a truncated key) is rejected by the browser.
    return out.length === 65 && out[0] === 4 ? out : null;
  } catch {
    return null;
  }
}

let VAPID_KEY_BYTES = keyToBytes(VAPID_PUBLIC_KEY);
let serverKeyLoaded: Promise<void> | null = null;
/** True only once the key really came from the server. Until then VAPID_KEY_BYTES is just the build-time
 *  fallback, which can differ from the key the server signs with, so it must never be used to throw away
 *  a subscription that already works (that was what silently broke alerts after a day: one app open on a
 *  slow / offline network swapped a good subscription for one the server could not reach). */
let serverKeyConfirmed = false;

/** Takes the public key from the server (derived there from the private key), so the phone always
 *  subscribes with the key the server signs with. The build-time VITE_VAPID_PUBLIC_KEY is only a fallback. */
export function loadServerKey(): Promise<void> {
  serverKeyLoaded ??= fetch('/api/push/test?key=1', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const bytes = keyToBytes(String(j?.publicKey ?? ''));
      if (bytes) {
        VAPID_KEY_BYTES = bytes;
        serverKeyConfirmed = true;
      }
    })
    .catch(() => { serverKeyLoaded = null; /* offline / no API (dev): keep the fallback, retry next time */ });
  return serverKeyLoaded;
}

/** Set once the browser's push service refuses us (Brave ships with Google push messaging switched off;
 *  some privacy setups block it too). Nothing the app does can change that, so stop retrying on every
 *  app-focus and explain it once instead of filling the console with the same warning. */
let pushServiceBlocked = false;

const isPushServiceError = (err: unknown) =>
  err instanceof Error && err.name === 'AbortError' && /push service|registration failed/i.test(err.message);

const isBrave = () => typeof navigator !== 'undefined' && !!(navigator as { brave?: unknown }).brave;

const PUSH_SERVICE_HELP = () =>
  isBrave()
    ? 'Brave blocks background push by default. Open brave://settings/privacy, switch on "Use Google services for push messaging", restart Brave, then try again. In-app alerts still work while Aurafin is open.'
    : "This browser's push service refused the registration (a privacy setting or network block). Allow push messaging in the browser settings, then try again. In-app alerts still work while Aurafin is open.";

/** Stable document id for a device: a hash of its push endpoint. */
async function deviceId(endpoint: string): Promise<string> {
  const bytes = new TextEncoder().encode(endpoint);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** The Firebase project this build of the app talks to. */
export const CLIENT_PROJECT_ID = String(import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '');

export const pushSupported = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  typeof Notification !== 'undefined';

/** Subscribes, first dropping an old subscription made with a different VAPID key (the push service rejects those). */
async function freshSubscription(reg: ServiceWorkerRegistration): Promise<PushSubscription> {
  let sub = await reg.pushManager.getSubscription();
  // Existing subscription + the server's key not known yet: keep it as it is. It is replaced only when we can
  // be sure (the server's own key) that it was made with a different key.
  if (sub && !serverKeyConfirmed) return sub;
  if (sub) {
    const cur = sub.options?.applicationServerKey;
    const same = cur && VAPID_KEY_BYTES && cur.byteLength === VAPID_KEY_BYTES.length && new Uint8Array(cur).every((b, i) => b === VAPID_KEY_BYTES![i]);
    if (!same) {
      try { await sub.unsubscribe(); } catch { /* ignore */ }
      sub = null;
    }
  }
  return sub ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_KEY_BYTES! });
}

/** Why push can't work on this device right now (shown in Settings), or null if it can. */
export function pushBlocker(): string | null {
  if (typeof window === 'undefined') return 'Not available here.';
  const ua = navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (isIos && !standalone) return 'On iPhone/iPad, first tap Share > "Add to Home Screen", then open Aurafin from the home-screen icon and try again.';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return 'This browser does not support push notifications.';
  if (pushServiceBlocked) return PUSH_SERVICE_HELP();
  if (Notification.permission === 'denied') return 'Notifications are blocked for this site. Open your phone/browser site settings, allow Notifications, then come back.';
  return null;
}

/**
 * Called from a button tap: asks for permission (browsers only allow that from a tap),
 * subscribes this device and saves it so the server can reach it. Returns an error
 * message, or null on success.
 */
export async function enablePushNow(uid: string): Promise<string | null> {
  const blocked = pushBlocker();
  if (blocked) return blocked;
  try {
    // Turn alerts on FIRST. The background registration effect deletes this device's
    // record whenever alerts are off, so doing this after the save could erase it again.
    useAlertsStore.getState().setEnabled(true);
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') return 'Permission was not given. Allow notifications when asked, or enable them in site settings.';
    await loadServerKey();
    if (!VAPID_KEY_BYTES) return 'The server has no push key yet. Set VAPID_PRIVATE_KEY on Vercel (see PUSH_SETUP.md), redeploy, then try again.';
    const reg = await navigator.serviceWorker.ready;
    const sub = await freshSubscription(reg);
    const json = sub.toJSON();
    const ref = doc(db, 'users', uid, 'pushSubscriptions', await deviceId(sub.endpoint));
    await setDoc(
      ref,
      { endpoint: sub.endpoint, keys: json.keys ?? {}, expirationTime: sub.expirationTime ?? null, userAgent: navigator.userAgent.slice(0, 200), updatedAt: Date.now() },
      { merge: true }
    );
    // Make sure the server really has it (not just this phone's offline copy).
    const saved = await getDocFromServer(ref).catch(() => null);
    if (!saved?.exists()) return 'Could not save this phone to the server. Check your internet connection and try again.';
    return null;
  } catch (err) {
    if (isPushServiceError(err)) {
      pushServiceBlocked = true;
      return PUSH_SERVICE_HELP();
    }
    return `Could not register this device: ${err instanceof Error ? err.message : String(err)}`;
  }
}

/** Forget this device on the server (alerts turned off, or signed out). */
export async function removePushSubscription(uid: string): Promise<void> {
  try {
    if (!pushSupported()) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await deleteDoc(doc(db, 'users', uid, 'pushSubscriptions', await deviceId(sub.endpoint)));
  } catch {
    /* best effort */
  }
}

/**
 * Registers this device for server push, so the market / holding alerts reach
 * it even when Aurafin is closed. The subscription is saved under the signed-in
 * person's account; the server (api/push/send) reads it from there.
 */
export function usePushSubscription() {
  const user = useAuthStore((s) => s.user);
  const enabled = useAlertsStore((s) => s.enabled);
  // Bumped whenever the app returns to the foreground so the device re-checks
  // its registration (browsers can rotate or drop a push subscription).
  const [refreshTick, setRefreshTick] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof Notification === 'undefined' ? 'denied' : Notification.permission
  );

  // The permission prompt is answered elsewhere (useMarketAlerts); notice when it flips.
  useEffect(() => {
    if (typeof Notification === 'undefined') return;
    const sync = () => setPermission(Notification.permission);
    let status: PermissionStatus | undefined;
    navigator.permissions
      ?.query({ name: 'notifications' as PermissionName })
      .then((s) => {
        status = s;
        s.addEventListener('change', sync);
      })
      .catch(() => {});
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      status?.removeEventListener('change', sync);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  useEffect(() => {
    const bump = () => { if (document.visibilityState === 'visible') setRefreshTick((n) => n + 1); };
    document.addEventListener('visibilitychange', bump);
    return () => document.removeEventListener('visibilitychange', bump);
  }, []);

  const onboarding = useAuthStore((s) => s.needsOnboarding);
  const uid = user?.uid;
  const guest = (user as { isAnonymous?: boolean } | null)?.isAnonymous === true;

  useEffect(() => {
    if (!uid || guest || onboarding) return;
    if (!pushSupported()) return;
    let cancelled = false;

    if (pushServiceBlocked) return; // already known to be refused on this browser
    if (!enabled) {
      void removePushSubscription(uid);
      return;
    }
    if (permission !== 'granted') return;

    void (async () => {
      try {
        await loadServerKey();
        if (!VAPID_KEY_BYTES) return;
        const reg = await navigator.serviceWorker.ready;
        const sub = await freshSubscription(reg);
        if (cancelled) return;
        const json = sub.toJSON();
        const regKey = `aurafin-push-reg:${uid}`;
        const stamp = `${sub.endpoint}|${JSON.stringify(json.keys ?? {})}`;
        // Already saved this exact subscription within the last hour: nothing to write.
        try {
          const prev = JSON.parse(localStorage.getItem(regKey) ?? 'null');
          if (prev && prev.stamp === stamp && Date.now() - prev.at < 3600 * 1000) return;
        } catch { /* ignore */ }
        await setDoc(
          doc(db, 'users', uid, 'pushSubscriptions', await deviceId(sub.endpoint)),
          {
            endpoint: sub.endpoint,
            keys: json.keys ?? {},
            expirationTime: sub.expirationTime ?? null,
            userAgent: navigator.userAgent.slice(0, 200),
            updatedAt: Date.now(),
          },
          { merge: true }
        );
        try { localStorage.setItem(regKey, JSON.stringify({ stamp, at: Date.now() })); } catch { /* ignore */ }
      } catch (err) {
        if (isPushServiceError(err)) {
          // Expected on Brave (and some locked-down browsers): say it once, quietly, and stop retrying.
          pushServiceBlocked = true;
          console.info('Closed-app push alerts are unavailable here: ' + PUSH_SERVICE_HELP());
        } else {
          console.warn('Could not register for push notifications.', err);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, guest, onboarding, enabled, permission, refreshTick]);
}

export type PushTestResult = {
  ok: boolean;
  /** What is configured on the server. */
  server?: { vapid: boolean; serviceAccount: boolean; cronSecret: boolean };
  devices: number;
  sent: number;
  error?: string;
  /** Which account / Firebase project the server looked in (for diagnosing "no device"). */
  uid?: string;
  projectId?: string;
  failed?: number;
  errors?: { status: number | null; body: string; host: string }[];
};

/** Asks the server to push a test notification to every device signed in to this account. */
export async function sendTestPush(): Promise<PushTestResult> {
  try {
    const { auth } = await import('../firebase/config');
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, devices: 0, sent: 0, error: 'Log in first.' };
    const res = await fetch('/api/push/test', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    const text = await res.text();
    let body: Record<string, unknown> | null = null;
    try { body = JSON.parse(text); } catch { /* not JSON */ }
    // The server did not answer with our JSON: the function is missing (404) or crashed (500).
    if (!body || typeof body !== 'object' || !('devices' in body || 'server' in body || 'error' in body)) {
      const hint =
        res.status === 404
          ? 'The push server route /api/push/test was not found on this deployment. Push the latest code (the api/push folder) to GitHub and redeploy on Vercel.'
          : `The push server crashed or sent an unreadable reply. Open Vercel > your project > Logs (filter /api/push/test) to see why.`;
      return { ok: false, devices: 0, sent: 0, error: `HTTP ${res.status}. ${hint}` };
    }
    return { devices: 0, sent: 0, ...(body as object), ok: !!body.ok, error: body.error as string | undefined };
  } catch (err) {
    return { ok: false, devices: 0, sent: 0, error: err instanceof Error ? err.message : 'Network error' };
  }
}
