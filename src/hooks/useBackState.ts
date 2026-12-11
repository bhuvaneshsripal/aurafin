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
 * - Remembered for the session only (in memory); a refresh starts clean, like before.
 * - A page opened any other way than Back / Forward (menu, link, new navigation) always starts at the default.
 * - Each history entry restores once, so a part of the page that mounts later is not given stale values.
 */
const memory = new Map<string, unknown>();
const consumed = new Set<string>();

export function useBackState<T>(key: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const { key: entry, pathname } = useLocation();
  const navType = useNavigationType();
  const slot = `${pathname}::${key}`;
  const token = `${entry}::${slot}`;

  const [value, setValue] = useState<T>(() => {
    if (navType === 'POP' && memory.has(slot) && !consumed.has(token)) return memory.get(slot) as T;
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });

  useEffect(() => {
    consumed.add(token);
  }, [token]);
  useEffect(() => {
    memory.set(slot, value);
  }, [slot, value]);

  return [value, setValue];
}
