/**
 * Keeps each past day's profit / loss on the Weekly AVG tab fixed.
 * A day that has already ended is saved the first time it is calculated and shown as saved after that, so
 * later price corrections, new buys or sales never change it. Only today's day (still live) is recalculated.
 * Saved on this device, per profile.
 */
const KEY = 'aurafin.weeklyFrozen.v1';
type Store = Record<string, Record<string, Record<string, number>>>; // scope → stock → day → value
const KEEP_DAYS = 30;

const pad = (n: number) => String(n).padStart(2, '0');
export const localIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

/**
 * `stocks`: stock key → (day → computed value). Returns the same shape where every day before today is the
 * saved value when there is one. When `save` is true, days not saved yet are saved now.
 */
export function freezePastDays(
  scope: string,
  stocks: Record<string, Record<string, number>>,
  save: boolean,
): Record<string, Record<string, number>> {
  const today = localIso();
  const store = read();
  const mine = (store[scope] ??= {});
  let changed = false;
  const out: Record<string, Record<string, number>> = {};
  for (const [stock, days] of Object.entries(stocks)) {
    const saved = (mine[stock] ??= {});
    const res: Record<string, number> = {};
    for (const [iso, v] of Object.entries(days)) {
      if (iso >= today) { res[iso] = v; continue; } // today (live)
      if (typeof saved[iso] === 'number') { res[iso] = saved[iso]; continue; }
      res[iso] = v;
      if (save) { saved[iso] = v; changed = true; }
    }
    out[stock] = res;
  }
  if (changed) {
    try {
      const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - KEEP_DAYS);
      const min = localIso(cutoff);
      for (const sc of Object.values(store)) for (const st of Object.values(sc)) for (const d of Object.keys(st)) if (d < min) delete st[d];
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch { /* storage is best-effort */ }
  }
  return out;
}
