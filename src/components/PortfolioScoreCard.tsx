import { useMemo, useState } from 'react';
import { ChevronDown, FileText } from 'lucide-react';
import Modal from './Modal';
import { useDisplayName } from '../hooks/useDisplayName';
import { Card, CardHeader } from './ui';
import InfoTip from './ui/InfoTip';
import { useSectorProfiles } from '../hooks/useSectorProfiles';
import { useSectorTargetsStore } from '../store/sectorTargetsStore';
import { useUiStore } from '../store/uiStore';
import { PRIVACY_DOTS, maskAmount } from '../utils/currency';
import { computePortfolioPnl } from '../utils/investmentPnl';
import { computePortfolioScore, type Band, type Criterion, type Finding } from '../utils/portfolioScore';
import { customSectorDefs, isSectorAsset } from '../utils/sectors';
import type { ValuedAsset } from '../utils/portfolioAnalytics';
import type { SipLiveEntry } from '../store/livePricesStore';

const TONE_TEXT = {
  bad: 'text-red-600 dark:text-red-400',
  warn: 'text-amber-600 dark:text-amber-400',
  ok: 'text-amber-500 dark:text-amber-300',
  good: 'text-emerald-600 dark:text-emerald-400',
  great: 'text-emerald-600 dark:text-emerald-400',
} as const;
const TONE_BAR = { bad: '#dc2626', warn: '#ea580c', ok: '#f59e0b', good: '#65a30d', great: '#16a34a' } as const;
const BAND_LABEL: Record<Band, string> = { less: 'Less', adequate: 'Adequate', more: 'More' };
const FINDING_TEXT = { good: 'text-emerald-600 dark:text-emerald-400', bad: 'text-red-600 dark:text-red-400', neutral: 'text-muted' } as const;
const BANDS: Band[] = ['less', 'adequate', 'more'];

/** Points shown for a check: rounded up to a whole number, like the original score. */
const shownPoints = (c: Criterion) => Math.min(c.max, Math.ceil(c.score - 1e-9));
const ACTION_WORD = { add: 'add', trim: 'trim', review: 'value' } as const;

/**
 * Portfolio score — one 0-100 number for your stocks & ETFs, with the seven
 * checks behind it. Tap a check to see exactly which holdings or sectors moved it.
 */
