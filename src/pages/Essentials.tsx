import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Pencil, Check, Target, CalendarClock, PartyPopper, ChevronRight, ChevronDown, Shield, PiggyBank, Landmark, Pill, Sparkles } from 'lucide-react';
import { useGoalsStore } from '../store/goalsStore';
import { useAssetsStore } from '../store/assetsStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { useFinancialProfileStore } from '../store/financialProfileStore';
import { useAuthStore } from '../store/authStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useSyncStatusStore } from '../store/syncStatusStore';
import { upsertDoc, removeDoc } from '../hooks/useFirestoreSync';
import { resolveAssetValues } from '../utils/assetValues';
import { isFullySold } from '../utils/investmentPnl';
import DateInput from '../components/ui/DateInput';
import {
  computeLiquidAssets,
  emergencyFundStatus,
  savingsRateStatus,
  debtRatioStatus,
  coverStatus,
  yearsToFI,
  idealTermCover,
  overallHealthScore,
  scoreLabel,
  RISK_STYLES,
  type RiskLevel,
} from '../utils/financialHealth';
import Modal from '../components/Modal';
import Amount from '../components/Amount';
import LoadingDots from '../components/LoadingDots';
import type { Goal } from '../types';
import { formatCurrency, hideNumber } from '../utils/privateFormat';
import CurrencySelect from '../components/CurrencySelect';
import { useUrlTab } from '../hooks/useUrlTab';
import { useSwipeTabs } from '../hooks/useSwipeTabs';
import { inputClasses, RequiredMark } from '../components/ui';
import { PageHeader, Tabs, ProgressRing, EmptyState, Button, Card } from '../components/ui';
import { toast } from '../store/toastStore';
import { confirmAction } from '../store/confirmStore';

type Tab = 'health' | 'goals';

/** Score colour: red below 4, amber below 7, green from 7 up. */
function scoreTone(score: number) {
  if (score < 4) return { text: 'text-negative', bar: 'bg-negative' };
  if (score < 7) return { text: 'text-warning', bar: 'bg-warning' };
  return { text: 'text-positive', bar: 'bg-positive' };
}

export default function Essentials() {
  const [tab, setTab] = useUrlTab<Tab>(['health', 'goals'], 'health');
  const { slideCls } = useSwipeTabs<Tab>(['health', 'goals'], tab, setTab);

  return (
    <div className="space-y-5">
      <PageHeader title="Essentials" />

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { key: 'health', label: 'Financial health' },
          { key: 'goals', label: 'Goals' },
        ]}
      />

      <div key={tab} className={slideCls}>
        {tab === 'health' ? <HealthCheck /> : <GoalsTab />}
      </div>
    </div>
  );
}

