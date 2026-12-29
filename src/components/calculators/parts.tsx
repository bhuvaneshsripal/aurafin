import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import { cn, inputClasses, RequiredMark } from '../ui';

export const money = (v: number) => formatCurrency(Math.round(v));

/** ₹ in the Indian short form: 12.5 K, 4.2 L, 1.35 Cr. */
export function short(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  const f = (x: number) => String(Number(x.toFixed(x >= 100 ? 0 : 2)));
  if (a >= 1e7) return `${sign}₹${f(a / 1e7)} Cr`;
  if (a >= 1e5) return `${sign}₹${f(a / 1e5)} L`;
  if (a >= 1e3) return `${sign}₹${f(a / 1e3)} K`;
  return `${sign}₹${Math.round(a)}`;
}

export function Panel({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-surface rounded-2xl border border-line p-5 sm:p-7 space-y-5 min-w-0', className)}>
      {title && <h2 className="text-base font-semibold text-ink">{title}</h2>}
      {children}
    </section>
  );
}

/** Inputs on the left (stay in view while scrolling on wide screens), results on the right. */
export function Layout({ inputs, children }: { inputs: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] gap-6 items-start">
      <div className="space-y-6 lg:sticky lg:top-20">{inputs}</div>
      <div className="space-y-6 min-w-0">{children}</div>
    </div>
  );
}

export function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      {label && (
        <span className="text-sm font-medium text-muted mb-1 block">
          {label}
          {required && <RequiredMark />}
        </span>
      )}
      {children}
    </label>
  );
}

interface NumberFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  /** Give min and max to show a slider under the box. */
  min?: number;
  max?: number;
  step?: number;
  /** Show the amount as "₹25 L" under the box. */
  rupees?: boolean;
}

