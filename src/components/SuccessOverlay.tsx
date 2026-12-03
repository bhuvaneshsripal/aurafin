import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SUCCESS_FLASH_EVENT, type SuccessFlash } from '../utils/successFlash';

const SHOW_MS = 2300;
const DOTS = Array.from({ length: 12 }, (_, i) => i);

/** Full-screen "payment done" style confirmation: a green disc pops in with a ripple, the tick draws itself,
 *  little dots burst out, then the text rises. Closes by itself, or on tap. Mounted once in App. */
export default function SuccessOverlay() {
  const [flash, setFlash] = useState<(SuccessFlash & { key: number }) | null>(null);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<SuccessFlash>).detail;
      window.clearTimeout(timer.current);
      setLeaving(false);
      setFlash({ ...d, key: Date.now() });
      try { navigator.vibrate?.([18, 40, 24]); } catch { /* not supported */ }
      timer.current = window.setTimeout(() => dismiss(), SHOW_MS);
    };
    window.addEventListener(SUCCESS_FLASH_EVENT, on);
    return () => {
      window.removeEventListener(SUCCESS_FLASH_EVENT, on);
      window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dismiss = () => {
    window.clearTimeout(timer.current);
    setLeaving(true);
    timer.current = window.setTimeout(() => setFlash(null), 220);
  };

  if (!flash) return null;
  return createPortal(
    <div
      key={flash.key}
      role="status"
      aria-live="polite"
      onClick={dismiss}
      className={`success-flash fixed inset-0 z-[200] flex flex-col items-center justify-center bg-surface px-6 text-center ${leaving ? 'success-flash-out' : 'success-flash-in'}`}
    >
      <div className="relative flex h-40 w-40 items-center justify-center">
        <span className="success-ripple absolute inset-0 rounded-full bg-positive/20" />
        <span className="success-ripple success-ripple-2 absolute inset-0 rounded-full bg-positive/15" />
        {DOTS.map((i) => (
          <span key={i} className="success-dot absolute left-1/2 top-1/2 h-2 w-2 rounded-full bg-positive" style={{ ['--a' as string]: `${i * 30}deg`, animationDelay: `${0.28 + (i % 3) * 0.04}s` }} />
        ))}
        <span className="success-disc relative flex h-24 w-24 items-center justify-center rounded-full bg-positive text-surface shadow-lg">
          <svg viewBox="0 0 52 52" className="h-12 w-12" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M14 27 L23 36 L39 17" pathLength={1} className="success-tick" />
          </svg>
        </span>
      </div>
      <h2 className="success-text mt-6 text-xl font-bold text-ink">{flash.title}</h2>
      {flash.subtitle && <p className="success-text success-text-2 mt-1 text-sm text-muted">{flash.subtitle}</p>}
      {flash.note && (
        <div className="success-text success-text-3 absolute inset-x-4 bottom-[calc(24px+env(safe-area-inset-bottom))] mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-left text-[13px] text-surface">
          {flash.note}
        </div>
      )}
    </div>,
    document.body
  );
}
