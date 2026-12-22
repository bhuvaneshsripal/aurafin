import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/toastStore';
import { isAnonymousUser } from './useFirestoreSync';
import { cleanBuyNotes, type BuyNote } from '../utils/buyNotes';

const GUEST_KEY = 'aurafin-buy-notes';
/** Tells the other users of this hook that a guest's list changed (signed-in users get this from Firestore). */
const GUEST_EVENT = 'aurafin-buy-notes-changed';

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
      const read = () => setNotes(readGuest());
      read();
      window.addEventListener(GUEST_EVENT, read);
      return () => window.removeEventListener(GUEST_EVENT, read);
    }
    setNotes(null);
    return onSnapshot(
      doc(db, 'users', uid, 'meta', 'buyNotes'),
      // Needed to hear the server confirm "no notes yet": when the cache already said so, only the
      // metadata changes, and without this the page would stay on "Loading".
      { includeMetadataChanges: true },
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
      window.dispatchEvent(new Event(GUEST_EVENT));
    } catch {
      fail();
    }
  };

  return { notes, failed, save };
}