function HealthCheck() {
  const user = useAuthStore((s) => s.user);
  const profile = useFinancialProfileStore((s) => s.profile);
  const allAssetsHC = useAssetsStore((s) => s.assets);
  // Current holdings only: fully sold assets are history, not part of today's net worth.
  const assets = useMemo(() => allAssetsHC.filter((a) => !isFullySold(a)), [allAssetsHC]);
  const liabilities = useLiabilitiesStore((s) => s.liabilities);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const assetsServerConfirmed = useSyncStatusStore((s) => s.assetsServerConfirmed);
  const liabilitiesServerConfirmed = useSyncStatusStore((s) => s.liabilitiesServerConfirmed);
  // Same "already known, or server-confirmed empty" reasoning as
  // Dashboard.tsx. Matters more here than a plain ₹0 flash would elsewhere:
  // computing the health score/status badges (Emergency Fund, Debt Ratio,
  // etc.) off a temporarily-empty assets/liabilities list can flash a
  // scarier-than-real "Critical" status for a moment on a slow connection.
  const wealthDataKnown =
    assetsServerConfirmed && liabilitiesServerConfirmed;

  const [age, setAge] = useState('');
  const [income, setIncome] = useState('');
  const [expense, setExpense] = useState('');
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const autoCollapsedRef = useRef(false);

  // Load the saved profile into the form once it arrives.
  useEffect(() => {
    if (!profile) return;
    setAge(profile.age?.toString() ?? '');
    setIncome(profile.monthlyIncome?.toString() ?? '');
    setExpense(profile.monthlyExpense?.toString() ?? '');
  }, [profile]);

  const monthlySavings = Math.max(0, (Number(income) || 0) - (Number(expense) || 0));

  const saveField = async (patch: Partial<{ age: number; monthlyIncome: number; monthlyExpense: number; termCover: number; healthCover: number; dependents: number }>) => {
    if (!user) return;
    await upsertDoc(user, 'financialProfile', { id: 'profile', ...(profile ?? {}), ...patch });
  };

  const handleSaveSnapshot = () => {
    saveField({
      age: Number(age) || undefined,
      monthlyIncome: Number(income) || undefined,
      monthlyExpense: Number(expense) || undefined,
    });
  };

  const hasProfile = !!profile?.monthlyIncome;

  useEffect(() => {
    if (hasProfile && !autoCollapsedRef.current) {
      setSnapshotOpen(false);
      autoCollapsedRef.current = true;
    } else if (!hasProfile) {
      setSnapshotOpen(true);
    }
  }, [hasProfile]);

  // --- Derived figures for the dashboard ---
  const totalAssets = assets.reduce((s, a) => s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value, 0);
  const totalLiabilities = liabilities.reduce((s, l) => s + l.outstanding, 0);
  const netWorth = totalAssets - totalLiabilities;
  const liquidAssets = computeLiquidAssets(assets, livePrices, sipValues);

  const monthlyExpense = profile?.monthlyExpense ?? 0;
  const monthlyIncome = profile?.monthlyIncome ?? 0;
  const annualExpense = monthlyExpense * 12;

  const runwayMonths = monthlyExpense > 0 ? liquidAssets / monthlyExpense : 0;
  const efStatus = emergencyFundStatus(runwayMonths);

  const savingsRate = monthlyIncome > 0 ? Math.max(0, (monthlyIncome - monthlyExpense) / monthlyIncome) : 0;
  const srStatus = savingsRateStatus(savingsRate);
  const fiYears = yearsToFI(savingsRate);

  const idealTerm = idealTermCover(annualExpense, netWorth);
  const termCover = profile?.termCover ?? 0;
  const termStatus = coverStatus(termCover, idealTerm);

  const healthCover = profile?.healthCover ?? 0;
  const idealHealthMin = 500000;
  const healthStatus = coverStatus(healthCover, idealHealthMin);

  const debtRatio = totalAssets > 0 ? totalLiabilities / totalAssets : 0;
  const drStatus = debtRatioStatus(debtRatio);

  const scoreFor = (status: RiskLevel) => (status === 'perfect' ? 10 : status === 'good' ? 6 : 2.5);
  const overall = hasProfile
    ? overallHealthScore([scoreFor(efStatus), scoreFor(srStatus), scoreFor(termStatus), scoreFor(healthStatus), scoreFor(drStatus)])
    : 0;

  return (
    <div className="space-y-4">
      {!hasProfile && (
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-ink" aria-hidden>
            <Sparkles size={15} strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Add your income and expenses to get a savings-rate score</p>
            <p className="text-[13px] text-muted mt-0.5">Stays on your device until you save. Nothing is calculated on a server.</p>
          </div>
        </div>
      )}

      <div className="bg-surface rounded-2xl border border-line p-6 space-y-4">
        <button
          onClick={() => setSnapshotOpen((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <h2 className="text-lg font-semibold text-ink">Your Financial Snapshot</h2>
            {!snapshotOpen && hasProfile && (
              <p className="text-sm text-muted mt-0.5">
                Age {age || '—'} · Income <Amount value={monthlyIncome} /> · Expenses <Amount value={monthlyExpense} />
              </p>
            )}
          </div>
          <ChevronDown
            size={20}
            className={`text-slate-600 shrink-0 transition-transform duration-200 ${snapshotOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {snapshotOpen && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Age">
                <input type="number" value={age} onChange={(e) => setAge(e.target.value)} className={inputClass} placeholder="e.g. 28" />
              </Field>
              <Field label="Monthly Income">
                <input type="number" value={income} onChange={(e) => setIncome(e.target.value)} className={inputClass} placeholder="0" />
              </Field>
              <Field label="Monthly Expenses">
                <input type="number" value={expense} onChange={(e) => setExpense(e.target.value)} className={inputClass} placeholder="0" />
              </Field>
              <Field label="Monthly Savings">
                <input
                  value={formatCurrency(monthlySavings)}
                  readOnly
                  className={`${inputClass} bg-slate-50 dark:bg-slate-800 text-muted cursor-not-allowed`}
                />
              </Field>
            </div>
            <button
              onClick={handleSaveSnapshot}
              className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors bg-brand-600 hover:bg-brand-700 text-white"
            >
              Save
            </button>
          </>
        )}
      </div>

      {hasProfile && (
        !wealthDataKnown ? (
          <div className="bg-surface rounded-2xl border border-line p-6 flex items-center justify-center h-32">
            <LoadingDots />
          </div>
        ) : (
        <div className="space-y-4">
          <div className="bg-surface rounded-2xl border border-line p-6">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div className="flex items-baseline gap-2">
                <span className={`text-4xl font-numeric ${scoreTone(overall).text}`}>{overall}</span>
                <span className="text-slate-600 text-lg">/10</span>
                <span className="text-xs font-medium text-slate-600 ml-2">
                  Overall Health Score
                </span>
              </div>
              <span className={`text-sm font-semibold ${scoreTone(overall).text}`}>
                {scoreLabel(overall)}
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${scoreTone(overall).bar}`}
                style={{ width: `${overall * 10}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Emergency Fund */}
            <HealthCard title="Emergency Fund" status={efStatus} icon={Shield} iconTone="emergency">
              <StatRow label="LIQUID ASSETS" value={<Amount value={liquidAssets} />} />
              <p className="text-xs text-muted -mt-2">Cash &amp; Savings · FD &amp; RD · Liquid / Debt Funds</p>
              <StatRow label="RUNWAY" value={<><span className="font-numeric">{hideNumber(runwayMonths.toFixed(runwayMonths < 10 ? 1 : 0))}</span> months</>} />
              <ScaleBar value={runwayMonths} max={12} marks={['0', '3m', '6m', '12m+']} />
              <p className="text-sm text-muted">Build at least 3 months of expenses in liquid savings</p>
            </HealthCard>

            {/* Savings Rate */}
            <HealthCard title="Savings Rate" subtitle="intended · from financial profile" status={srStatus} icon={PiggyBank} iconTone="savings">
              <div>
                <span className="text-3xl font-numeric text-brand-600 dark:text-brand-300">{hideNumber(`${Math.round(savingsRate * 100)}%`)}</span>
                <span className="text-muted text-sm ml-1.5">of income saved</span>
              </div>
              <p className="text-xs text-muted">Based on your Financial Profile · actual savings may differ</p>
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <p className="text-xs font-medium text-slate-600">Income</p>
                  <p className="font-semibold text-ink">
                    <Amount value={monthlyIncome} />
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-600">Expense</p>
                  <p className="font-semibold text-ink">
                    <Amount value={monthlyExpense} />
                  </p>
                </div>
              </div>
              <ScaleBar value={savingsRate * 100} max={100} marks={['0%', '20%', '50%', '80%+']} />
              <div className="bg-slate-50 dark:bg-slate-800 rounded-lg px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs font-medium text-muted">
                  Time to Financial Independence
                </span>
                <span className="font-semibold text-ink whitespace-nowrap">
                  {fiYears > 0 ? <>around <span className="font-numeric">{fiYears}</span> yrs</> : 'Already there!'}
                </span>
              </div>
              <FiTimelineReference />
              <p className="text-sm text-muted">
                {savingsRate >= 0.5
                  ? "Outstanding! You're on a fast track to financial freedom"
                  : savingsRate >= 0.2
                    ? "Solid pace — keep pushing your savings rate higher"
                    : 'Aiming for 20%+ savings is a solid target'}
              </p>
            </HealthCard>

            {/* Term Insurance */}
            <HealthCard title="Term Insurance" status={termStatus} icon={Landmark} iconTone="term">
              <CoverInput label="YOUR COVER" value={termCover} onSave={(v) => saveField({ termCover: v })} />
              <StatRow label="IDEAL COVER" value={<Amount value={idealTerm} />} />
              <ScaleBar value={termCover} max={Math.max(idealTerm, 1)} marks={[]} />
              <p className="text-xs text-muted">
                Formula: 25 × Annual Expense − Net Worth = {formatCurrency(idealTerm)}
              </p>
              <p className="text-sm text-muted">
                {termStatus === 'perfect'
                  ? 'Your term cover looks adequate'
                  : 'Your term cover is significantly below the recommended amount'}
              </p>
            </HealthCard>

            {/* Health Insurance */}
            <HealthCard title="Health Insurance" status={healthStatus} icon={Pill} iconTone="health">
              <DependentsRow value={profile?.dependents ?? 0} onSave={(v) => saveField({ dependents: v })} />
              <CoverInput label="YOUR COVER" value={healthCover} onSave={(v) => saveField({ healthCover: v })} />
              <StatRow label="RECOMMENDED" value="Min ₹5L · Good ₹10L" />
              <ScaleBar value={healthCover} max={1000000} marks={[]} />
              <p className="text-sm text-muted">Minimum ₹5L private health cover is recommended</p>
            </HealthCard>

            {/* Debt Ratio */}
            <HealthCard title="Debt Ratio" status={drStatus} className="sm:col-span-2 lg:col-span-3">
              <div>
                <span className="text-3xl font-numeric text-ink">{hideNumber(`${Math.round(debtRatio * 100)}%`)}</span>
                <span className="text-muted text-sm ml-1.5">of assets are debt-funded</span>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <p className="text-xs font-medium text-slate-600">Total Assets</p>
                  <p className="font-semibold text-ink">
                    <Amount value={totalAssets} />
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-600">Total Liabilities</p>
                  <p className="font-semibold text-ink">
                    <Amount value={totalLiabilities} />
                  </p>
                </div>
              </div>
              <ScaleBar value={debtRatio * 100} max={100} marks={['0%', '10%', '30%', '50%+']} />
              <div className="bg-brand-50 dark:bg-brand-900/20 rounded-lg px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs font-medium text-brand-700 dark:text-brand-300">Net Worth</span>
                <span className="font-semibold text-brand-700 dark:text-brand-300">
                  <Amount value={netWorth} />
                </span>
              </div>
            </HealthCard>
          </div>
        </div>
        )
      )}
    </div>
  );
}

function FiTimelineReference() {
  const [open, setOpen] = useState(false);
  const rows: [string, string][] = [
    ['20%', '37 yrs'],
    ['40%', '22 yrs'],
    ['60%', '12.5 yrs'],
    ['75%', '7 yrs'],
    ['90%', '2.5 yrs'],
  ];
  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-xs font-medium text-brand-700 dark:text-brand-300"
      >
        <ChevronRight size={14} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        View FI timeline reference
      </button>
      {open && (
        <div className="grid grid-cols-5 gap-2 mt-2 text-center">
          {rows.map(([rate, years]) => (
            <div key={rate} className="bg-slate-50 dark:bg-slate-800 rounded-lg py-1.5">
              <p className="text-xs font-semibold text-ink-2">{rate}</p>
              <p className="text-[11px] text-slate-600">{years}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const PILL_STYLES: Record<RiskLevel, string> = {
  risky: 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400',
  good: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
  perfect: 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300',
};

const ICON_STYLES: Record<string, string> = {
  emergency: 'bg-blue-50 text-blue-500 dark:bg-blue-950/40 dark:text-blue-400',
  savings: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
  term: 'bg-indigo-50 text-indigo-500 dark:bg-indigo-950/40 dark:text-indigo-400',
  health: 'bg-red-50 text-red-500 dark:bg-red-950/40 dark:text-red-400',
  debt: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};

function HealthCard({
  title,
  subtitle,
  status,
  className = '',
  children,
  icon: Icon,
  iconTone = 'debt',
}: {
  title: string;
  subtitle?: string;
  status: RiskLevel;
  className?: string;
  children: React.ReactNode;
  icon?: typeof Shield;
  iconTone?: keyof typeof ICON_STYLES;
}) {
  const style = RISK_STYLES[status];
  return (
    <div className={`bg-surface rounded-2xl border border-line p-5 space-y-3 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {Icon && (
            <span className={`h-9 w-9 shrink-0 rounded-lg flex items-center justify-center ${ICON_STYLES[iconTone]}`}>
              <Icon size={18} />
            </span>
          )}
          <div>
            <h3 className="font-semibold text-ink">{title}</h3>
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>
        </div>
        <span className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap px-2.5 py-1 rounded-full ${PILL_STYLES[status]}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
          {style.label}
        </span>
      </div>
      {children}
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </div>
  );
}

function ScaleBar({ value, max, marks }: { value: number; max: number; marks: string[] }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div>
      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <div className="h-full bg-brand-500 rounded-full" style={{ width: `${pct}%` }} />
      </div>
      {marks.length > 0 && (
        <div className="flex justify-between text-[11px] text-muted mt-1">
          {marks.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function CoverInput({ label, value, onSave }: { label: string; value: number; onSave: (v: number) => void }) {
  const [draft, setDraft] = useState(value > 0 ? value.toString() : '');
  const [savedTick, setSavedTick] = useState(false);

  const commit = () => {
    onSave(Number(draft) || 0);
    setSavedTick(true);
    setTimeout(() => setSavedTick(false), 1500);
  };

  return (
    <div>
      <p className="text-xs font-medium text-slate-600 mb-1">{label}</p>
      <div className="flex items-center gap-2">
        <input
          type="number"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Enter cover amount"
          className="flex-1 border border-line dark:bg-slate-800 dark:text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <button
          onClick={commit}
          className={`h-9 w-9 shrink-0 flex items-center justify-center rounded-lg border ${
            savedTick
              ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300'
              : 'border-line text-slate-600 hover:bg-surface-hover'
          }`}
        >
          <Check size={16} />
        </button>
      </div>
    </div>
  );
}

function DependentsRow({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value.toString());

  return (
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium text-slate-600">DEPENDENTS</span>
      {editing ? (
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-16 border border-line dark:bg-slate-800 dark:text-white rounded-lg px-2 py-1 text-sm text-right focus:outline-none focus:ring-2 focus:ring-brand-500"
            autoFocus
          />
          <button
            onClick={() => {
              onSave(Number(draft) || 0);
              setEditing(false);
            }}
            className="h-7 w-7 flex items-center justify-center rounded-lg border border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300"
          >
            <Check size={14} />
          </button>
        </div>
      ) : (
        <span className="font-semibold text-ink flex items-center gap-2">
          {value} people
          <button onClick={() => setEditing(true)} className="text-slate-600 hover:text-brand-600 dark:hover:text-brand-300">
            <Pencil size={14} />
          </button>
        </span>
      )}
    </div>
  );
}

function GoalsTab() {
  const allGoals = useGoalsStore((s) => s.goals);
  const user = useAuthStore((s) => s.user);
  const allAssets = useAssetsStore((s) => s.assets);
  const allLiabilities = useLiabilitiesStore((s) => s.liabilities);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const profile = useFinancialProfileStore((s) => s.profile);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);

  // Monthly surplus (income - expenses) from the Financial health snapshot, if filled in.
  const surplus =
    profile?.monthlyIncome && profile?.monthlyExpense !== undefined
      ? Math.max(0, profile.monthlyIncome - (profile.monthlyExpense ?? 0))
      : null;

  const goals = activeProfileId ? allGoals.filter((g) => g.profileId === activeProfileId) : allGoals;
  // Current holdings only (fully sold assets are excluded), exactly like the Dashboard's Net Worth.
  const assets = (activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets).filter(
    (a) => !isFullySold(a)
  );
  const liabilities = activeProfileId
    ? allLiabilities.filter((l) => l.profileId === activeProfileId)
    : allLiabilities;

  // Same calc the Dashboard uses for the headline Net Worth figure, so every
  // goal's progress always reflects the live number — never a stale manual entry.
  const totalAssets = assets.reduce((s, a) => s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value, 0);
  const totalLiabilities = liabilities.reduce((s, l) => s + l.outstanding, 0);
  const netWorth = totalAssets - totalLiabilities;

  // Same "already known, or server-confirmed empty" reasoning as
  // Dashboard.tsx — otherwise every goal briefly shows 0% progress while
  // assets/liabilities (which Net Worth, and so goal progress, depend on)
  // are still loading.
  const assetsServerConfirmed = useSyncStatusStore((s) => s.assetsServerConfirmed);
  const liabilitiesServerConfirmed = useSyncStatusStore((s) => s.liabilitiesServerConfirmed);
  const wealthDataKnown =
    assetsServerConfirmed && liabilitiesServerConfirmed;

  // No confirm dialog: delete straight away and offer Undo, which writes the goal back.
  const deleteWithUndo = async (goal: Goal) => {
    if (!user) return;
    await removeDoc(user, 'goals', goal.id);
    toast.undo(`${goal.name} deleted`, () => {
      void upsertDoc(user, 'goals', goal);
    });
  };

  const handleSave = async (goal: Goal) => {
    if (!user) return;
    await upsertDoc(user, 'goals', goal.profileId ? goal : { ...goal, profileId: activeProfileId ?? undefined });
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-base text-muted flex items-center gap-2">
          {goals.length} active goals
        </p>
        <button
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors bg-brand-600 hover:bg-brand-700 text-white"
        >
          <Plus size={18} /> Add Goal
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {goals.map((g) => {
          const current = Math.max(0, netWorth);
          const rawPct = g.targetAmount > 0 ? (current / g.targetAmount) * 100 : 0;
          const pct = Math.min(100, Math.round(rawPct));
          const remaining = Math.max(0, g.targetAmount - current);
          const achieved = g.targetAmount > 0 && current >= g.targetAmount;
          const plan = goalPlan(g.targetDate, remaining);
          const status = achieved
            ? { label: 'Goal achieved', tone: 'text-positive bg-positive-soft' }
            : plan === null
              ? null
              : plan.overdue
                ? { label: 'Past target date', tone: 'text-negative bg-negative-soft' }
                : surplus === null
                  ? null
                  : surplus >= plan.perMonth
                    ? { label: 'On track', tone: 'text-positive bg-positive-soft' }
                    : { label: 'Needs a push', tone: 'text-warning bg-warning-soft' };
          return (
            <Card key={g.id} padding="lg">
              <div className="flex items-center gap-4">
                {wealthDataKnown ? (
                  <ProgressRing percent={pct} size={72} stroke={9} />
                ) : (
                  <div className="h-[72px] w-[72px] shrink-0 flex items-center justify-center"><LoadingDots /></div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-ink text-base truncate">{g.name}</h3>
                  {wealthDataKnown && (
                    <p className="text-sm text-muted mt-0.5">
                      {formatCurrency(current, g.currency)} of {formatCurrency(g.targetAmount, g.currency)}
                    </p>
                  )}
                  <p className="text-xs text-faint mt-0.5">from current Net Worth</p>
                </div>
                <div className="flex flex-col items-center gap-2 self-start">
                  <button
                    onClick={() => {
                      setEditing(g);
                      setModalOpen(true);
                    }}
                    aria-label={`Edit ${g.name}`}
                    className="text-muted hover:text-brand-600 dark:hover:text-brand-300"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={async () => { if (await confirmAction({ title: `Delete ${g.name}?`, confirmLabel: 'Delete' })) void deleteWithUndo(g); }}
                    aria-label={`Delete ${g.name}`}
                    className="text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              {wealthDataKnown && (
                <div className="mt-4 space-y-2 border-t border-line-soft pt-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">{achieved ? 'Surplus over target' : 'Still to go'}</span>
                    <span className="font-numeric font-medium text-ink">
                      {formatCurrency(achieved ? current - g.targetAmount : remaining, g.currency)}
                    </span>
                  </div>
                  {plan && !achieved && (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <CalendarClock size={14} /> {plan.overdue ? 'Target was' : 'Target'} {plan.dateLabel}
                        </span>
                        <span className="font-numeric text-ink">{plan.overdue ? 'passed' : plan.leftLabel + ' left'}</span>
                      </div>
                      {!plan.overdue && (
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-muted">Save about</span>
                          <span className="font-numeric font-medium text-ink">{formatCurrency(plan.perMonth, g.currency)} / month</span>
                        </div>
                      )}
                    </>
                  )}
                  {status && (
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`}>
                      {achieved && <PartyPopper size={13} />}
                      {status.label}
                    </span>
                  )}
                  {!achieved && plan && !plan.overdue && surplus !== null && (
                    <p className="text-xs text-faint">
                      Your monthly surplus is {formatCurrency(surplus, g.currency)}
                      {surplus >= plan.perMonth ? ', enough to reach this goal in time (before investment growth).' : ', so this goal needs more per month or a later date.'}
                    </p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
        {goals.length === 0 && (
          <Card className="col-span-full">
            <EmptyState
              icon={<Target size={22} />}
              title="No goals yet"
              description="Set a retirement corpus, emergency fund or education target."
              action={
                <Button
                  leftIcon={<Plus size={16} />}
                  onClick={() => {
                    setEditing(null);
                    setModalOpen(true);
                  }}
                >
                  Add goal
                </Button>
              }
            />
          </Card>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Goal' : 'Add Goal'}>
        <GoalForm initial={editing} onSave={handleSave} />
      </Modal>

    </div>
  );
}

/** Time left and the monthly amount needed to cover `remaining` by `targetDate` (no investment growth assumed). */
function goalPlan(targetDate: string | undefined, remaining: number) {
  if (!targetDate) return null;
  const t = new Date(`${targetDate}T00:00:00`);
  if (Number.isNaN(t.getTime())) return null;
  const now = new Date();
  const dateLabel = t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  let months = (t.getFullYear() - now.getFullYear()) * 12 + (t.getMonth() - now.getMonth());
  if (t.getDate() < now.getDate()) months -= 1;
  if (t.getTime() <= now.getTime() || months < 1) {
    const overdue = t.getTime() <= now.getTime();
    return { overdue, dateLabel, leftLabel: overdue ? '' : 'under a month', perMonth: remaining };
  }
  const y = Math.floor(months / 12);
  const m = months % 12;
  const leftLabel = [y ? `${y}y` : '', m ? `${m}m` : ''].filter(Boolean).join(' ');
  return { overdue: false, dateLabel, leftLabel, perMonth: Math.ceil(remaining / months) };
}

const GOAL_NAME_SUGGESTIONS = [
  'Retirement Corpus',
  'Emergency Fund',
  'Child Education',
  'Child Marriage',
  'Home Down Payment',
  'Home Renovation',
  'Car Purchase',
  'Wedding Fund',
  'Dream Vacation',
  'Debt-Free Goal',
  'Health Emergency Fund',
  'Business Fund',
];

function GoalForm({ initial, onSave }: { initial: Goal | null; onSave: (g: Goal) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [targetAmount, setTargetAmount] = useState(initial?.targetAmount?.toString() ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'INR');
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '');

  const submit = () => {
    if (!name || !targetAmount) return;
    onSave({
      id: initial?.id ?? crypto.randomUUID(),
      name,
      targetAmount: Number(targetAmount),
      currentAmount: initial?.currentAmount ?? 0,
      currency,
      ...(initial?.profileId ? { profileId: initial.profileId } : {}),
      targetDate: targetDate || undefined,
    });
  };

  return (
    <div className="space-y-4">
      <Field label="Goal Name" required>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
          placeholder="e.g. Retirement Corpus"
          list="goal-name-suggestions"
          autoComplete="off"
        />
        <datalist id="goal-name-suggestions">
          {GOAL_NAME_SUGGESTIONS.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target Amount" required>
          <input type="number" value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} className={inputClass} placeholder="0" />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} className={inputClass} />
        </Field>
      </div>
      <Field label="Target date (optional)">
        <DateInput value={targetDate} onChange={setTargetDate} min={new Date().toISOString().slice(0, 10)} className={inputClass} />
      </Field>
      <p className="text-xs text-muted -mt-1">
        Progress is calculated automatically from your current Net Worth — no need to update it manually.
      </p>
      <button onClick={submit} className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white">
        Save Goal
      </button>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-muted mb-1 block">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
    </label>
  );
}

const inputClass = inputClasses;
