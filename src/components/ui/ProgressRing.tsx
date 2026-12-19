import type { ReactNode } from 'react';
import { cn } from './cn';

/** Circular progress: how far along a target you are. */
export default function ProgressRing({
  percent,
  size = 64,
  stroke = 8,
  className,
  children,
  spinning = false,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  className?: string;
  /** Centre content; defaults to "62%". */
  children?: ReactNode;
  /** Loading / empty state: show a short arc circling the ring instead of a static value. */
  spinning?: boolean;
}) {
  const pct = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={spinning ? undefined : Math.round(pct)}
      aria-busy={spinning || undefined}
      className={cn('relative shrink-0', className)}
      style={{ width: size, height: size }}
    >
      <div className={cn('h-full w-full', spinning && 'animate-ring-spin')}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-200 dark:stroke-slate-700" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={spinning ? `${c * 0.28} ${c}` : c}
            strokeDashoffset={spinning ? 0 : c * (1 - pct / 100)}
            className={cn(
              'stroke-brand-600 dark:stroke-brand-400',
              !spinning && 'transition-[stroke-dashoffset] duration-500'
            )}
          />
        </svg>
      </div>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold font-numeric text-ink">
        {children ?? `${Math.round(pct)}%`}
      </span>
    </div>
  );
}
