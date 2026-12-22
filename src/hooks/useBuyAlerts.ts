import { useEffect } from 'react';
import { toast } from '../store/toastStore';
import type { BuyNote } from '../utils/buyNotes';

const KEY = 'aurafin-note-alerted';

/** Says once, per note and buy price, that a stock has come down to it (while the Note page is open). */
export function useBuyAlerts(reached: BuyNote[]) {
  const signature = reached.map((n) => `${n.id}@${n.buyPrice}`).join(',');
  useEffect(() => {
    if (!signature) return;
    let told: string[] = [];
    try {
      told = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
    } catch {
      /* start fresh */
    }
    const fresh = reached.filter((n) => !told.includes(`${n.id}@${n.buyPrice}`));
    if (fresh.length === 0) return;
    for (const n of fresh) {
      const text = `${n.name.toUpperCase()} has reached your buy price of ${n.market === 'US' ? '$' : '₹'}${n.buyPrice}`;
      toast.success(text);
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Aurafin', { body: text });
      } catch {
        /* some phones only allow notifications from a service worker */
      }
    }
    try {
      localStorage.setItem(KEY, JSON.stringify([...told, ...fresh.map((n) => `${n.id}@${n.buyPrice}`)].slice(-200)));
    } catch {
      /* best-effort */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
}
