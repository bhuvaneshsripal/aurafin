import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { inToast } from '../utils/toastGuard';

interface SuggestInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Suggestions shown in the app's own menu. The person can still type anything. */
  suggestions: string[];
  className?: string;
  placeholder?: string;
  id?: string;
  maxLength?: number;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * Text field with a suggestion list — the app-styled replacement for `<input list>` + `<datalist>`.
 * The native datalist is drawn by the browser (dark/grey, different on every OS) and does not open
 * on most phones; this one uses the same menu look as CustomSelect and works with touch.
 * Typing filters the list; tapping a row fills the field; any other text is kept as typed.
 */
export default function SuggestInput({
  value,
  onChange,
  suggestions,
  className = '',
  placeholder,
  id,
  maxLength,
  disabled,
  ariaLabel,
}: SuggestInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0, openUp: false });
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const unique = useMemo(() => [...new Set(suggestions.map((s) => s.trim()).filter(Boolean))], [suggestions]);

  // Show everything when the box is empty or already holds a full suggestion; otherwise filter as they type.
  const visible = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q || unique.some((s) => s.toLowerCase() === q)) return unique;
    return unique.filter((s) => s.toLowerCase().includes(q));
  }, [unique, value]);

  const reposition = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportH = window.visualViewport?.height ?? window.innerHeight;
    const menuMaxHeight = 224; // keep in sync with max-h-56 below
    const spaceBelow = viewportH - rect.bottom;
    const openUp = spaceBelow < menuMaxHeight + 12 && rect.top > spaceBelow;
    setCoords({ top: openUp ? rect.top : rect.bottom, left: rect.left, width: rect.width, openUp });
  };

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('resize', reposition);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, visible.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (inToast(e.target)) return;
      const target = e.target as Node;
      if (wrapRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open && activeIndex >= 0) optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setActiveIndex(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, visible.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open && activeIndex >= 0 && visible[activeIndex]) {
      e.preventDefault();
      pick(visible[activeIndex]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const hasMenu = open && visible.length > 0;

  return (
    <div ref={wrapRef} className="relative w-full">
      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value}
        disabled={disabled}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        role="combobox"
        aria-expanded={hasMenu}
        aria-autocomplete="list"
        onChange={(e) => {
          onChange(e.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={`${className} pr-9`}
      />
      {unique.length > 0 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Show suggestions"
          disabled={disabled}
          // Keep focus in the input so the keyboard doesn't flicker on touch devices.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (open) setOpen(false);
            else {
              inputRef.current?.focus();
              setOpen(true);
            }
          }}
          className="absolute right-0 top-0 flex h-full w-9 items-center justify-center text-slate-400"
        >
          <ChevronDown size={15} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      {hasMenu &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className={`animate-menu-in fixed z-[1000] max-h-56 overflow-y-auto overscroll-contain bg-white dark:bg-slate-800 border border-line rounded-xl shadow-lg py-1.5 ${
              coords.openUp ? '-translate-y-full' : ''
            }`}
            style={{ top: coords.top, left: coords.left, width: coords.width }}
          >
            {visible.map((s, i) => {
              const isSelected = s.toLowerCase() === value.trim().toLowerCase();
              return (
                <button
                  key={s}
                  ref={(el) => {
                    optionRefs.current[i] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  // mousedown would blur the input before the tap registers; keep focus and select on click.
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActiveIndex(i)}
                  onClick={() => pick(s)}
                  className={`w-full px-3.5 py-2.5 text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-medium'
                      : i === activeIndex
                        ? 'bg-slate-50 dark:bg-slate-700/60 text-ink-2'
                        : 'text-ink-2'
                  }`}
                >
                  <span className="block break-words">{s}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
