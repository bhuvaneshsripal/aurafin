import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Sparkles, AlertTriangle, Lightbulb, RotateCcw } from 'lucide-react';
import Modal from '../Modal';
import CustomSelect from '../CustomSelect';
import InfoTip from '../ui/InfoTip';
import { cn } from '../ui/cn';
import { formatCurrency } from '../../utils/privateFormat';
import { activeSections, buildQuestions, describeAnswers, isAnswered, SECTIONS } from '../../utils/budgetPlanner/questions';
import { buildBaselinePlan, categoryKind, planningIncomeOf, totalsOf, validateAiPlan } from '../../utils/budgetPlanner/engine';
import { failureText, fetchAiPlan, fetchAiQuestions } from '../../utils/budgetPlanner/aiClient';
import type { Answers, AnswerValue, Plan, PlanLine, PlannerContext, Question } from '../../utils/budgetPlanner/types';

type Stage = 'intro' | 'questions' | 'followups' | 'working' | 'review';
export type ApplyMode = 'replace' | 'merge';

interface Props {
  open: boolean;
  onClose: () => void;
  ctx: PlannerContext;
  /** localStorage key for saved answers (per signed-in person). */
  storageKey: string;
  /** True when this month already has amounts entered. */
  hasExisting: boolean;
  onApply: (lines: PlanLine[], mode: ApplyMode, engine: Plan['engine']) => void;
  /** Opens the old history-only quick suggestion panel. */
  onQuickSuggest: () => void;
}

const money = (n: number) => formatCurrency(n);

/** Pre-fill what the app already knows so the person confirms instead of typing. */
function seedAnswers(ctx: PlannerContext): Answers {
  const a: Answers = {};
  if (ctx.avgIncome > 0) a.monthlyIncome = Math.round(ctx.avgIncome / 100) * 100;
  if (ctx.age) a.ageBand = ctx.age < 25 ? 'u25' : ctx.age < 35 ? '25' : ctx.age < 45 ? '35' : ctx.age < 55 ? '45' : '55';
  if (ctx.homeEmi > 0) {
    a.housing = 'own_loan';
    a.homeEmi = Math.round(ctx.homeEmi);
  }
  if (ctx.vehicleEmi > 0) a.vehicleEmi = Math.round(ctx.vehicleEmi);
  if (ctx.otherEmi > 0) a.otherEmi = Math.round(ctx.otherEmi);
  if (ctx.sipTotal > 0) a.currentSip = Math.round(ctx.sipTotal);
  return a;
}