export function NumberField({ label, value, onChange, required, min, max, step, rupees }: NumberFieldProps) {
  return (
    <div>
      <Field label={label} required={required}>
        <input
          type="number"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={inputClasses}
        />
      </Field>
      {max !== undefined && (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={min ?? 0}
          max={max}
          step={step ?? 1}
          value={Number(value) || 0}
          onChange={(e) => onChange(e.target.value)}
          className="w-full mt-2 accent-brand-600 cursor-pointer"
        />
      )}
      {rupees && Number(value) >= 1000 && <p className="text-xs text-muted mt-0.5">{short(Number(value))}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-start gap-2 text-sm text-muted cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 accent-brand-600" />
      <span>{label}</span>
    </label>
  );
}

export function Stats({ items }: { items: { label: string; value: string; hint?: string; accent?: boolean }[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {items.map((s) => (
        <div
          key={s.label}
          className={cn(
            'relative rounded-2xl border border-line bg-surface p-5 min-w-0',
          )}
        >
          {s.accent && <span aria-hidden className="absolute left-0 top-5 bottom-5 w-[3px] rounded-r-full bg-brand-600 dark:bg-brand-400" />}
          <p className="text-xs font-medium text-muted">{s.label}</p>
          <p className={cn('text-xl sm:text-2xl font-bold mt-1 tabular-nums break-words', s.accent ? 'text-brand-600 dark:text-brand-300' : 'text-ink')}>{s.value}</p>
          {s.hint && <p className="text-xs mt-0.5 text-muted">{s.hint}</p>}
        </div>
      ))}
    </div>
  );
}

/** One bar split into two parts, e.g. invested vs returns. */
export function SplitBar({ a, b }: { a: { label: string; value: number }; b: { label: string; value: number } }) {
  const total = Math.max(0, a.value) + Math.max(0, b.value);
  if (total <= 0) return null;
  const share = Math.round((Math.max(0, a.value) / total) * 100);
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-brand-600">
        <div className="bg-slate-300 dark:bg-slate-600" style={{ width: `${share}%` }} />
      </div>
      <div className="flex justify-between gap-3 text-xs text-muted mt-1.5">
        <span>{a.label} {share}%</span>
        <span>{b.label} {100 - share}%</span>
      </div>
    </div>
  );
}

export interface Series {
  label: string;
  values: number[];
  dashed?: boolean;
}

/** A small SVG line chart: no chart library to download. Hover or touch to read any year. */
export function GrowthChart({ x, series }: { x: number[]; series: Series[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 260;
  const L = 62;
  const R = 10;
  const T = 10;
  const B = 24;
  const xMax = x[x.length - 1] || 1;
  const top = Math.max(1, ...series.flatMap((s) => s.values));
  const px = (v: number) => L + (v / xMax) * (width - L - R);
  const py = (v: number) => T + (1 - Math.max(0, v) / top) * (H - T - B);
  const at = hover !== null && hover < x.length ? hover : null;

  const pick = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const target = ((clientX - rect.left - L) / (width - L - R)) * xMax;
    let best = 0;
    x.forEach((v, i) => {
      if (Math.abs(v - target) < Math.abs(x[best] - target)) best = i;
    });
    setHover(best);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted mb-2 min-h-4">
        {at !== null && <span className="font-semibold text-ink">Year {x[at]}</span>}
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className={cn('inline-block w-4 border-t-2', s.dashed ? 'border-dashed border-slate-400' : 'border-brand-600')} />
            {s.label}
            {at !== null && <span className="text-ink font-medium">{money(s.values[at])}</span>}
          </span>
        ))}
      </div>
      <div ref={box} onPointerLeave={() => setHover(null)} onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)}>
        <svg width="100%" height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={`${series.map((s) => s.label).join(' and ')} by year`} className="block">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={L} x2={width - R} y1={py(top * f)} y2={py(top * f)} stroke="var(--color-line)" />
              <text x={L - 8} y={py(top * f) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{short(top * f)}</text>
            </g>
          ))}
          {[0, 0.5, 1].map((f) => (
            <text key={f} x={px(xMax * f)} y={H - 6} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'} fontSize="11" fill="var(--color-muted)">
              Year {Number((xMax * f).toFixed(1))}
            </text>
          ))}
          {series.map((s) => (
            <polyline
              key={s.label}
              fill="none"
              stroke={s.dashed ? '#94a3b8' : 'var(--color-brand-600)'}
              strokeWidth={2}
              strokeDasharray={s.dashed ? '5 4' : undefined}
              points={s.values.map((v, i) => `${px(x[i])},${py(v)}`).join(' ')}
            />
          ))}
          {at !== null && (
            <g>
              <line x1={px(x[at])} x2={px(x[at])} y1={T} y2={H - B} stroke="var(--color-muted)" strokeDasharray="3 3" />
              {series.map((s) => (
                <circle key={s.label} cx={px(x[at])} cy={py(s.values[at])} r={4} fill={s.dashed ? '#94a3b8' : 'var(--color-brand-600)'} />
              ))}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

/** Year-by-year figures, with a CSV download. Closed until asked for, so it costs nothing to draw. */
export function YearTable({ head, rows, fileName }: { head: string[]; rows: number[][]; fileName: string }) {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;

  const download = () => {
    const csv = [head, ...rows.map((r) => r.map((v, i) => (i ? Math.round(v) : v)))].map((r) => r.join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-sm font-semibold text-ink">
          {open ? '▾' : '▸'} Year-by-year table
        </button>
        <button type="button" onClick={download} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-brand-300">
          <Download size={15} /> CSV
        </button>
      </div>
      {open && (
        <div className="overflow-auto max-h-96">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-muted text-xs">
                {head.map((h, i) => (
                  <th key={h} className={cn('sticky top-0 bg-surface py-2 font-medium', i ? 'text-right pl-3' : 'text-left')}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[0]} className="border-t border-line-soft">
                  {r.map((v, i) => (
                    <td key={i} className={cn('py-1.5', i ? 'text-right pl-3 text-ink' : 'text-muted')}>{i ? money(v) : v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
