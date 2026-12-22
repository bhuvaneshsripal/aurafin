import { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Lock, Pencil, RotateCcw } from 'lucide-react';
import { Button, Card, IconButton, cn, inputClasses } from './ui';
import { confirmAction } from '../store/confirmStore';
import { formatPreciseCurrency } from '../utils/privateFormat';
import type { DayView } from '../utils/dailyLedger';
import { toIsoDate } from '../utils/date';

const sign = (n: number) => (n > 0.004 ? '+' : n < -0.004 ? '−' : '');
const tone = (n: number) => (n > 0.004 ? 'text-positive' : n < -0.004 ? 'text-negative' : 'text-muted');
const short = (n: number) => `${sign(n)}${new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.abs(n))}`;
const fullDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

interface Props {
  days: DayView[];
  privacyMode: boolean;
  canRecalculate: (iso: string) => boolean;
  onOverride: (iso: string, value: number | null) => void;
  onRecalculate: (iso: string) => void;
}

/** Month calendar of each day's profit / loss; tap a day for its stocks, or to correct its figure. */
export default function DailyHistory({ days, privacyMode, canRecalculate, onOverride, onRecalculate }: Props) {
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);

  const months = [...new Set(days.map((d) => d.iso.slice(0, 7)))].sort();
  const current = month && months.includes(month) ? month : months[months.length - 1];
  if (!current) return null;
  const at = months.indexOf(current);
  const inMonth = days.filter((d) => d.iso.startsWith(current));
  const byIso = new Map(inMonth.map((d) => [d.iso, d]));
  const total = inMonth.reduce((n, d) => n + d.total, 0);
  const [y, m] = current.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
  const length = new Date(y, m, 0).getDate();
  const day = selected ? byIso.get(selected) : undefined;
  const show = (n: number) => (privacyMode ? '••••' : `${sign(n)}${formatPreciseCurrency(Math.abs(n))}`);

  const download = () => {
    const lines = ['Date,Profit or loss', ...inMonth.map((d) => `${d.iso},${d.total.toFixed(2)}`)];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-pnl-${current}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Daily history</h3>
        <div className="flex items-center gap-1">
          <IconButton size="sm" label="Previous month" disabled={at <= 0} onClick={() => setMonth(months[at - 1])}>
            <ChevronLeft size={16} />
          </IconButton>
          <span className="w-28 text-center text-sm font-medium text-ink">
            {new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
          </span>
          <IconButton size="sm" label="Next month" disabled={at >= months.length - 1} onClick={() => setMonth(months[at + 1])}>
            <ChevronRight size={16} />
          </IconButton>
          <IconButton size="sm" label="Download this month (CSV)" onClick={download}>
            <Download size={15} />
          </IconButton>
        </div>
      </div>

      <p className="mt-1 text-xs text-muted">
        Month total <b className={cn('font-numeric', tone(total))}>{show(total)}</b> ·{' '}
        {inMonth.filter((d) => d.total > 0.004).length} green · {inMonth.filter((d) => d.total < -0.004).length} red
      </p>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => (
          <span key={w} className="text-[10px] font-medium text-muted">
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const iso = `${current}-${String(i + 1).padStart(2, '0')}`;
          const d = byIso.get(iso);
          return (
            <button
              key={iso}
              type="button"
              disabled={!d}
              onClick={() => {
                setSelected(iso);
                setDraft(null);
              }}
              aria-label={d ? `${fullDate(iso)}: ${show(d.total)}` : fullDate(iso)}
              className={cn(
                'min-h-12 min-w-0 rounded-lg px-0.5 py-1 ring-1 ring-transparent',
                !d ? 'text-muted/60' : d.total >= 0 ? 'bg-positive-soft' : 'bg-negative-soft',
                selected === iso && 'ring-ink/40'
              )}
            >
              <span className="block text-[10px] text-muted">{i + 1}</span>
              {d && <span className={cn('block truncate font-numeric text-[11px] font-bold', tone(d.total))}>{privacyMode ? '••' : short(d.total)}</span>}
            </button>
          );
        })}
      </div>

      {day && (
        <div className="mt-4 border-t border-line-soft pt-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-ink">{fullDate(day.iso)}</p>
              <p className="flex items-center gap-1 text-xs text-muted">
                {day.edited ? `Edited by you · calculated ${show(day.calculated)}` : day.locked ? <><Lock size={11} /> Saved</> : day.iso === toIsoDate(new Date()) ? 'Today, still moving' : 'Not final: some prices are missing'}
              </p>
            </div>
            <p className={cn('font-numeric text-lg font-bold', tone(day.total))}>{show(day.total)}</p>
          </div>

          {draft === null ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" leftIcon={<Pencil size={13} />} onClick={() => setDraft(day.total.toFixed(2))}>
                Edit figure
              </Button>
              {(day.edited || (day.locked && canRecalculate(day.iso))) && (
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<RotateCcw size={13} />}
                  onClick={async () => {
                    if (day.edited) return onOverride(day.iso, null);
                    if (await confirmAction({ title: 'Calculate this day again? The saved figures are replaced.', confirmLabel: 'Recalculate' })) onRecalculate(day.iso);
                  }}
                >
                  {day.edited ? 'Use calculated figure' : 'Recalculate'}
                </Button>
              )}
            </div>
          ) : (
            <form
              className="mt-2 flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim() === '' || !Number.isFinite(Number(draft))) return;
                onOverride(day.iso, Number(draft));
                setDraft(null);
              }}
            >
              <input
                autoFocus
                type="number"
                step="any"
                aria-label="Profit or loss of the day (use a minus sign for a loss)"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className={cn(inputClasses, 'w-36')}
              />
              <Button type="submit" size="sm">
                Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <span className="text-xs text-muted">Use a minus sign for a loss.</span>
            </form>
          )}

          <ul className="mt-2 divide-y divide-line-soft">
            {[...day.rows]
              .sort((a, b) => b.v - a.v)
              .map((r, i) => (
                <li key={`${r.profileId}-${r.symbol}-${i}`} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                  <span className="min-w-0 truncate text-ink">
                    {r.name}
                    {r.q <= 0 && <span className="ml-1.5 text-xs text-muted">sold</span>}
                  </span>
                  <span className={cn('shrink-0 font-numeric font-medium', tone(r.v))}>{show(r.v)}</span>
                </li>
              ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
