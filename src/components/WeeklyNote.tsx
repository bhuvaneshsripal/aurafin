import { useState } from 'react';
import { Info, X } from 'lucide-react';
import { cn } from './ui';

/**
 * A small note with an X. Cancel it and it stays hidden for the rest of the week,
 * then comes back on the next Saturday (and can be cancelled again).
 *
 * "Week" here runs Saturday → Friday in the device's local time.
 */

const STORE_KEY = 'aurafin_weekly_note_dismissed';

const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The most recent Saturday on or before `now`, as YYYY-MM-DD (local time). */
export function latestSaturdayKey(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); // Sat(6) -> 0, Sun(0) -> 1, ... Fri(5) -> 6
  return key(d);
}

function readDismissed(): string | null {
  try {
    return localStorage.getItem(STORE_KEY);
  } catch {
    return null;
  }
}

export default function WeeklyNote({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);

  // Hidden if it was cancelled on/after the latest Saturday; a new Saturday brings it back.
  if (dismissed && dismissed >= latestSaturdayKey()) return null;

  const cancel = () => {
    const today = key(new Date());
    setDismissed(today);
    try {
      localStorage.setItem(STORE_KEY, today);
    } catch {
      /* storage blocked: it just hides until the page reloads */
    }
  };

  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-2',
        className
      )}
    >
      <Info size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        onClick={cancel}
        aria-label="Dismiss note until next Saturday"
        className="-m-1 shrink-0 rounded-full p-1 text-muted hover:bg-surface-hover hover:text-ink"
      >
        <X size={16} />
      </button>
    </div>
  );
}
