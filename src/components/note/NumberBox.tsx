import type { Ref } from 'react';
import { cn } from '../ui';

/** Keeps digits and one decimal point, so "₹1,000.50" typed or pasted becomes "1000.50". */
const cleanAmount = (text: string) => {
  const [whole, ...rest] = text.replace(/rs\.?/i, '').replace(/[^\d.]/g, '').split('.');
  return rest.length ? `${whole}.${rest.join('')}` : whole;
};

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Currency sign shown inside the box. Leave out for a plain number (quantity). */
  sign?: string;
  /** The larger box for the one value a note cannot do without. */
  big?: boolean;
  autoFocus?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** A roomy amount field: the number keypad on phones, a large click target on laptops. */
export default function NumberBox({ label, value, onChange, sign, big, autoFocus, ref }: Props) {
  return (
    <label className="block min-w-0">
      <span className={cn('mb-1.5 block font-medium', big ? 'text-sm text-ink @min-[640px]:text-[13px] @min-[640px]:leading-normal' : 'text-[13px] text-muted')}>{label}</span>
      <span className="relative block">
        {sign && (
          <span aria-hidden className={cn('pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted', big ? 'text-2xl @min-[640px]:text-lg' : 'text-base')}>
            {sign}
          </span>
        )}
        <input
          ref={ref}
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={sign ? '0.00' : '0'}
          value={value}
          onChange={(e) => onChange(cleanAmount(e.target.value))}
          onFocus={(e) => e.currentTarget.select()}
          className={cn(
            'w-full min-w-0 scroll-mb-32 scroll-mt-28 border border-line bg-surface font-numeric tabular-nums text-ink placeholder:text-faint',
            'transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-700',
            big
              ? 'h-16 text-3xl font-semibold @min-[640px]:h-14 @min-[640px]:border-brand-600/50 @min-[640px]:text-xl'
              : 'h-[52px] text-lg font-medium @min-[640px]:h-14 @min-[640px]:text-base',
            sign ? (big ? 'pl-11 pr-4 @min-[640px]:pl-10 @min-[640px]:pr-3' : 'pl-9 pr-3 @min-[880px]:pl-8 @min-[880px]:pr-2') : 'px-4',
          )}
        />
      </span>
    </label>
  );
}
