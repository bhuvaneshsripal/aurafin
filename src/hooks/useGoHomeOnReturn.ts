import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/** Away at least this long (app closed or sent to the background) and it opens on Overview again. */
const AWAY_MS = 30_000;

/**
 * Opening the app after leaving it always lands on Overview, not on the page you were last on.
 * A full restart is handled in App.tsx (the address is reset before the router mounts); this covers
 * the app being brought back from the background, where the old page would otherwise still be showing.
 * A quick switch to another app (under 30 seconds) keeps the current page.
 */
export function useGoHomeOnReturn(enabled = true) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!enabled) return;
    let hiddenAt: number | null = null;

    const goHome = () => {
      const { pathname, search } = window.location;
      if (pathname === '/' && !search) return;
      navigate('/', { replace: true });
      window.scrollTo(0, 0);
    };
    const onHidden = () => {
      if (hiddenAt === null) hiddenAt = Date.now();
    };
    const onShown = () => {
      const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (away >= AWAY_MS) goHome();
    };
    const onVisibility = () => (document.visibilityState === 'hidden' ? onHidden() : onShown());
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) onShown();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHidden);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHidden);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [enabled, navigate]);
}
