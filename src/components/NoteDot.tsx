import { useNoteDotStore } from '../store/noteDotStore';

/** Red dot on the Note navigation while a target price is reached. Place inside a `relative` parent. */
export default function NoteDot({ className = '-top-0.5 -right-0.5' }: { className?: string }) {
  const reached = useNoteDotStore((s) => s.reached);
  if (!reached) return null;
  return (
    <span
      role="img"
      aria-label="Target price reached"
      className={`pointer-events-none absolute h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-900 ${className}`}
    />
  );
}
