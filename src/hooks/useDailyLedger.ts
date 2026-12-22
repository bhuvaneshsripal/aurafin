import { useCallback, useEffect, useMemo, useState } from 'react';
import { deleteField, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/toastStore';
import { isViewOnly } from '../utils/viewOnly';
import { isAnonymousUser } from './useFirestoreSync';
import type { Ledger } from '../utils/dailyLedger';

const GUEST_KEY = 'aurafin-daily-pnl';
const MONTHS_KEPT_OPEN = 12;

function recentMonths(): string[] {
  const now = new Date();
  return Array.from({ length: MONTHS_KEPT_OPEN }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

function readGuest(): Ledger {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY) ?? '{}') as Ledger;
  } catch {
    return {};
  }
}

/** Saved days, one document per month (users/{uid}/meta/dailyPnl-yyyy-mm), shared by all devices.
 *  Guests stay on this device. `ready` turns true only once the server has answered, so a stale
 *  offline copy can never be written over a day another device already saved. */
export function useDailyLedger() {
  const user = useAuthStore((s) => s.user);
  const uid = user && !isAnonymousUser(user) ? user.uid : null;
  const readOnly = isViewOnly();
  const [months, setMonths] = useState<Record<string, { days: Ledger; fromServer: boolean }>>({});
  const [guest, setGuest] = useState<Ledger>(readGuest);

  useEffect(() => {
    setMonths({});
    if (!uid || readOnly) return;
    const stops = recentMonths().map((m) =>
      onSnapshot(
        doc(db, 'users', uid, 'meta', `dailyPnl-${m}`),
        { includeMetadataChanges: true },
        (snap) =>
          setMonths((prev) => ({
            ...prev,
            [m]: { days: (snap.data()?.days ?? {}) as Ledger, fromServer: !snap.metadata.fromCache },
          })),
        () => {}
      )
    );
    return () => stops.forEach((stop) => stop());
  }, [uid, readOnly]);

  const saved = useMemo<Ledger>(
    () => (uid ? Object.assign({}, ...Object.values(months).map((m) => m.days)) : guest),
    [uid, months, guest]
  );
  const ready = !readOnly && (!uid || (Object.keys(months).length === MONTHS_KEPT_OPEN && Object.values(months).every((m) => m.fromServer)));

  const failed = () => toast.error('Could not save your daily history. Please try again.');

  const writeGuest = (change: (l: Ledger) => void) => {
    const next = readGuest();
    change(next);
    try {
      localStorage.setItem(GUEST_KEY, JSON.stringify(next));
    } catch {
      failed();
    }
    setGuest(next);
  };

  const monthDoc = (iso: string) => doc(db, 'users', uid!, 'meta', `dailyPnl-${iso.slice(0, 7)}`);

  /** Adds rows to days. Callers pass only what is not saved yet. */
  const save = useCallback(
    (patch: Ledger) => {
      if (readOnly || Object.keys(patch).length === 0) return;
      if (!uid) {
        writeGuest((l) => {
          for (const [iso, d] of Object.entries(patch)) l[iso] = { ...l[iso], done: d.done, rows: { ...l[iso]?.rows, ...d.rows } };
        });
        return;
      }
      const byMonth = new Map<string, Ledger>();
      for (const [iso, d] of Object.entries(patch)) byMonth.set(iso.slice(0, 7), { ...byMonth.get(iso.slice(0, 7)), [iso]: d });
      for (const [m, days] of byMonth) setDoc(monthDoc(`${m}-01`), { days }, { merge: true }).catch(failed);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, readOnly]
  );

  /** Sets (or with `null` clears) the typed-in total of one day. */
  const setOverride = (iso: string, scope: string, value: number | null) => {
    if (readOnly) return;
    if (!uid) {
      writeGuest((l) => {
        const override = { ...l[iso]?.override };
        if (value === null) delete override[scope];
        else override[scope] = value;
        l[iso] = { ...l[iso], override };
      });
      return;
    }
    setDoc(monthDoc(iso), { days: { [iso]: { override: { [scope]: value ?? deleteField() } } } }, { merge: true }).catch(failed);
  };

  /** Forgets a saved day so it is calculated again from closing prices. */
  const reset = (iso: string) => {
    if (readOnly) return;
    if (!uid) return writeGuest((l) => delete l[iso]);
    updateDoc(monthDoc(iso), { [`days.${iso}`]: deleteField() }).catch(failed);
  };

  return { saved, ready, save, setOverride, reset };
}
