import { useState } from 'react';
import { Construction, X } from 'lucide-react';
import { cn } from './cn';

const KEY_PREFIX = 'aurafin.workingNotice.dismissedAt.';

/**
 * Start (local midnight) of the first Saturday strictly after `ts`.
 * A notice dismissed on a Saturday therefore stays hidden until the next one.
 */
export function nextSaturdayStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const daysAhead = (6 - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + daysAhead);
  return d.getTime();
}

function isDismissed(id: string): boolean {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + id);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    return Date.now() < nextSaturdayStart(at);
  } catch {
    return false;
  }
}

/**
 * Soft amber note for pages that are still being built: "This page is in working process".
 * Can be closed with the X; it comes back every Saturday and can be closed again.
 * Pass a unique `id` per page so each notice is dismissed on its own.
 */
export default function WorkingNotice({
  id = 'default',
  title = 'This page is in working process',
  children = 'Some things here may change or not work yet.',
  className,
}: {
  id?: string;
  title?: string;
  children?: string;
  className?: string;
}) {
  const [hidden, setHidden] = useState(() => isDismissed(id));
  if (hidden) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(KEY_PREFIX + id, String(Date.now()));
    } catch {
      /* storage blocked: still hide for this session */
    }
    setHidden(true);
  };

  return (
    <div
      role="status"
      className={cn(
        'flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
        className
      )}
    >
      <Construction size={20} className="shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[13px]">
          <span className="text-sm font-semibold">{title}</span>
          <span className="opacity-90"> — {children}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss notice"
        title="Dismiss (shows again every Saturday)"
        className="-mr-1 shrink-0 rounded-lg p-1.5 opacity-70 transition hover:bg-amber-100 hover:opacity-100 dark:hover:bg-amber-500/20"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
