import { useEffect, useRef, useState } from 'react';
import { Check, FileSpreadsheet, Loader2 } from 'lucide-react';
import { cn } from './ui/cn';

type Status = 'idle' | 'loading' | 'done';

interface ExportButtonProps {
  /** Runs the export. Resolve `true` once the file has been downloaded; `false` (or throw) if it did not happen. */
  onExport: () => Promise<boolean> | boolean;
  /** Shown in the hover hint, e.g. "Aurafin_Ravi.xlsx". */
  fileName: string;
  disabled?: boolean;
  /** 'responsive' = icon on phones, icon + "Export" text from the sm breakpoint up. 'round' = circular icon-only.
   *  'wide' = full-size button that always shows its text (used on the Reports screen). */
  variant?: 'responsive' | 'round' | 'wide';
  className?: string;
}

/**
 * Green spreadsheet export button with a hover hint and three states:
 * ready → preparing (spinner) → downloaded (tick, for ~2 s).
 */
export default function ExportButton({ onExport, fileName, disabled, variant = 'responsive', className }: ExportButtonProps) {
  const [status, setStatus] = useState<Status>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const run = async () => {
    if (status === 'loading') return;
    setStatus('loading');
    let ok = false;
    try {
      ok = await onExport();
    } catch {
      ok = false;
    }
    if (!ok) {
      setStatus('idle');
      return;
    }
    setStatus('done');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 2000);
  };

  const icon =
    status === 'loading' ? (
      <Loader2 size={16} className="animate-spin" aria-hidden />
    ) : status === 'done' ? (
      <Check size={16} strokeWidth={2.25} aria-hidden />
    ) : (
      <FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden />
    );
  const text = status === 'loading' ? 'Preparing' : status === 'done' ? 'Downloaded' : variant === 'wide' ? 'Download Excel' : 'Export';
  const hint = status === 'idle' ? `Download Excel: ${fileName}` : text === 'Preparing' ? 'Preparing your file…' : 'Saved to your downloads';

  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        onClick={run}
        disabled={disabled}
        aria-label={`Export Excel — ${hint}`}
        aria-busy={status === 'loading'}
        className={cn(
          'keep-round inline-flex items-center justify-center gap-2 border font-medium transition-colors',
          'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
          'dark:border-emerald-700/60 dark:bg-emerald-900/30 dark:text-emerald-300 dark:hover:bg-emerald-900/50',
          'disabled:opacity-40 disabled:pointer-events-none',
          variant === 'round'
            ? 'h-9 w-9 rounded-full'
            : variant === 'wide'
              ? 'h-10 w-full rounded-xl px-4 text-sm sm:w-auto'
              : 'h-9 w-9 rounded-xl text-sm sm:w-auto sm:px-3.5',
          className
        )}
      >
        {icon}
        {variant === 'responsive' && <span className="hidden sm:inline">{text}</span>}
        {variant === 'wide' && <span>{text}</span>}
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute right-0 top-full z-30 mt-1.5 hidden whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 sm:block dark:bg-slate-100 dark:text-slate-900"
      >
        {hint}
      </span>
      <span className="sr-only" aria-live="polite">{status === 'done' ? 'Excel file downloaded' : ''}</span>
    </span>
  );
}
