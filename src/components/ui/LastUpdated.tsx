import { ArrowDown } from 'lucide-react';
import { cn } from './cn';

/** "12:07 pm" (null until there is a time). */
export function formatUpdatedTime(updatedAt: number | null | undefined): string | null {
  return updatedAt
    ? new Date(updatedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([AP])M/i, (_, a) => ` ${a.toLowerCase()}m`)
    : null;
}

/** "↓ Pull to refresh" with "Updated 12:07 pm" underneath. Shown at the foot of the main pages. */
export default function LastUpdated({
  updatedAt,
  className,
  hideTime,
}: {
  updatedAt: number | null | undefined;
  className?: string;
  /** Leave out the "Updated" line (when the page already shows it elsewhere). */
  hideTime?: boolean;
}) {
  const time = hideTime ? null : formatUpdatedTime(updatedAt);
  return (
    <div className={cn('flex flex-col items-center gap-0.5 pt-2 pb-1 text-xs text-muted', className)}>
      <span className="inline-flex items-center gap-1 md:hidden">
        <ArrowDown size={12} aria-hidden /> Pull to refresh
      </span>
      {time && <span className="font-semibold text-ink-2">Updated {time}</span>}
    </div>
  );
}
