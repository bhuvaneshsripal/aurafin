import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * `useState` that remembers its value for the Back button.
 *
 * Opening a page from the menu starts it fresh (the default value). But when the person goes to another
 * page and comes Back (or Forward) to this one, the page is rebuilt from scratch, which used to throw away
 * things like the filters they had picked, what they had typed in a search box, or which card was in front.
 * With this hook that state comes back exactly as they left it.
 *
 * - `key` only needs to be unique within the page (the page's path is added for you).
 * - Also copied to sessionStorage, so a browser refresh brings the page back exactly as it was (once per
 *   page load; anything opened afterwards starts at the default as usual).
 * - A page opened any other way than Back / Forward (menu, link, new navigation) always starts at the default.
 * - Each history entry restores once, so a part of the page that mounts later is not given stale values.
 */
const memory = new Map<string, unknown>();
const consumed = new Set<string>();

const STORE_PREFIX = 'aurafin:bs:';
// Decided once per page load: was this load a refresh? Only then are saved values brought back.
const isReload = (() => {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === 'reload';
  } catch {
    return false;
  }
})();
const reloadUsed = new Set<string>();

function readSaved(slot: string): { found: boolean; value?: unknown } {
  if (!isReload || reloadUsed.has(slot)) return { found: false };
  reloadUsed.add(slot);
  try {
    const raw = sessionStorage.getItem(STORE_PREFIX + slot);
    if (raw !== null) return { found: true, value: JSON.parse(raw) };
  } catch {
    /* best-effort */
  }
  return { found: false };
}

export function useBackState<T>(key: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const { key: entry, pathname } = useLocation();
  const navType = useNavigationType();
  const slot = `${pathname}::${key}`;
  const token = `${entry}::${slot}`;

  const [value, setValue] = useState<T>(() => {
    const saved = readSaved(slot);
    if (saved.found) return saved.value as T;
    if (navType === 'POP' && memory.has(slot) && !consumed.has(token)) return memory.get(slot) as T;
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });

  useEffect(() => {
    consumed.add(token);
  }, [token]);
  useEffect(() => {
    memory.set(slot, value);
    try {
      sessionStorage.setItem(STORE_PREFIX + slot, JSON.stringify(value));
    } catch {
      /* best-effort */
    }
  }, [slot, value]);

  return [value, setValue];
}
