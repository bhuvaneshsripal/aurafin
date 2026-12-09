import { VIEW_ONLY } from './viewOnly';

/**
 * Imported FIRST by main.tsx. On a share link the page must never read or change what the app keeps
 * in this browser: if the owner opens their own link, the app would otherwise pick up their saved
 * profile, privacy setting, cached prices or signed-in user, and the viewer's choices (active
 * profile, cached share data) would overwrite the owner's. So storage is swapped for an in-memory
 * copy for this page only. Only the light/dark theme is passed through to the real storage.
 */
if (VIEW_ONLY && typeof window !== 'undefined') {
  const PASS_THROUGH = new Set(['aurafin-theme']);

  const makeStorage = (real: Storage | null): Storage => {
    const mem = new Map<string, string>();
    const readReal = (key: string): string | null => {
      if (!real || !PASS_THROUGH.has(key)) return null;
      try {
        return real.getItem(key);
      } catch {
        return null;
      }
    };
    return {
      get length() {
        return mem.size;
      },
      key: (i: number) => Array.from(mem.keys())[i] ?? null,
      getItem: (key: string) => (mem.has(key) ? (mem.get(key) as string) : readReal(key)),
      setItem: (key: string, value: string) => {
        mem.set(key, String(value));
        if (real && PASS_THROUGH.has(key)) {
          try {
            real.setItem(key, String(value));
          } catch {
            /* ignore */
          }
        }
      },
      removeItem: (key: string) => {
        mem.delete(key);
      },
      clear: () => mem.clear(),
    } as Storage;
  };

  const swap = (name: 'localStorage' | 'sessionStorage', passThrough: boolean) => {
    let real: Storage | null = null;
    try {
      real = passThrough ? window[name] : null;
    } catch {
      real = null;
    }
    try {
      Object.defineProperty(window, name, { configurable: true, value: makeStorage(real) });
    } catch {
      /* a browser that forbids this keeps the real storage; writes are still blocked elsewhere */
    }
  };

  swap('localStorage', true);
  swap('sessionStorage', false);
}
