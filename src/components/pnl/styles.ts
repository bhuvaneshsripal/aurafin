import { cn } from '../ui/cn';

/** One look for every box and filter button on the Performance page. */
export const card = 'rounded-2xl border border-line bg-surface shadow-card';
export const chip = (active: boolean) =>
  cn(
    '!rounded-md inline-flex h-8 shrink-0 items-center whitespace-nowrap border px-3 text-xs font-semibold transition-colors',
    active ? 'border-transparent bg-brand-600 text-white dark:bg-brand-500' : 'border-line bg-surface text-muted hover:bg-surface-hover hover:text-ink',
  );
export const chipRow = 'no-scrollbar flex gap-2 overflow-x-auto overflow-y-hidden';
