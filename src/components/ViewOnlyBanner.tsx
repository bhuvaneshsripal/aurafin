import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';

function timeAgo(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Thin strip under the top bar on a share link: says the page is read-only and how fresh it is. */
export default function ViewOnlyBanner({ ownerName, updatedAt }: { ownerName: string; updatedAt: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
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
    </div>
  );
}
