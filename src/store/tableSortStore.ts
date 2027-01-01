import { useCallback } from 'react';
import { create } from 'zustand';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuthStore } from './authStore';
import { toast } from './toastStore';
import { isViewOnly } from '../utils/viewOnly';

/**
 * Sort choice of every table other than Wealth > Assets (which lives in
 * wealthFilterStore), saved to users/{uid}/meta/tableSorts so it follows the
 * signed-in email to every device. Filled by useTableSortSync.
 */
export type TableId = 'watchlist' | 'performance' | 'sold' | 'budget' | 'transactions';

export const useTableSortStore = create<{ sorts: Partial<Record<TableId, string>> }>(() => ({ sorts: {} }));

export const guestSortKey = (uid: string) => `aurafin-guest-${uid}-tableSorts`;

/** The saved choice for one table (or `fallback`), and a setter that saves it. */
export function useSyncedSort<T extends string>(id: TableId, fallback: T, allowed?: (v: string) => boolean) {
  const user = useAuthStore((s) => s.user);
  const saved = useTableSortStore((s) => s.sorts[id]);
  const value = saved && (!allowed || allowed(saved)) ? (saved as T) : fallback;

  const setValue = useCallback(
    (next: T) => {
      const sorts = { ...useTableSortStore.getState().sorts, [id]: next };
      useTableSortStore.setState({ sorts });
      if (!user || isViewOnly()) return;
      if (user.isAnonymous) {
        try {
          localStorage.setItem(guestSortKey(user.uid), JSON.stringify(sorts));
        } catch {
          /* storage unavailable: the choice lasts until refresh */
        }
        return;
      }
      setDoc(doc(db, 'users', user.uid, 'meta', 'tableSorts'), { [id]: next }, { merge: true }).catch((err) => {
        console.error('Failed to save sort', err);
        toast.error('Could not save your sort to your account.');
      });
    },
    [user, id]
  );

  return [value, setValue] as const;
}