export default function BudgetPlannerModal({ open, onClose, ctx, storageKey, hasExisting, onApply, onQuickSuggest }: Props) {
  const [stage, setStage] = useState<Stage>('intro');
  const [answers, setAnswers] = useState<Answers>({});
  const [sectionIdx, setSectionIdx] = useState(0);
  const [aiQuestions, setAiQuestions] = useState<Question[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [edits, setEdits] = useState<Record<string, { include: boolean; amount: number }>>({});
  const [workingText, setWorkingText] = useState('');
  const [notice, setNotice] = useState('');
  const [mode, setMode] = useState<ApplyMode>('replace');
  const [saved, setSaved] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Load saved answers (or seed from the app's own data) each time the planner opens.
  useEffect(() => {
    if (!open) return;
    let stored: Answers | null = null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      stored = raw ? (JSON.parse(raw) as Answers) : null;
    } catch {
      stored = null;
    }
    const has = !!stored && Object.keys(stored).length > 0;
    setSaved(has);
    setAnswers(has ? (stored as Answers) : seedAnswers(ctx));
    setStage('intro');
    setSectionIdx(0);
    setPlan(null);
    setNotice('');
    setAiQuestions([]);
    setMode(hasExisting ? 'merge' : 'replace');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep answers across sessions.
  useEffect(() => {
    if (!open || stage === 'intro' || Object.keys(answers).length === 0) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(answers));
    } catch {
      /* private mode: the planner still works, answers just are not remembered */
    }
  }, [answers, open, stage, storageKey]);

  const sections = useMemo(() => activeSections(answers), [answers]);
  const safeIdx = Math.min(sectionIdx, Math.max(sections.length - 1, 0));
  const section = sections[safeIdx];
  const sectionQuestions = useMemo(() => (section ? buildQuestions(answers).filter((q) => q.section === section.id) : []), [answers, section]);
  const answeredCount = useMemo(() => buildQuestions(answers).filter((q) => isAnswered(answers[q.id])).length, [answers]);
  const totalQuestions = useMemo(() => buildQuestions(answers).length, [answers]);

  // Every Next / Back (and every stage change) shows the top of the new page. The element that
  // actually scrolls is the modal's content area around bodyRef, so find it and reset that one.
  useEffect(() => {
    let el: HTMLElement | null = bodyRef.current;
    while (el) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight) break;
      el = el.parentElement;
    }
    (el ?? bodyRef.current)?.scrollTo?.({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [stage, safeIdx]);

  const set = (id: string, v: AnswerValue | undefined) =>
    setAnswers((cur) => {
      const next = { ...cur };
      if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete next[id];
      else next[id] = v;
      return next;
    });

  // An amount / count question left empty counts as 0 when the page is left (Next / Build my plan).
  const withZerosForPage = (): Answers => {
    const next: Answers = { ...answers };
    for (const q of sectionQuestions) {
      if ((q.type === 'amount' || q.type === 'number') && !isAnswered(next[q.id])) next[q.id] = 0;
    }
    return next;
  };
  const goNext = () => {
    const filled = withZerosForPage();
    setAnswers(filled);
    if (safeIdx >= sections.length - 1) void finishQuestions(filled);
    else setSectionIdx(safeIdx + 1);
  };

  // ── flow ────────────────────────────────────────────────────────────────
  const finishQuestions = async (ans: Answers = answers) => {
    const planning = planningIncomeOf(ans, ctx).planning;
    if (planning <= 0) {
      setNotice('I need your monthly income first. It is the first question.');
      setSectionIdx(0);
      return;
    }
    setNotice('');
    setStage('working');
    setWorkingText('Thinking about what else I should ask you…');
    const baseline = buildBaselinePlan(ans, ctx);
    const r = await fetchAiQuestions({
      planningIncome: planning,
      answers: describeAnswers(ans),
      history: ctx.history,
      baselineTotals: baseline.totals,
    });
    if (r.ok && r.questions.length > 0) {
      setAiQuestions(r.questions);
      setStage('followups');
    } else {
      await generate([], ans);
    }
  };

  const generate = async (extra: Question[], ans: Answers = answers) => {
    const planning = planningIncomeOf(ans, ctx).planning;
    setStage('working');
    setWorkingText('Building your plan…');
    const baseline = buildBaselinePlan(ans, ctx);
    let final: Plan = baseline;
    let note = '';
    const r = await fetchAiPlan({
      planningIncome: planning,
      statedIncome: planningIncomeOf(ans, ctx).stated,
      answers: describeAnswers(ans, extra),
      history: ctx.history,
      baseline: baseline.lines,
    });
    if (r.ok) {
      const v = validateAiPlan(r.plan, planning);
      if (v) final = v;
      else note = 'The AI’s plan did not add up against your income, so I used the built-in planner. You can try the AI again from here.';
    } else {
      note = failureText(r.reason, 'detail' in r ? r.detail : undefined);
    }
    setNotice(note);
    setPlan(final);
    setEdits(Object.fromEntries(final.lines.map((l) => [l.category, { include: true, amount: l.amount }])));
    setStage('review');
  };

  const regenerate = () => generate(aiQuestions);

  // ── review numbers ──────────────────────────────────────────────────────
  const reviewTotals = useMemo(() => {
    if (!plan) return null;
    return totalsOf(plan.lines.filter((l) => edits[l.category]?.include).map((l) => ({ category: l.category, amount: edits[l.category]?.amount ?? l.amount })));
  }, [plan, edits]);

  const apply = () => {
    if (!plan) return;
    const lines = plan.lines
      .filter((l) => edits[l.category]?.include && (edits[l.category]?.amount ?? 0) > 0)
      .map((l) => ({ ...l, amount: edits[l.category].amount }));
    onApply(lines, mode, plan.engine);
  };

  const resetAnswers = () => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
    setAnswers(seedAnswers(ctx));
    setSaved(false);
    setSectionIdx(0);
    setStage('questions');
  };

  // ── footer ──────────────────────────────────────────────────────────────
  const primary = 'tap-scale inline-flex h-11 items-center justify-center gap-1.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white px-5 rounded-xl text-[15px] font-semibold shadow-sm';
  const ghost = 'tap-scale inline-flex h-11 items-center justify-center gap-1.5 border border-line bg-surface hover:bg-surface-hover text-ink-2 px-4 rounded-xl text-[15px] font-medium';

  let footer: React.ReactNode = null;
  if (stage === 'intro') {
    footer = (
      <div className="flex flex-wrap justify-between gap-2">
        <button className={ghost} onClick={() => { onClose(); onQuickSuggest(); }}>Quick suggest from my history</button>
        <button className={primary} onClick={() => setStage('questions')}>
          <Sparkles size={15} /> {saved ? 'Continue' : 'Start'}
        </button>
      </div>
    );
  } else if (stage === 'questions') {
    footer = (
      <div className="flex items-center justify-between gap-2">
        <button className={ghost} onClick={() => (safeIdx === 0 ? setStage('intro') : setSectionIdx(safeIdx - 1))}>
          <ArrowLeft size={15} /> Back
        </button>
        <button className={primary} onClick={goNext}>
          {safeIdx >= sections.length - 1 ? 'Build my plan' : 'Next'} <ArrowRight size={15} />
        </button>
      </div>
    );
  } else if (stage === 'followups') {
    footer = (
      <div className="flex items-center justify-between gap-2">
        <button className={ghost} onClick={() => setStage('questions')}><ArrowLeft size={15} /> Back</button>
        <button className={primary} onClick={() => void generate(aiQuestions)}>Build my plan <ArrowRight size={15} /></button>
      </div>
    );
  } else if (stage === 'review') {
    footer = (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className={ghost} onClick={() => setStage('questions')}><ArrowLeft size={15} /> Edit answers</button>
        <button className={primary} onClick={apply} disabled={!reviewTotals || reviewTotals.total === 0}>
          <Check size={15} /> Add to this month’s plan
        </button>
      </div>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="AI budget planner" widthClassName="max-w-2xl" fullScreenOnMobile closeOnBackdrop={false} footer={footer}>
      <div ref={bodyRef} className="space-y-4">
        {stage === 'intro' && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="h-10 w-10 shrink-0 rounded-xl bg-brand-600/10 text-brand-700 flex items-center justify-center"><Sparkles size={20} /></span>
              <div>
                <p className="font-semibold text-ink">Let’s build a budget that fits your life</p>
                <p className="text-sm text-muted mt-1">
                  I will ask about {SECTIONS.length} areas of your money: income, home, food, family, loans, goals and more. Questions adapt to your answers, so you only see what applies. Skip anything you are unsure about and I will estimate it.
                </p>
              </div>
            </div>
            <ul className="text-sm text-ink-2 space-y-1.5 rounded-xl border border-line bg-surface-hover/40 p-3">
              <li>• Pre-filled from your income, loans and SIPs where I can</li>
              <li>• The AI asks follow-up questions about gaps in your answers</li>
              <li>• You review and edit every number before anything is added</li>
              <li>• Your answers stay on this device so you can refine later</li>
            </ul>
            {saved && <p className="text-sm text-muted">You have answers saved from last time. <button onClick={resetAnswers} className="underline underline-offset-2 hover:text-ink">Start over</button></p>}
          </div>
        )}

        {stage === 'questions' && section && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted mb-2">
                <span>Step {safeIdx + 1} of {sections.length} · {section.title}</span>
                <span>{answeredCount} of {totalQuestions} answered</span>
              </div>
              <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
                <div className="h-full rounded-full bg-brand-600 transition-all duration-300" style={{ width: `${((safeIdx + 1) / sections.length) * 100}%` }} />
              </div>
            </div>
            <p className="text-[15px] leading-snug text-ink-2">{section.blurb}</p>
            {notice && <p className="text-sm text-negative flex items-center gap-1.5"><AlertTriangle size={14} /> {notice}</p>}
            <div className="space-y-3">
              {sectionQuestions.map((q) => (
                <Field key={q.id} q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} period={typeof answers[`${q.id}~per`] === 'string' ? (answers[`${q.id}~per`] as string) : undefined} onPeriod={(p) => set(`${q.id}~per`, p)} hist={q.hist ? ctx.history[q.hist] : undefined} />
              ))}
            </div>
          </>
        )}

        {stage === 'followups' && (
          <>
            <div className="flex items-start gap-2">
              <Sparkles size={16} className="mt-0.5 text-brand-700 shrink-0" />
              <p className="text-sm text-muted">I looked at your answers and have a few more questions that would make the plan more accurate. All optional.</p>
            </div>
            <div className="space-y-3">
              {aiQuestions.map((q) => (
                <Field key={q.id} q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} onPeriod={() => {}} />
              ))}
            </div>
          </>
        )}

        {stage === 'working' && (
          <div className="py-14 flex flex-col items-center gap-3 text-center">
            <Loader2 size={28} className="animate-spin text-brand-700" />
            <p className="text-sm text-ink-2">{workingText}</p>
            <p className="text-xs text-muted">This can take up to half a minute.</p>
          </div>
        )}

        {stage === 'review' && plan && reviewTotals && (
          <Review plan={plan} edits={edits} setEdits={setEdits} totals={reviewTotals} notice={notice} mode={mode} setMode={setMode} hasExisting={hasExisting} onRegenerate={() => void regenerate()} />
        )}
      </div>
    </Modal>
  );
}

