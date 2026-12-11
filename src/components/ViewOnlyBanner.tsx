import { useEffect, useState } from 'react';
import { Eye, RefreshCw } from 'lucide-react';
import { visibleInterval } from '../utils/visibleInterval';

function timeAgo(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Thin strip under the top bar on a share link: says the page is read-only and how fresh it is. */
export default function ViewOnlyBanner({
  ownerName,
  updatedAt,
  onRefresh,
}: {
  ownerName: string;
  updatedAt: number;
  /** Manual refresh: reloads the shared copy, prices and index levels. */
  onRefresh?: () => Promise<void>;
}) {
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (busy || !onRefresh) return;
    setBusy(true);
    const started = Date.now();
    try {
      await onRefresh();
    } finally {
      // Keep the spinner up long enough to be seen, even when the answer is instant.
      window.setTimeout(() => setBusy(false), Math.max(0, 600 - (Date.now() - started)));
    }
  };
  useEffect(() => {
    return visibleInterval(() => tick((n) => n + 1), 30_000);
  }, []);
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 px-4 py-1.5 text-[12.5px] font-medium bg-primary-soft text-primary-ink border-b border-line-soft"
    >
      <Eye size={14} className="shrink-0" />
      <span className="truncate">
        View only{ownerName ? ` · ${ownerName}'s portfolio` : ''} · Updated {timeAgo(updatedAt)}
      </span>
      {onRefresh && (
        <button
          type="button"
          onClick={refresh}
          disabled={busy}
          aria-label="Refresh"
          title="Refresh"
          className="ml-1 -my-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-70"
        >
          <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
        </button>
      )}
    </div>
  );
}
