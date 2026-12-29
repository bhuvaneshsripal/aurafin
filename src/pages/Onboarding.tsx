import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { TriangleAlert,
  Sparkles,
  Coins,
  Globe2,
  BadgeCheck,
  Upload,
  ArrowRight,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useAppLockStore } from '../store/appLockStore';
import { upsertDoc } from '../hooks/useFirestoreSync';
import { ASSET_TAXONOMY } from '../utils/taxonomy';
import { setPendingImportFile } from '../utils/pendingImportFile';
import Modal from '../components/Modal';
import { RequiredMark } from '../components/ui';
import PinBoxInput, { type PinBoxInputHandle } from '../components/PinBoxInput';

const STEPS = ['welcome', 'profile', 'secure', 'assets'] as const;
type StepKey = (typeof STEPS)[number];

/**
 * First-run wizard for brand-new accounts: a welcome/feature overview, an
 * optional financial-profile snapshot, an optional first pass at adding
 * assets, and an optional app-lock PIN — each step skippable, mirroring a
 * typical "three-to-four step" fintech onboarding flow. Rendered full-screen
 * with no sidebar/topbar (see AppShell in App.tsx).
 */
export default function Onboarding() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);

  const [stepIndex, setStepIndex] = useState(0);
  const step: StepKey = STEPS[stepIndex];

  const [age, setAge] = useState('');
  const [income, setIncomeRaw] = useState('');
  const [expense, setExpenseRaw] = useState('');
  const [savings, setSavingsRaw] = useState('');
  // Savings is calculated (income - expense) until the person types their own figure.
  const [savingsManual, setSavingsManual] = useState(false);

  const autoSavings = (inc: string, exp: string) =>
    inc === '' || exp === '' ? '' : String(Math.max(0, (Number(inc) || 0) - (Number(exp) || 0)));
  const setIncome = (v: string) => {
    setIncomeRaw(v);
    if (!savingsManual) setSavingsRaw(autoSavings(v, expense));
  };
  const setExpense = (v: string) => {
    setExpenseRaw(v);
    if (!savingsManual) setSavingsRaw(autoSavings(income, v));
  };
  const setSavings = (v: string) => {
    // Clearing the box hands control back to the automatic calculation.
    setSavingsManual(v !== '');
    setSavingsRaw(v === '' ? autoSavings(income, expense) : v);
  };

  const goTo =(i: number) => setStepIndex(Math.max(0, Math.min(STEPS.length - 1, i)));

  const saveProfile = async () => {
    if (!user) return;
    if (!age && !income && !expense && !savings) return;
    await upsertDoc(user, 'financialProfile', {
      id: 'profile',
      age: Number(age) || undefined,
      monthlyIncome: Number(income) || undefined,
      monthlyExpense: Number(expense) || undefined,
      monthlySavings: Number(savings) || undefined,
    });
  };

  const finish = () => {
    completeOnboarding();
    navigate('/');
  };

  const skipAll = () => {
    completeOnboarding();
    navigate('/');
  };

  const goImport = (file: File) => {
    setPendingImportFile(file);
    completeOnboarding();
    navigate('/import');
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-cream-100 dark:bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <h1 className="font-luxury text-4xl font-semibold text-ink tracking-tight">
            Aurafin<span className="text-brand-500">.</span>
          </h1>
        </div>

        <div className="flex items-center justify-center gap-1.5 mb-6">
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={`h-2 rounded-full transition-all ${
                i === stepIndex
                  ? 'w-6 bg-brand-600'
                  : i < stepIndex
                    ? 'w-2 bg-brand-600'
                    : 'w-2 bg-slate-200 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="bg-surface rounded-2xl border border-line shadow-sm p-8">
          {step === 'welcome' && <WelcomeStep onNext={() => goTo(1)} onSkipAll={skipAll} onBack={() => { void useAuthStore.getState().logout(); }} />}

          {step === 'profile' && (
            <ProfileStep
              age={age}
              setAge={setAge}
              income={income}
              setIncome={setIncome}
              expense={expense}
              setExpense={setExpense}
              savings={savings}
              setSavings={setSavings}
              savingsAuto={!savingsManual && savings !== ''}
              onBack={() => goTo(0)}
              onSkip={() => goTo(2)}
              onSkipAll={skipAll}
              onContinue={async () => {
                await saveProfile();
                goTo(2);
              }}
            />
          )}

          {step === 'assets' && (
            <AssetsStep
              onBack={() => goTo(2)}
              onSkip={finish}
              onSkipAll={skipAll}
              onSave={finish}
              onImportBroker={goImport}
              onPickCategory={(cat) => {
                // Hand straight over to the real Add Asset flow (type tiles, then the details form).
                // Onboarding is marked complete by Wealth once it has taken over (see
                // its startAddAsset effect). Completing it here raced the router: the
                // "pending onboarding -> /onboarding" guard bounced the person straight
                // back, so tapping a type seemed to do nothing.
                navigate('/wealth', {
                  state: { startAddAsset: cat.key, startStep: cat.types.length <= 1 ? 'details' : 'type' },
                });
              }}
            />
          )}

          {step === 'secure' && <SecureStep onBack={() => goTo(1)} onSkip={() => goTo(3)} onSkipAll={skipAll} onDone={() => goTo(3)} />}
        </div>
      </div>
    </div>
  );
}

function WelcomeStep({ onNext, onSkipAll, onBack }: { onNext: () => void; onSkipAll: () => void; onBack?: () => void }) {
  const user = useAuthStore((s) => s.user);
  const isGuest = (user as any)?.isAnonymous === true;

  return (
    <div className="flex flex-col items-center text-center gap-5">
      <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
        'bg-brand-50 dark:bg-brand-900/40'
      }`}>
        <Sparkles size={26} className="text-brand-600" />
      </div>
      <div>
        <h2 className="font-luxury text-2xl font-semibold text-ink mb-2">
          {isGuest ? 'Guest Mode' : 'Welcome to Aurafin'}
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          {isGuest
            ? <>Explore <span className="font-luxury">Aurafin</span> with temporary guest access. Your data will be cleared when you log out. Create an account anytime to save your data permanently.</>
            : 'Your privacy-first net worth tracker. Your data lives in your own account — no ads, no selling your data. Just you and your numbers.'
          }
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3 w-full">
        <FeatureBox icon={Coins} label="Track assets & liabilities" />
        <FeatureBox icon={Globe2} label="Multi-currency support" />
        <FeatureBox icon={BadgeCheck} label={isGuest ? 'Try it free' : 'Private & secure'} />
      </div>

      {isGuest && (
        <div role="alert" className="w-full flex items-start gap-3 p-3.5 text-left rounded-lg border-2 border-red-500 bg-red-50 dark:bg-red-900/30 shadow-sm">
          <TriangleAlert size={22} aria-hidden="true" className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
          <div>
            <p className="text-sm font-bold text-red-700 dark:text-red-300">Your data will not be saved</p>
            <p className="text-xs mt-0.5 text-red-800 dark:text-red-200">It is cleared when you log out. Sign up with email to keep it.</p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mt-6 w-full">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="text-sm font-medium text-muted hover:text-slate-700 dark:hover:text-slate-200"
          >
            ← Back
          </button>
        ) : (
          <div />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSkipAll}
            className="border border-line text-slate-600 dark:text-slate-300 px-4 py-2 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Skip All
          </button>
          <button
            type="button"
            onClick={onNext}
            className={`flex items-center justify-center gap-2 px-6 py-2 rounded-lg text-sm font-medium text-white ${
              'bg-brand-600 hover:bg-brand-700'
            }`}
          >
            Get Started
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

function FeatureBox({ icon: Icon, label }: { icon: typeof Coins; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl border border-line p-3">
      <Icon size={18} className="text-brand-600" />
      <span className="text-[11px] leading-tight text-slate-600 dark:text-slate-300">{label}</span>
    </div>
  );
}

interface ProfileStepProps {
  age: string;
  setAge: (v: string) => void;
  income: string;
  setIncome: (v: string) => void;
  expense: string;
  setExpense: (v: string) => void;
  savings: string;
  setSavings: (v: string) => void;
  savingsAuto: boolean;
  onBack: () => void;
  onSkip: () => void;
  onSkipAll: () => void;
  onContinue: () => void;
}

function ProfileStep({
  age,
  setAge,
  income,
  setIncome,
  expense,
  setExpense,
  savings,
  setSavings,
  savingsAuto,
  onBack,
  onSkip,
  onSkipAll,
  onContinue,
}: ProfileStepProps) {
  return (
    <div>
      <div className="text-center mb-6">
        <h2 className="font-luxury text-2xl font-semibold text-ink mb-1">
          Your Financial Profile
        </h2>
        <p className="text-sm text-muted">
          Optional — helps us provide personalised financial health insights.
        </p>
      </div>

      <div className="space-y-4">
        <Field label="Age" value={age} onChange={setAge} placeholder="e.g. 30" />
        <Field
          label="Monthly Income (₹ INR)"
          value={income}
          onChange={setIncome}
          placeholder="e.g. 1,00,000"
        />
        <Field
          label="Avg. Monthly Family Expense (₹ INR)"
          value={expense}
          onChange={setExpense}
          placeholder="e.g. 50,000"
        />
        <Field
          label="Monthly Savings / Investments (₹ INR)"
          value={savings}
          onChange={setSavings}
          placeholder="e.g. 30,000"
          auto={savingsAuto}
        />
      </div>

      {/* Continue only works once something is filled in; with nothing typed, Skip is the way through. */}
      <StepNav
        onBack={onBack}
        onSkip={onSkip}
        onSkipAll={onSkipAll}
        onNext={onContinue}
        nextLabel="Continue"
        nextDisabled={![age, income, expense, savings].some((v) => String(v ?? '').trim() !== '')}
      />
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  auto = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** Value was calculated automatically: shown with a green outline and an "Auto" tag. Still editable. */
  auto?: boolean;
}) {
  return (
    <div>
      <label className="flex items-center justify-between text-xs text-muted mb-1.5">
        <span>{label}</span>
        {auto && <span className="text-[11px] font-medium text-brand-600">Auto · income − expense</span>}
      </label>
      <input
        type="number"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full border bg-white dark:bg-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-ink placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500 ${
          auto ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line'
        }`}
      />
    </div>
  );
}

function AssetsStep({
  onBack,
  onSkip,
  onSkipAll,
  onSave,
  onImportBroker,
  onPickCategory,
}: {
  onPickCategory: (cat: (typeof ASSET_TAXONOMY)[number]) => void;
  onBack: () => void;
  onSkip: () => void;
  onSkipAll: () => void;
  onSave: () => void;
  onImportBroker: (file: File) => void;
}) {
  // Clicking "Import from Broker" opens the OS file picker immediately —
  // no intermediate screen to click through first. The file is handed off
  // to the /import page (see pendingImportFile) once one is chosen.
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <div className="text-center mb-6">
        <h2 className="font-luxury text-2xl font-semibold text-ink mb-1">
          Add your assets
        </h2>
        <p className="text-sm text-muted">
          Import from your broker or add manually. You can always do this later.
        </p>
      </div>

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="w-full flex items-center gap-3 rounded-xl border border-dashed border-brand-300 dark:border-brand-700 bg-brand-50/60 dark:bg-brand-900/20 p-4 text-left hover:bg-brand-50 dark:hover:bg-brand-900/30"
      >
        <span className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center shrink-0">
          <Upload size={17} className="text-brand-600" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-ink">
            Import from Broker
          </span>
          <span className="block text-xs text-muted">
            Upload a CSV/Excel export from your broker
          </span>
        </span>
        <ArrowRight size={16} className="text-brand-600 shrink-0" />
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportBroker(file);
        }}
      />

      <div className="flex items-center gap-3 my-5">
        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
        <span className="text-xs text-slate-600">or add manually</span>
        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
      </div>

      <p className="text-xs text-muted mb-2">Asset Type</p>
      <div className="grid grid-cols-2 gap-3">
        {ASSET_TAXONOMY.map((cat) => {
          const Icon = cat.icon;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => onPickCategory(cat)}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-line p-4 text-center transition-colors hover:bg-surface-hover hover:border-brand-500"

            >
              <Icon size={18} className="text-slate-600 dark:text-slate-300" />
              <span className="text-sm font-medium text-ink">{cat.label}</span>
              <span className="text-[11px] text-slate-600">
                {cat.types.length} {cat.types.length === 1 ? 'type' : 'types'}
              </span>
            </button>
          );
        })}
      </div>

      <StepNav onBack={onBack} onSkip={onSkip} onSkipAll={onSkipAll} onNext={onSave} nextLabel="Continue" />
    </div>
  );
}

function SecureStep({
  onBack,
  onSkip,
  onSkipAll,
  onDone,
}: {
  onBack: () => void;
  onSkip: () => void;
  onSkipAll: () => void;
  onDone: () => void;
}) {
  const { setPin } = useAppLockStore();
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pin, setPinInput] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');
  const confirmPinRef = useRef<PinBoxInputHandle>(null);

  // Jump to the Confirm PIN boxes once the 4-digit PIN is complete. Doing
  // this in an effect (rather than focusing inline from PinBoxInput's own
  // onChange) means it runs after the digit has actually committed to the
  // DOM, so the focus call doesn't get lost mid re-render — calling it
  // straight from the keystroke handler was landing before that commit and
  // the last box kept focus instead.
  useEffect(() => {
    if (pin.length === 4) {
      confirmPinRef.current?.focus();
    }
  }, [pin]);

  const savePin = () => {
    if (!/^\d{4}$/.test(pin)) {
      setPinError('PIN must be exactly 4 digits.');
      return;
    }
    if (pin !== confirmPin) {
      setPinError('PINs do not match.');
      return;
    }
    setPin(pin);
    setPinModalOpen(false);
    onDone();
  };

  return (
    <div className="flex flex-col items-center text-center gap-5">
      <div className="w-16 h-16 rounded-full bg-brand-50 dark:bg-brand-900/40 flex items-center justify-center">
        <ShieldCheck size={26} className="text-brand-600" />
      </div>
      <div>
        <h2 className="font-luxury text-2xl font-semibold text-ink mb-2">
          Secure Your App
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          Set a 4-digit PIN to lock the app when you're away. You can change or remove it anytime
          in Settings.
        </p>
      </div>

      <button
        type="button"
        onClick={() => setPinModalOpen(true)}
        className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors bg-brand-600 hover:bg-brand-700 text-white"
      >
        <Lock size={16} />
        Set Up PIN
      </button>

      <StepNav onBack={onBack} onSkip={onSkip} onSkipAll={onSkipAll} />

      <Modal open={pinModalOpen} onClose={() => setPinModalOpen(false)} title="Set Up App Lock">
        <div className="space-y-4">
          <div>
            <label className="block text-xs text-muted mb-2 text-center">
              4-digit PIN<RequiredMark />
            </label>
            <PinBoxInput value={pin} onChange={setPinInput} autoFocus />
          </div>
          <div>
            <label className="block text-xs text-muted mb-2 text-center">
              Confirm PIN<RequiredMark />
            </label>
            <PinBoxInput ref={confirmPinRef} value={confirmPin} onChange={setConfirmPin} />
          </div>
          {pinError && <p className="text-xs text-red-500">{pinError}</p>}
          <button
            type="button"
            onClick={savePin}
            className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white"
          >
            Save PIN
          </button>
        </div>
      </Modal>
    </div>
  );
}

function StepNav({
  onBack,
  onSkip,
  onSkipAll,
  onNext,
  nextLabel,
  nextDisabled,
}: {
  onBack: () => void;
  onSkip: () => void;
  onSkipAll: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mt-6 w-full">
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-medium text-muted hover:text-slate-700 dark:hover:text-slate-200"
        >
          ← Back
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="border border-line text-slate-600 dark:text-slate-300 px-3 py-2 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={onSkipAll}
            className="border border-line text-slate-600 dark:text-slate-300 px-3 py-2 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Skip All
          </button>
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              disabled={nextDisabled}
              className="flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-600 dark:disabled:bg-slate-700 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium"
            >
              {nextLabel}
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