// ───────────────────────────────────────────────────────────────── fields ──

// How long an amount covers. The answer itself is always kept in the question's own unit (per month,
// or per year for yearly questions), so the planner maths never has to know which one was picked here.
const PERIODS = [
  { value: 'week', label: 'per week' },
  { value: 'month', label: 'per month' },
  { value: 'quarter', label: 'per quarter' },
  { value: 'year', label: 'per year' },
];
const periodFactor = (base: 'month' | 'year', period: string) =>
  (base === 'month' ? { week: 52 / 12, month: 1, quarter: 1 / 3, year: 1 / 12 } : { week: 52, month: 12, quarter: 4, year: 1 })[
    period as 'week' | 'month' | 'quarter' | 'year'
  ] ?? 1;

function Field({ q, value, onChange, period, onPeriod, hist }: { q: Question; value: AnswerValue | undefined; onChange: (v: AnswerValue | undefined) => void; period?: string; onPeriod: (p: string) => void; hist?: number }) {
  const base: 'month' | 'year' | null = q.type === 'amount' ? (q.suffix === 'per month' ? 'month' : q.suffix === 'per year' ? 'year' : null) : null;
  const per = period ?? base ?? 'month';
  const factor = base ? periodFactor(base, per) : 1;
  // What the person typed (the stored amount shown in the chosen period).
  const shown = typeof value === 'number' ? Number((value / factor).toFixed(2)) : '';
  const changePeriod = (next: string) => {
    // Keep the number on screen and change what it covers (500 per month -> 500 per year).
    if (base && typeof value === 'number') onChange(Number((shown as number) * periodFactor(base, next)));
    onPeriod(next);
  };
  const chip = (on: boolean) =>
    cn(
      'tap-scale min-h-10 px-4 py-2 rounded-xl border text-[14px] leading-tight transition-colors',
      on
        ? 'border-brand-600 bg-brand-600 text-white font-semibold shadow-sm'
        : 'border-line bg-surface text-ink-2 hover:bg-surface-hover'
    );
  const input =
    'h-11 border border-line bg-surface text-ink rounded-xl px-3 text-[16px] font-numeric focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-500/30';

  return (
    <div className="rounded-2xl border border-line-soft bg-surface p-4 shadow-sm">
      <p className="text-[15px] font-semibold leading-snug text-ink">
        {q.ai && <Sparkles size={13} className="inline mr-1 -mt-0.5 text-brand-700" />}
        {q.text}
        {/* The extra explanation lives behind a small "i" instead of a line under the question. */}
        {q.help && <InfoTip className="ml-1 inline-flex align-middle">{q.help}</InfoTip>}
      </p>
      <div className="mt-3">
        {q.type === 'amount' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-44">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-muted">₹</span>
              <input
                type="number"
                min={0}
                inputMode="decimal"
                value={shown}
                onChange={(e) => onChange(e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) * factor)}
                placeholder="0"
                aria-label={q.text}
                className={cn(input, 'w-full pl-7 text-right')}
              />
            </div>
            {base ? (
              <CustomSelect
                value={per}
                options={PERIODS}
                onChange={changePeriod}
                align="left"
                menuWidth={150}
                className="h-9 rounded-full border border-line bg-surface px-3 text-[13px] text-ink-2"
              />
            ) : (
              q.suffix && <span className="text-[13px] text-muted">{q.suffix}</span>
            )}
            {hist !== undefined && hist > 0 && value === undefined && per === base && (
              <button onClick={() => onChange(Math.round(hist / 100) * 100)} className="tap-scale text-[13px] font-medium text-brand-700 dark:text-brand-300 border border-line rounded-full px-3 py-1.5 hover:bg-surface-hover">
                Use {money(Math.round(hist / 100) * 100)} (your 3-month average)
              </button>
            )}
            {value !== undefined && <button onClick={() => onChange(undefined)} className="tap-scale text-[13px] text-muted hover:text-ink flex items-center gap-1 px-2 py-1.5"><RotateCcw size={12} /> Not sure</button>}
          </div>
        )}
        {q.type === 'number' && (
          <div className="flex items-center gap-2">
            <button type="button" className={cn(chip(false), 'w-11 px-0 text-lg')} onClick={() => onChange(Math.max(0, (typeof value === 'number' ? value : 0) - 1))} aria-label="Less">−</button>
            <input type="number" min={0} value={typeof value === 'number' ? value : ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)))} placeholder="0" aria-label={q.text} className={cn(input, 'w-20 text-center')} />
            <button type="button" className={cn(chip(false), 'w-11 px-0 text-lg')} onClick={() => onChange((typeof value === 'number' ? value : 0) + 1)} aria-label="More">+</button>
          </div>
        )}
        {q.type === 'single' && (
          <div className="flex flex-wrap gap-2">
            {q.options?.map((o) => (
              <button key={o.value} type="button" title={o.hint} onClick={() => onChange(value === o.value ? undefined : o.value)} className={chip(value === o.value)}>
                {o.label}
              </button>
            ))}
          </div>
        )}
        {q.type === 'multi' && (
          <div className="flex flex-wrap gap-2">
            {q.options?.map((o) => {
              const cur = Array.isArray(value) ? value : [];
              const on = cur.includes(o.value);
              return (
                <button key={o.value} type="button" onClick={() => onChange(on ? cur.filter((x) => x !== o.value) : [...cur, o.value])} className={chip(on)}>
                  {o.label}
                </button>
              );
            })}
          </div>
        )}
        {q.type === 'yesno' && (
          <div className="flex gap-2">
            <button type="button" onClick={() => onChange(value === true ? undefined : true)} className={cn(chip(value === true), 'min-w-20')}>Yes</button>
            <button type="button" onClick={() => onChange(value === false ? undefined : false)} className={cn(chip(value === false), 'min-w-20')}>No</button>
          </div>
        )}
        {q.type === 'text' && (
          <textarea value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value.slice(0, 400))} rows={3} className={cn(input, 'h-auto w-full py-2.5 text-[15px] font-sans')} aria-label={q.text} />
        )}
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────── review ──

