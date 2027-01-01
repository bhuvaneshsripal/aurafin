import { useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAlertsStore } from '../store/alertsStore';
import { useAuthStore } from '../store/authStore';
import { useNoteDotStore } from '../store/noteDotStore';
import { isInQuietHours, useNotificationPreferencesStore } from '../store/notificationPreferencesStore';
import { toast } from '../store/toastStore';
import { buyNoteKey, buyStatus, type BuyNote } from '../utils/buyNotes';
import { formatCurrency } from '../utils/currency';
import { getIstDateInfo, getIstTimeOfDay } from '../utils/marketHours';
import { isAnonymousUser } from './useFirestoreSync';
import { useBuyNotes } from './useBuyNotes';
import { showSystemNotification } from './useMarketAlerts';
import { useQuotes } from './useQuotes';

const KEY = 'aurafin-note-alerted';

function readTold(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** True when the server has already pushed this target to the person's devices. */
async function alreadyPushed(uid: string, n: BuyNote) {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'meta', 'noteAlerts'));
    return snap.data()?.sent?.[n.id] === n.buyPrice;
  } catch {
    return false;
  }
}

/** While the app is open (any page): says once, per note and target price, that a stock has come
 *  down to it. With the app closed, api/_lib/noteAlerts.js does the same by push. */
export function useBuyAlerts() {
  const user = useAuthStore((s) => s.user);
  const onboarding = useAuthStore((s) => s.needsOnboarding);
  const enabled = useAlertsStore((s) => s.enabled) && !onboarding;
  const { notes } = useBuyNotes();
  const list = notes ?? [];
  // Kept checking in a background tab, so the pop-up arrives while the person is elsewhere.
  const prices = useQuotes(list.map((n) => ({ key: buyNoteKey(n), market: n.market, symbol: n.symbol })), { whileHidden: true });
  const reached = list.filter((n) => {
    const now = prices[buyNoteKey(n)];
    return now !== undefined && buyStatus(now, n.buyPrice).reached;
  });
  const signature = reached.map((n) => `${n.id}@${n.buyPrice}`).join(',');
  const uid = user && !isAnonymousUser(user) ? user.uid : null;

  // The red badge shows even with alerts switched off: it makes no sound or pop-up.
  // A stock noted twice counts once.
  const reachedCount = new Set(reached.map(buyNoteKey)).size;
  useEffect(() => {
    useNoteDotStore.setState({ count: reachedCount });
  }, [reachedCount]);

  useEffect(() => {
    if (!signature || !user || !enabled) return;
    const told = readTold();
    const fresh = reached.filter((n) => !told.includes(`${n.id}@${n.buyPrice}`));
    if (fresh.length === 0) return;
    // Marked before anything async, so a second run cannot announce the same note.
    try {
      localStorage.setItem(KEY, JSON.stringify([...told, ...fresh.map((n) => `${n.id}@${n.buyPrice}`)].slice(-200)));
    } catch {
      /* best-effort */
    }
    const { hour, minute } = getIstTimeOfDay();
    const quiet = isInQuietHours(useNotificationPreferencesStore.getState().advanced, hour * 60 + minute);
    for (const n of fresh) {
      const currency = n.market === 'US' ? 'USD' : 'INR';
      const money = (v: number) => formatCurrency(v, currency, { fractionDigits: 2 });
      const title = `${n.name.toUpperCase()} hit your target`;
      const body = `Now ${money(prices[buyNoteKey(n)])} · target ${money(n.buyPrice)}`;
      // Title on the first line, detail on the second (see Toaster).
      toast.success(`${title}\n${body}`);
      useAlertsStore.getState().add({ id: `note-${n.id}:${n.buyPrice}`, kind: 'down', title, body, url: '/note' });
      // Quiet hours: listed in the bell, no phone pop-up.
      if (quiet) continue;
      void (async () => {
        if (uid && (await alreadyPushed(uid, n))) return;
        // Same tag as the server's push, so the two replace each other instead of stacking.
        await showSystemNotification(title, body, `${getIstDateInfo().dateKey}:note-${n.id}:${n.buyPrice}`, '/note');
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, enabled]);
}
