import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, FileUp, Plus, Receipt, Target, Wallet } from 'lucide-react';
import { VIEW_ONLY } from '../../utils/viewOnly';

/**
 * Overview for a brand-new account: a welcome banner, three first steps, then whatever is already
 * useful with no holdings (passed in as children: gold price, news, ...).
 */
export default function WelcomeOverview({
  hasCashflow,
  hasGoals,
  children,
}: {
  hasCashflow: boolean;
  hasGoals: boolean;
  children?: ReactNode;
}) {
  const steps = [
    {
      to: '/wealth?add=1&entry=asset&step=category',
      title: 'Add an asset',
      text: 'Stocks, funds, gold, cash and more.',
      icon: <Wallet size={20} />,
      tint: 'bg-primary-soft text-primary-ink',
      done: false,
    },
    {
      to: '/transactions',
      title: 'Log income or expense',
      text: 'See what comes in and what goes out.',
      icon: <Receipt size={20} />,
      tint: 'bg-warning-soft text-warning',
      done: hasCashflow,
    },
    {
      to: '/essentials?tab=goals',
      title: 'Set a goal',
      text: 'Pick a target and follow your progress.',
      icon: <Target size={20} />,
      tint: 'bg-negative-soft text-negative',
      done: hasGoals,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="flex flex-col gap-5">
      <section className="ov-rise relative overflow-hidden rounded-[20px] border border-line bg-surface p-6 sm:p-8">
        <div className="relative grid items-center gap-7 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="text-[13px] font-medium text-muted">Welcome to Aurafin</p>
            <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[32px]">
              {VIEW_ONLY ? 'Nothing has been added yet' : 'See all your money in one place'}
            </h2>
            <p className="mt-2 max-w-md text-sm text-muted">
              {VIEW_ONLY
                ? 'Holdings will appear here once the owner adds them.'
                : 'Add your first asset and your net worth, charts and allocation appear here.'}
            </p>
            {!VIEW_ONLY && (
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/wealth?add=1&entry=asset&step=category"
                  className="tap-scale inline-flex items-center gap-2 rounded-full bg-brand-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
                >
                  <Plus size={17} /> Add your first asset
                </Link>
                <Link
                  to="/import"
                  className="tap-scale inline-flex items-center gap-2 rounded-full border border-line px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-hover"
                >
                  <FileUp size={16} /> Import a file
                </Link>
              </div>
            )}
          </div>
          <SamplePreview />
        </div>
      </section>

      {!VIEW_ONLY && (
        <section aria-labelledby="ov-start">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="ov-start" className="text-base font-semibold tracking-tight text-ink">
              Get started
            </h2>
            <span className="text-[13px] text-muted">
              {doneCount} of {steps.length} done
            </span>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="ov-rise" style={{ animationDelay: `${(i + 1) * 80}ms` }}>
                <Link
                  to={s.to}
                  className="group flex h-full items-center gap-4 rounded-[20px] bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border dark:border-white/10 sm:flex-col sm:items-start sm:p-5"
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${s.tint}`}>
                    {s.done ? <Check size={20} aria-label="Done" /> : s.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{s.title}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">{s.text}</span>
                  </span>
                  <ArrowRight size={16} aria-hidden className="shrink-0 text-faint transition-transform group-hover:translate-x-1" />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {children}
    </div>
  );
}

/** Decoration only: an unlabelled curve and bars, marked "Example" so it can't pass for real figures. */
function SamplePreview() {
  return (
    <div aria-hidden className="hidden rounded-[20px] border sm:block border-line p-5">
      <div className="flex items-center justify-between text-[12px] text-muted">
        <span>Net worth over time</span>
        <span className="rounded-full bg-surface-hover px-2.5 py-0.5 font-medium">Example</span>
      </div>
      <svg viewBox="0 0 300 100" className="mt-3 h-24 w-full text-brand-600" preserveAspectRatio="none">
        <path d="M0 88 C35 84 55 62 90 66 S140 58 170 42 S225 40 250 24 S285 14 300 8 V100 H0Z" fill="currentColor" opacity="0.08" />
        <path
          className="ov-draw"
         
          d="M0 88 C35 84 55 62 90 66 S140 58 170 42 S225 40 250 24 S285 14 300 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mt-4 flex h-2 overflow-hidden rounded-full">
        <span className="w-[45%] bg-brand-600" />
        <span className="w-[30%] bg-gold-300" />
        <span className="w-[25%] bg-brand-200" />
      </div>
      <div className="mt-2.5 flex gap-4 text-[12px] text-muted">
        {[
          ['bg-brand-600', 'Equity'],
          ['bg-gold-300', 'Gold'],
          ['bg-brand-200', 'Cash'],
        ].map(([c, l]) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${c}`} /> {l}
          </span>
        ))}
      </div>
    </div>
  );
}