export default function PortfolioScoreCard({
  items,
  currency,
  livePrices,
  sipValues,
  gold,
}: {
  items: ValuedAsset[];
  currency: string;
  livePrices: Record<string, number>;
  sipValues: Record<string, SipLiveEntry>;
  gold: number | null;
}) {
  const privacyMode = useUiStore((s) => s.privacyMode);
  const targets = useSectorTargetsStore((s) => s.targets);
  const customSectors = useSectorTargetsStore((s) => s.customSectors);
  const customs = useMemo(() => customSectorDefs(customSectors ?? {}), [customSectors]);
  const eligible = useMemo(() => items.filter((i) => isSectorAsset(i.asset)), [items]);
  const { profiles, loading } = useSectorProfiles(useMemo(() => eligible.map((i) => i.asset), [eligible]));
  const [open, setOpen] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const holderName = useDisplayName('there');

  const holdings = useMemo(
    () => computePortfolioPnl(eligible.map((i) => i.asset), currency, livePrices, sipValues, gold).active,
    [eligible, currency, livePrices, sipValues, gold]
  );
  const score = useMemo(
    () => computePortfolioScore({ items: eligible, profiles, targets, customs, holdings }),
    [eligible, profiles, targets, customs, holdings]
  );

  if (!score.hasData) return null;
  const hide = (s: string) => (privacyMode ? PRIVACY_DOTS : s);
  const money = (v: number) => maskAmount(Math.round(v), currency, false, { fractionDigits: 0 });
  const findingText = (f: Finding) =>
    `${f.label} (${f.detail})${f.suffix ?? ''}${f.action ? ` · ${ACTION_WORD[f.action.kind]} ${money(f.action.amount)}${f.action.alone ? ' (this one alone)' : ''}` : ''}`;

  return (
    <Card padding="lg">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            Portfolio score
            <InfoTip>
              A score out of 100 for your stocks and ETFs at current value: single-stock weight (15), basic / major /
              other sectors (10 each), market-cap mix (10), community stocks (15, a stock marked Known is a community
              stock) and stocks far below your cost (30). A check with nothing to measure is left out and the rest are
              scaled to 100.
            </InfoTip>
          </span>
        }
        description="How balanced your stocks and ETFs are. Tap a check for details."
        actions={loading ? <span className="text-xs text-muted">Looking up company sizes…</span> : undefined}
      />

      <div className="flex items-end gap-3 mb-1">
        <span className={`font-numeric text-4xl font-semibold leading-none ${TONE_TEXT[score.rating.tone]}`}>
          {hide(String(score.total))}
        </span>
        <span className="text-sm text-muted mb-0.5">/ 100</span>
        <span className={`ml-auto text-sm font-semibold ${TONE_TEXT[score.rating.tone]}`}>{score.rating.label}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-surface-hover overflow-hidden mb-1" aria-hidden>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${privacyMode ? 0 : score.total}%`, background: TONE_BAR[score.rating.tone] }}
        />
      </div>
      <p className="text-[11px] text-muted mb-3">
        Under 30 very poor · 30–60 poor · 60–80 average · 80–90 good · 90+ excellent
      </p>
      <button
        type="button"
        onClick={() => setReportOpen(true)}
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-ink hover:underline"
      >
        <FileText size={13} /> View full report
      </button>

      <ul className="divide-y divide-line-soft">
        {score.criteria.map((c, i) => {
          const expanded = open === c.key;
          return (
            <li key={c.key}>
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : c.key)}
                aria-expanded={expanded}
                className="w-full text-left py-2.5 flex items-center gap-3 cursor-pointer"
              >
                <span className="text-xs text-muted w-4 shrink-0">{i + 1}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm text-ink font-medium truncate">{c.title}</span>
                  <span className="block text-[11px] text-muted truncate">{c.summary}</span>
                </span>
                <span className="font-numeric text-sm font-semibold text-ink shrink-0">
                  {hide(`${shownPoints(c)}/${c.max}`)}
                </span>
                <ChevronDown size={14} className={`shrink-0 text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} />
              </button>
              {expanded && (
                <div className="pb-3 pl-7 pr-1 space-y-2">
                  {c.findings.length === 0 ? (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400">Nothing to fix here.</p>
                  ) : c.findings.some((f) => f.band) ? (
                    <dl className="space-y-1.5 text-xs">
                      {BANDS.map((band) => {
                        const group = c.findings.filter((f) => f.band === band);
                        return (
                          <div key={band} className="flex gap-3">
                            <dt className="w-[4.5rem] shrink-0 text-muted">{BAND_LABEL[band]}:</dt>
                            <dd className={`min-w-0 ${group.length === 0 ? 'text-muted' : FINDING_TEXT[band === 'adequate' ? 'good' : 'bad']}`}>
                              {group.length === 0 ? (
                                'None'
                              ) : (
                                <ul className="space-y-0.5">
                                  {group.map((f) => (
                                    <li key={f.label}>{hide(findingText(f))}</li>
                                  ))}
                                </ul>
                              )}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  ) : (
                    <p className={`text-xs ${FINDING_TEXT.bad}`}>
                      {c.listPrefix ? `${c.listPrefix}` : ''}
                    </p>
                  )}
                  {c.findings.length > 0 && !c.findings.some((f) => f.band) && (
                    <ul className={`space-y-0.5 text-xs ${FINDING_TEXT.bad}`}>
                      {c.findings.map((f) => (
                        <li key={f.label}>{hide(findingText(f))}</li>
                      ))}
                    </ul>
                  )}
                  <p className="text-[11px] text-muted">{c.how}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Portfolio Score" widthClassName="max-w-2xl">
        <div className="text-[13px] text-ink">
          <p className="font-semibold mb-3">Dear {hide(holderName)},</p>
          <p className="mb-3 leading-relaxed">
            Your overall portfolio strength is <strong>{hide(String(score.total))}/100</strong>{' '}
            <strong className={TONE_TEXT[score.rating.tone]}>{score.rating.label}</strong>, we are sharing some findings
            to increase your portfolio strength and maintain the stability.
          </p>
          <p className="mb-4 font-semibold">
            (&nbsp;
            <span className="text-red-600">Less than 30 Very Poor</span> | <span className="text-orange-600">30-60 Poor</span> |{' '}
            <span className="text-amber-600">60-80 Average</span> | <span className="text-lime-600">80-90 Good</span> |{' '}
            <span className="text-emerald-600">90+ Excellent</span>&nbsp;)
          </p>
          <div className="space-y-4">
            {score.criteria.map((c, i) => (
              <section key={c.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-semibold">
                    {i + 1}. {c.title}
                  </h3>
                  <span className="shrink-0 font-semibold text-blue-600 dark:text-blue-400 text-xs">
                    (Score {hide(`${shownPoints(c)}/${c.max}`)})
                  </span>
                </div>
                <div className="mt-1.5 pl-3 text-[13px]">
                  {c.findings.length === 0 ? (
                    <p className="text-emerald-600 dark:text-emerald-400">Nothing to fix here.</p>
                  ) : c.findings.some((f) => f.band) ? (
                    <dl className="space-y-1">
                      {BANDS.map((band) => {
                        const group = c.findings.filter((f) => f.band === band);
                        return (
                          <div key={band} className="flex gap-3">
                            <dt className="w-24 shrink-0 text-muted">{BAND_LABEL[band]}:</dt>
                            <dd className="min-w-0">
                              {group.length === 0
                                ? 'None'
                                : group.map((f, n) => (
                                    <span key={f.label}>
                                      {n > 0 && ', '}
                                      {f.label} (
                                      <strong className={band === 'adequate' ? 'text-emerald-600' : band === 'less' ? 'text-blue-600' : 'text-red-600'}>
                                        {hide(f.detail)}
                                      </strong>
                                      ){f.suffix ?? ''}
                                    </span>
                                  ))}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  ) : (
                    <p className="leading-relaxed">
                      {c.listPrefix ? `${c.listPrefix} ` : ''}
                      {c.findings.map((f, n) => (
                        <span key={f.label}>
                          {n > 0 && ', '}
                          {f.label} (<strong className="text-red-600">{hide(f.detail)}</strong>)
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>
      </Modal>
    </Card>
  );
}
