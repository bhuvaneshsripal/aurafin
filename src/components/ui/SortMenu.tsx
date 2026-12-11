import { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Check } from 'lucide-react';
import { cn } from './cn';

export interface SortOption {
  id: string;
  label: string;
  /** Optional small grey hint under the label, e.g. "% change, High → Low". */
  hint?: string;
}

/** "Sort" button + dropdown with every order spelled out in words (Top gainers, Price High → Low ...). */
export default function SortMenu({
  options,
  value,
  onChange,
  className,
}: {
  options: SortOption[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.id === value) ?? options[0];
  const isDefault = current?.id === options[0]?.id;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Sort: ${current?.label}`}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'tap-scale inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold',
          isDefault ? 'border-line text-ink hover:bg-surface-hover' : 'border-brand-600 text-brand-700 dark:text-brand-300 bg-brand-50/60 dark:bg-brand-900/20'
        )}
      >
        <ArrowUpDown size={15} />
        <span className="max-w-[9rem] truncate">{isDefault ? 'Sort' : current?.label}</span>
      </button>
      {open && (
        <div role="listbox" className="absolute right-0 top-11 z-30 w-64 max-h-[60vh] overflow-y-auto rounded-xl border border-line bg-surface shadow-lg p-1">
          {options.map((o) => {
            const on = o.id === current?.id;
            return (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-hover',
                  on ? 'text-brand-700 dark:text-brand-300 font-semibold' : 'text-ink'
                )}
              >
                <span className="mt-0.5 w-4 shrink-0">{on && <Check size={14} />}</span>
                <span className="min-w-0">
                  <span className="block">{o.label}</span>
                  {o.hint && <span className="block text-[11px] font-normal text-muted">{o.hint}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
