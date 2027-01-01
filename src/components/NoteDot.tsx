import { useNoteDotStore } from '../store/noteDotStore';

/** Red badge on the Note navigation: how many stocks have reached their target price.
 *  Place inside a `relative` parent. */
export default function NoteDot({ className = '-top-1.5 -right-2' }: { className?: string }) {
  const count = useNoteDotStore((s) => s.count);
  if (!count) return null;
  return (
    <span
      role="img"
      aria-label={`${count} ${count === 1 ? 'stock has' : 'stocks have'} reached the target price`}
      className={`pointer-events-none absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-900 ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
