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
  autoFocus?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** A slim amount field that opens the number keypad on phones. */
export default function NumberBox({ label, value, onChange, sign, autoFocus, ref }: Props) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[13px] font-medium text-muted">{label}</span>
      <span className="relative block">
        {sign && (
          <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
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
            'h-11 text-base transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-700 @min-[640px]:h-10 @min-[640px]:text-sm',
            sign ? 'pl-7 pr-3' : 'px-3',
          )}
        />
      </span>
    </label>
  );
}
