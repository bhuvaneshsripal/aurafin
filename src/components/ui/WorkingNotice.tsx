import { Construction } from 'lucide-react';
import { cn } from './cn';

/** Soft amber note for pages that are still being built: "This page is in working process". */
export default function WorkingNotice({
  title = 'This page is in working process',
  children = 'Some things here may change or not work yet.',
  className,
}: {
  title?: string;
  children?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
        className
      )}
    >
      <Construction size={20} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-[13px] opacity-90">{children}</p>
      </div>
    </div>
  );
}
