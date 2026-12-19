import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { inToast } from '../../utils/toastGuard';

/**
 * Small "i" button that reveals longer explanatory text.
 * Use it instead of printing helper/description paragraphs under labels and
 * section titles, so forms stay clean and the detail is one tap away.
 *
 *   <InfoTip>Sets the 15-year term, loan and withdrawal windows.</InfoTip>
 *
 * - Opens on click/tap or Enter/Space; click the "i" again, tap anywhere else,
 *   scroll it out of view, or press Esc to close it.
 * - Only one tip is open at a time.
 * - The popover renders in a portal above modals and sheets, so it is never
 *   clipped by an overflow container or hidden behind another layer.
 * - It stays inside the screen (flips above/below, shifts sideways, scrolls
 *   if the text is very long) and points at its "i" with a small arrow.
 * - The tap target is at least ~28px without changing the layout.
 */

const OPEN_EVENT = 'aurafin:infotip-open';
const WIDTH = 288;
const GAP = 10;
const EDGE = 8;

type Pos = { left: number; top: number; above: boolean; arrow: number; maxH: number };

export default function InfoTip({
  children,
  label = 'More info',
  size = 14,
  className = '',
}: {
  children: ReactNode;
  label?: string;
  size?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const place = () => {
    const b = btnRef.current?.getBoundingClientRect();
    if (!b) return;
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    // the "i" scrolled out of view: close instead of floating in the wrong place
    if (b.bottom < 0 || b.top > vh || b.right < 0 || b.left > vw) {
      setOpen(false);
      return;
    }
    const w = Math.min(WIDTH, vw - EDGE * 2);
    const h = tipRef.current?.offsetHeight ?? 0;
    const cx = b.left + b.width / 2;
    const left = Math.max(EDGE, Math.min(cx - w / 2, vw - w - EDGE));
    const spaceBelow = vh - b.bottom - GAP - EDGE;
    const spaceAbove = b.top - GAP - EDGE;
    const above = h > spaceBelow && spaceAbove > spaceBelow;
    const maxH = Math.max(80, above ? spaceAbove : spaceBelow);
    setPos({
      left,
      top: above ? b.top - GAP : b.bottom + GAP,
      above,
      arrow: Math.max(12, Math.min(cx - left, w - 12)),
      maxH,
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    place();
    // re-measure once the popover has its real height
    const r = requestAnimationFrame(place);
    return () => cancelAnimationFrame(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      if (inToast(e.target)) return;
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || tipRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== id) setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_EVENT, onOther);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    window.visualViewport?.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_EVENT, onOther);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      window.visualViewport?.removeEventListener('resize', onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const w = typeof window === 'undefined' ? WIDTH : Math.min(WIDTH, window.innerWidth - EDGE * 2);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={(e) => {
          // inside a <label>/<button>/link, a click would otherwise activate the parent
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => {
            if (!v) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
            return !v;
          });
        }}
        // the invisible ::before grows the tap area to ~30px without moving anything around it
        className={`relative inline-flex items-center justify-center align-middle shrink-0 rounded-full leading-none touch-manipulation before:absolute before:-inset-2 before:content-[''] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
          open ? 'text-brand-600' : 'text-slate-400 hover:text-brand-600'
        } ${className}`}
      >
        <Info size={size} strokeWidth={2} />
      </button>
      {open &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            style={{
              position: 'fixed',
              zIndex: 1100,
              width: w,
              left: pos?.left ?? 0,
              top: pos?.top ?? 0,
              maxHeight: pos?.maxH,
              transform: pos?.above ? 'translateY(-100%)' : undefined,
              visibility: pos ? 'visible' : 'hidden',
            }}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('a')) return; // let links work
              if (window.getSelection()?.toString()) return; // let people select text
              setOpen(false);
            }}
            className="rounded-xl border border-line bg-surface text-ink-2 shadow-lg px-3.5 py-3 text-[13px] font-normal leading-relaxed normal-case tracking-normal text-left whitespace-normal overflow-y-auto overscroll-contain"
          >
            {children}
            {pos && (
              <span
                aria-hidden="true"
                className="absolute h-2.5 w-2.5 rotate-45 bg-surface border-line"
                style={{
                  left: pos.arrow - 5,
                  ...(pos.above
                    ? { bottom: -6, borderRightWidth: 1, borderBottomWidth: 1 }
                    : { top: -6, borderLeftWidth: 1, borderTopWidth: 1 }),
                }}
              />
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/** A small "ⓘ Note" line: the explanation sits behind the icon instead of being printed on the page. */
export function InfoNote({
  children,
  label = 'Note',
  className = '',
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-slate-500 ${className}`}>
      <InfoTip>{children}</InfoTip>
      <span>{label}</span>
    </span>
  );
}
