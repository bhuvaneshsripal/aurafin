import { useEffect } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuthStore } from '../store/authStore';
import { isAnonymousUser } from './useFirestoreSync';
import { isViewOnly } from '../utils/viewOnly';
import { useAlertsStore } from '../store/alertsStore';
import { useSectorProfilesStore } from '../store/sectorProfilesStore';
import { useSectorTargetsStore } from '../store/sectorTargetsStore';
import { useAnalyticsSettingsStore } from '../store/analyticsSettingsStore';
import { useGoldSettingsStore } from '../store/goldSettingsStore';
import { useAtmCardStore } from '../store/atmCardStore';

/**
 * Account data that used to live only on the device is kept in the account too
 * (users/{uid}/meta/accountState), so it follows the email, not the phone:
 * the Notifications list, sector profiles and targets, analytics targets,
 * gold premium, the portfolio-score override and the ATM card number.
 *
 * The device copy is just a cache. When the app opens and the account's copy differs
 * from the device, the account wins and the open stores re-read it in place. While the
 * app is open, device changes are sent to the account a few seconds later.
 * The demo (guest) never touches the cloud.
 */
const KEYS = [
  'aurafin-alerts',
  'aurafin-sector-profiles',
  'aurafin-sector-targets',
  'aurafin-analytics-settings-v1',
  'aurafin-gold-premium-percent',
  'aurafin.scoreOverride',
  'aurafin-atm-card-number',
] as const;

const PUSH_EVERY_MS = 8000;
/** Fired after the account's copy was written to the device (components that read storage directly re-read). */
export const ACCOUNT_STATE_EVENT = 'aurafin:account-state';

function reloadStoresFromDevice() {
  void useAlertsStore.persist?.rehydrate();
  void useSectorProfilesStore.persist?.rehydrate();
  void useSectorTargetsStore.persist?.rehydrate();
  try {
    const raw = localStorage.getItem('aurafin-analytics-settings-v1');
    const p = raw ? JSON.parse(raw) : {};
    useAnalyticsSettingsStore.setState({
      targets: p.targets ?? {},
      band: typeof p.band === 'number' ? p.band : 5,
      slabRate: typeof p.slabRate === 'number' ? p.slabRate : 30,
      holdingLimit: typeof p.holdingLimit === 'number' ? p.holdingLimit : 10,
    });
  } catch {
    /* keep current */
  }
  useGoldSettingsStore.getState().init();
  useAtmCardStore.getState().init();
  window.dispatchEvent(new Event(ACCOUNT_STATE_EVENT));
}

type Values = Record<string, string | null>;

function readLocal(): Values {
  const out: Values = {};
  for (const k of KEYS) {
    try {
      out[k] = localStorage.getItem(k);
    } catch {
      out[k] = null;
    }
  }
  return out;
}

const same = (a: Values, b: Values) => KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));
const hasAny = (v: Values) => KEYS.some((k) => v[k] != null);

export function useAccountStateSync() {
  const user = useAuthStore((s) => s.user);
  const uid = user && !isAnonymousUser(user) ? user.uid : null;

  useEffect(() => {
    if (!uid || isViewOnly()) return;
    const ref = doc(db, 'users', uid, 'meta', 'accountState');
    let ready = false; // only push after the account's copy has been checked
    let lastSent = '';

    const push = () => {
      if (!ready) return;
      const local = readLocal();
      const json = JSON.stringify(local);
      if (json === lastSent) return;
      lastSent = json;
      setDoc(ref, { values: local, updatedAt: Date.now() }).catch(() => {
        lastSent = ''; // try again on the next tick
      });
    };

    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (ready) return; // later changes from other devices show on the next app open
        if (!snap.exists()) {
          if (snap.metadata.fromCache) return; // wait for the server's answer
          ready = true;
          if (hasAny(readLocal())) push();
          return;
        }
        const remote = (snap.data()?.values ?? {}) as Values;
        const local = readLocal();
        ready = true;
        if (same(remote, local)) {
          lastSent = JSON.stringify(local);
          return;
        }
        try {
          for (const k of KEYS) {
            const v = remote[k];
            if (v == null) localStorage.removeItem(k);
            else localStorage.setItem(k, v);
          }
        } catch {
          return;
        }
        lastSent = JSON.stringify(readLocal());
        reloadStoresFromDevice();
      },
      () => {
        /* offline / permission error: keep the device copy */
      }
    );

    const timer = window.setInterval(push, PUSH_EVERY_MS);
    const onHide = () => {
      if (document.visibilityState === 'hidden') push();
    };
    window.addEventListener('pagehide', push);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      push();
      unsub();
      window.clearInterval(timer);
      window.removeEventListener('pagehide', push);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [uid]);
}
