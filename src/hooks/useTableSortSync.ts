import { useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuthStore } from '../store/authStore';
import { guestSortKey, useTableSortStore } from '../store/tableSortStore';

/** Keeps tableSortStore in step with the account, live across devices. */
export function useTableSortSync() {
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    useTableSortStore.setState({ sorts: {} }); // never carry one account's choices into another
    if (!user) return;
    if (user.isAnonymous) {
      try {
        useTableSortStore.setState({ sorts: JSON.parse(localStorage.getItem(guestSortKey(user.uid)) || '{}') });
      } catch {
        /* keep defaults */
      }
      return;
    }
    return onSnapshot(
      doc(db, 'users', user.uid, 'meta', 'tableSorts'),
      (snap) => {
        if (snap.exists()) useTableSortStore.setState({ sorts: snap.data() });
      },
      (err) => console.error('Failed to load saved sorts', err)
    );
  }, [user]);
}
