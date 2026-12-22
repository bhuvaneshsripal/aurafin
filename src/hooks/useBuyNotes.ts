import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/toastStore';
import { isAnonymousUser } from './useFirestoreSync';
import { cleanBuyNotes, type BuyNote } from '../utils/buyNotes';

const GUEST_KEY = 'aurafin-buy-notes';

function readGuest(): BuyNote[] {
  try {
    return cleanBuyNotes(JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

/** Buy notes, kept in users/{uid}/meta/buyNotes so every device shows the same list
 *  (Firestore's offline cache covers no-network). Guests stay on this device.
 *  `notes` is null until the list has loaded, so nothing can be saved over it too early. */
export function useBuyNotes() {
  const user = useAuthStore((s) => s.user);
  const uid = user && !isAnonymousUser(user) ? user.uid : null;
  const [notes, setNotes] = useState<BuyNote[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!uid) {
      setNotes(readGuest());
      return;
    }
    setNotes(null);
    return onSnapshot(
      doc(db, 'users', uid, 'meta', 'buyNotes'),
      (snap) => {
        // A cache-only "doesn't exist" answer isn't trustworthy: wait for the server.
        if (!snap.exists() && snap.metadata.fromCache) return;
        setNotes(cleanBuyNotes(snap.data()?.items));
      },
      () => setFailed(true)
    );
  }, [uid]);

  const save = (next: BuyNote[]) => {
    setNotes(next);
    const fail = () => toast.error('Could not save your note. Please try again.');
    if (uid) {
      setDoc(doc(db, 'users', uid, 'meta', 'buyNotes'), { items: next }).catch(fail);
      return;
    }
    try {
      localStorage.setItem(GUEST_KEY, JSON.stringify(next));
    } catch {
      fail();
    }
  };

  return { notes, failed, save };
}