function Review({
  plan, edits, setEdits, totals, notice, mode, setMode, hasExisting, onRegenerate,
}: {
  plan: Plan;
  edits: Record<string, { include: boolean; amount: number }>;
  setEdits: React.Dispatch<React.SetStateAction<Record<string, { include: boolean; amount: number }>>>;
  totals: { needs: number; wants: number; savings: number; total: number };
  notice: string;
  mode: ApplyMode;
  setMode: (m: ApplyMode) => void;
  hasExisting: boolean;
  onRegenerate: () => void;
}) {
  const inc = plan.planningIncome;
  const over = totals.total - inc;
  const pct = (v: number) => (inc > 0 ? Math.round((v / inc) * 100) : 0);
  const SRC: Record<PlanLine['source'], string> = { you: 'From you', history: 'Your history', estimate: 'Estimate', ai: 'AI' };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="rounded-lg border border-line bg-surface-hover/50 px-3 py-2 text-sm text-ink-2 flex items-start gap-2">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
          <span className="flex-1">{notice}</span>
          <button onClick={onRegenerate} className="underline underline-offset-2 font-medium shrink-0">Try again</button>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2">
          <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full', plan.engine === 'ai' ? 'bg-brand-600/10 text-brand-700 dark:text-brand-300' : 'bg-surface-hover text-muted')}>
            {plan.engine === 'ai' ? 'Planned by AI' : 'Built-in planner'}
          </span>
        </div>
        <p className="mt-1.5 text-ink font-semibold">{plan.headline ?? `A plan for ${money(inc)} a month`}</p>
      </div>

      <div className="rounded-xl border border-line p-3 space-y-2.5">
        <div className="flex justify-between text-sm">
          <span className="text-muted">Planned</span>
          <span className="font-semibold text-ink">{money(totals.total)} <span className="font-normal text-muted">of {money(inc)}</span></span>
        </div>
        <div className="flex h-2.5 rounded-full overflow-hidden bg-surface-hover">
          <div className="bg-sky-500" style={{ width: `${Math.min(pct(totals.needs), 100)}%` }} />
          <div className="bg-amber-400" style={{ width: `${Math.min(pct(totals.wants), 100)}%` }} />
          <div className="bg-emerald-500" style={{ width: `${Math.min(pct(totals.savings), 100)}%` }} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span><i className="inline-block h-2 w-2 rounded-full bg-sky-500 mr-1" />Needs {pct(totals.needs)}%</span>
          <span><i className="inline-block h-2 w-2 rounded-full bg-amber-400 mr-1" />Wants {pct(totals.wants)}%</span>
          <span><i className="inline-block h-2 w-2 rounded-full bg-emerald-500 mr-1" />Savings {pct(totals.savings)}%</span>
        </div>
        {over > 0 ? (
          <p className="text-xs text-negative">This is {money(over)} over your income. Lower a line or untick it.</p>
        ) : (
          <p className="text-xs text-muted">{money(-over)} of income left unplanned.</p>
        )}
      </div>

      <ul className="divide-y divide-line-soft rounded-xl border border-line">
        {plan.lines.map((l) => {
          const e = edits[l.category] ?? { include: true, amount: l.amount };
          const kind = categoryKind(l.category);
          return (
            <li key={l.category} className={cn('px-3 py-2.5', !e.include && 'opacity-50')}>
              <div className="flex items-center gap-2.5">
                <input type="checkbox" checked={e.include} aria-label={`Include ${l.category}`} onChange={(ev) => setEdits((cur) => ({ ...cur, [l.category]: { ...e, include: ev.target.checked } }))} />
                <span className={cn('h-2 w-2 rounded-full shrink-0', kind === 'need' ? 'bg-sky-500' : kind === 'want' ? 'bg-amber-400' : 'bg-emerald-500')} />
                <span className="flex-1 text-sm font-medium text-ink-2 truncate">{l.category}</span>
                <span className="hidden sm:inline text-[10.5px] text-muted border border-line rounded-full px-1.5 py-0.5">{SRC[l.source]}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-sm text-muted">₹</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="decimal"
                    value={e.amount || ''}
                    disabled={!e.include}
                    aria-label={`${l.category} amount`}
                    onChange={(ev) => setEdits((cur) => ({ ...cur, [l.category]: { ...e, amount: Math.max(0, Number(ev.target.value) || 0) } }))}
                    className="w-24 text-right border border-line bg-surface text-ink rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
              {l.note && <p className="mt-1 ml-[1.9rem] text-xs text-muted">{l.note}</p>}
            </li>
          );
        })}
      </ul>

      {plan.warnings.length > 0 && (
        <div className="space-y-1.5">
          {plan.warnings.map((w) => (
            <p key={w} className="text-sm text-negative flex items-start gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> {w}</p>
          ))}
        </div>
      )}
      {plan.tips.length > 0 && (
        <div className="rounded-xl border border-line bg-surface-hover/40 p-3 space-y-1.5">
          {plan.tips.map((t) => (
            <p key={t} className="text-sm text-ink-2 flex items-start gap-2"><Lightbulb size={14} className="mt-0.5 shrink-0 text-amber-500" /> {t}</p>
          ))}
        </div>
      )}

      {hasExisting && (
        <div className="flex flex-wrap gap-2 text-sm">
          <button onClick={() => setMode('merge')} className={cn('px-3 py-1.5 rounded-full border', mode === 'merge' ? 'border-brand-600 bg-brand-600/10 text-brand-700 dark:text-brand-300 font-medium' : 'border-line text-ink-2')}>Keep my amounts, add the rest</button>
          <button onClick={() => setMode('replace')} className={cn('px-3 py-1.5 rounded-full border', mode === 'replace' ? 'border-brand-600 bg-brand-600/10 text-brand-700 dark:text-brand-300 font-medium' : 'border-line text-ink-2')}>Replace my plan</button>
        </div>
      )}
      <p className="text-xs text-muted">Nothing is saved until you press Save on the budget page. You can undo after adding.</p>
    </div>
  );
}
