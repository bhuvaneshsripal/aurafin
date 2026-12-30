import { FileSpreadsheet, Trash2 } from 'lucide-react';
import CustomSelect from './CustomSelect';
import { confirmAction } from '../store/confirmStore';
import { formatCurrency, formatPreciseCurrency, hideNumber } from '../utils/privateFormat';
import { ASSET_TAXONOMY } from '../utils/taxonomy';
import type { ParsedRow } from '../utils/importParser';
import type { AssetClass } from '../types';

const ASSET_CLASS_OPTIONS = ASSET_TAXONOMY.flatMap((cat) =>
  cat.types.map((t) => ({ value: t.value, label: t.label, group: cat.label }))
);

const money = (v: number | undefined, currency: string) => (v ? formatPreciseCurrency(v, currency) : '—');
const priceOf = (r: ParsedRow) => r.currentPrice ?? (r.quantity && r.value > 0 ? r.value / r.quantity : undefined);
const tone = (v: number) => (v >= 0 ? 'text-positive' : 'text-negative');

function Pnl({ value, percent, currency }: { value?: number; percent?: number; currency: string }) {
  if (value === undefined) return <span className="text-muted">—</span>;
  return (
    <span className={`whitespace-nowrap ${tone(value)}`}>
      {value >= 0 ? '+' : ''}
      {formatPreciseCurrency(value, currency)}
      {percent !== undefined && (
        <span className="text-xs ml-1">
          ({value >= 0 ? '+' : ''}
          {hideNumber(percent.toFixed(2))}%)
        </span>
      )}
    </span>
  );
}

interface Props {
  fileName: string;
  rows: ParsedRow[];
  onClassChange: (index: number, assetClass: AssetClass) => void;
  onRemove: (index: number) => void;
  onCancel: () => void;
}

/** Review of a parsed file: totals on top, then cards on phones and a table on wider screens. */
export default function ImportReview({ fileName, rows, onClassChange, onRemove, onCancel }: Props) {
  const valid = rows.filter((r) => r.valid);
  const currency = valid[0]?.currency ?? 'INR';
  const current = valid.reduce((s, r) => s + r.value, 0);
  const costed = valid.filter((r) => r.investedValue);
  const invested = costed.reduce((s, r) => s + (r.investedValue ?? 0), 0);
  const pnl = invested > 0 ? costed.reduce((s, r) => s + r.value, 0) - invested : undefined;

  const remove = (i: number) =>
    void confirmAction({ title: 'Remove this row?', description: 'It will not be imported.', confirmLabel: 'Remove' }).then(
      (ok) => { if (ok) onRemove(i); }
    );

  const classPicker = (r: ParsedRow, i: number, width: string) => (
    <CustomSelect
      value={r.assetClass}
      onChange={(v) => onClassChange(i, v as AssetClass)}
      className={`border border-line rounded-lg px-3 py-2 text-xs ${width}`}
      options={ASSET_CLASS_OPTIONS}
    />
  );

  const removeButton = (r: ParsedRow, i: number) => (
    <button
      type="button"
      onClick={() => remove(i)}
      aria-label={`Remove ${r.name || 'row'}`}
      title="Remove"
      className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-lg text-muted hover:text-negative hover:bg-negative-soft"
    >
      <Trash2 size={16} />
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="bg-surface rounded-2xl border border-line p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-ink">
            <FileSpreadsheet size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{fileName}</p>
            <p className="text-xs text-muted">{valid.length} of {rows.length} holdings ready</p>
          </div>
          <button type="button" onClick={onCancel} className="h-10 px-3 rounded-lg border border-line text-xs font-medium text-muted hover:text-ink hover:bg-surface-hover">
            Cancel
          </button>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line-soft pt-3">
          {[
            ['Invested', invested ? formatCurrency(invested, currency) : '—', 'text-ink'],
            ['Current', formatCurrency(current, currency), 'text-ink'],
            ['P&L', pnl === undefined ? '—' : `${pnl >= 0 ? '+' : ''}${formatCurrency(pnl, currency)}`, pnl === undefined ? 'text-ink' : tone(pnl)],
          ].map(([label, text, color]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className={`mt-0.5 [overflow-wrap:anywhere] text-[15px] font-semibold tabular-nums ${color}`}>{text}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Phones: one card per holding, so every detail is visible without sideways scrolling. */}
      <ul className="space-y-3 md:hidden">
        {rows.map((r, i) => (
          <li key={i} className={`rounded-2xl border p-4 ${r.valid ? 'bg-surface border-line' : 'bg-negative-soft border-negative'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink break-words">{r.name || '—'}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {r.quantity ? `Qty ${hideNumber(+r.quantity.toFixed(4))}` : 'No quantity'}
                  {!r.valid && ' · Will be skipped'}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="text-sm font-semibold text-ink">{money(r.value, r.currency)}</p>
                <p className="mt-0.5 text-xs"><Pnl value={r.pnl} percent={r.pnlPercent} currency={r.currency} /></p>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
              {[
                ['Avg cost', money(r.avgCost, r.currency)],
                ['Price', money(priceOf(r), r.currency)],
                ['Invested', money(r.investedValue, r.currency)],
              ].map(([label, text]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-muted">{label}</dt>
                  <dd className="truncate text-ink">{text}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex items-center gap-2">
              <div className="flex-1 min-w-0">{classPicker(r, i, 'w-full h-10')}</div>
              {removeButton(r, i)}
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden md:block bg-surface rounded-2xl border border-line overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm tabular-nums">
          <thead className="bg-surface-muted text-muted">
            <tr>
              {['Name', 'Asset class', 'Qty', 'Avg cost', 'Price', 'Invested', 'Value', 'P&L', ''].map((h, i) => (
                <th key={i} className={`px-3 py-3 font-medium whitespace-nowrap ${i >= 2 ? 'text-right' : 'text-left'} ${i === 0 ? 'sticky left-0 bg-surface-muted' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.map((r, i) => (
              <tr key={i} className={r.valid ? '' : 'bg-negative-soft'}>
                <td className="sticky left-0 bg-surface px-3 py-2 font-medium text-ink">{r.name || '—'}</td>
                <td className="px-3 py-2">{classPicker(r, i, 'w-44')}</td>
                <td className="px-3 py-2 text-right">{r.quantity ? hideNumber(+r.quantity.toFixed(4)) : '—'}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{money(r.avgCost, r.currency)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{money(priceOf(r), r.currency)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{money(r.investedValue, r.currency)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap text-ink">{money(r.value, r.currency)}</td>
                <td className="px-3 py-2 text-right"><Pnl value={r.pnl} percent={r.pnlPercent} currency={r.currency} /></td>
                <td className="px-2 py-2">{removeButton(r, i)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
