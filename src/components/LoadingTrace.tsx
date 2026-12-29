import { useEffect, useRef, useState, type ReactNode } from 'react';
import './loadingTrace.css';

/** A thin green line round a card while its values load, with the real time taken.
 *  The total wait isn't known in advance, so the line runs round until the values arrive,
 *  then closes into a full outline and fades. A card that is already loaded shows nothing. */
export default function LoadingTrace({ loading, children }: { loading: boolean; children: ReactNode }) {
  const start = useRef(performance.now());
  const wasLoading = useRef(loading);
  const [now, setNow] = useState(() => performance.now());
  const [took, setTook] = useState<number | null>(null);

  useEffect(() => {
    if (loading) {
      // A new wait (e.g. after switching profile) restarts the clock.
      if (!wasLoading.current) start.current = performance.now();
      wasLoading.current = true;
      setTook(null);
      const t = window.setInterval(() => setNow(performance.now()), 100);
      return () => window.clearInterval(t);
    }
    if (wasLoading.current) {
      wasLoading.current = false;
      setTook((performance.now() - start.current) / 1000);
    }
  }, [loading]);

  return (
    <div className="load-trace">
      {children}
      {(loading || took !== null) && (
        <>
          <svg className={`load-trace-svg ${loading ? 'is-loading' : 'is-done'}`} aria-hidden="true">
            <rect rx="20" pathLength="100" />
          </svg>
          <span className="load-trace-time" role="status">
            {loading ? `Loading… ${Math.max(0, (now - start.current) / 1000).toFixed(1)} s` : `Loaded in ${took!.toFixed(1)} s`}
          </span>
        </>
      )}
    </div>
  );
}
