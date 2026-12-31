import { SHORTCUT_HINT } from '../config/shortcuts';
import { toast } from '../store/toastStore';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatPreciseCurrency } from '../utils/privateFormat';
import { resolveAssetValues } from '../utils/assetValues';
import { isFullySold } from '../utils/investmentPnl';
import { computeBreakdown, BREAKDOWN_GROUPS } from '../utils/snapshotBreakdown';
import { useLivePricesStore } from '../store/livePricesStore';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Coins,
  Landmark,
  Camera,
  ChevronDown,
  ArrowDownRight,
  Upload,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useAssetsStore } from '../store/assetsStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useSnapshotsStore } from '../store/snapshotsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useTransactionsStore } from '../store/transactionsStore';
import { upsertDoc } from '../hooks/useFirestoreSync';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useTopbarMenuFlag } from '../hooks/useTopbarMenuFlag';
import { buttonClasses, DateInput, inputClasses, RequiredMark } from './ui';
import Modal from './Modal';
import type { Asset, Snapshot, Transaction, TransactionType } from '../types';
import CurrencySelect from './CurrencySelect';
import CustomSelect from './CustomSelect';
import { toIsoDate } from '../utils/date';
import { inToast } from '../utils/toastGuard';

/** Actions shown in the fan, left to right along the arc. */
/** Half-width and (max) height of the arc, which is an ellipse so it spreads across the screen. */
const FAN_RX = 135;
const FAN_RY_MAX = 240;
const FAN_ITEMS: { action: Exclude<QuickAction, null>; label: string; icon: typeof Plus }[] = [
  { action: 'expense', label: 'Expense', icon: ArrowUpRight },
  { action: 'income', label: 'Income', icon: ArrowDownLeft },
  { action: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
  { action: 'asset', label: 'Asset', icon: Coins },
  { action: 'liability', label: 'Liability', icon: Landmark },
  { action: 'snapshot', label: 'Snapshot', icon: Camera },
];

type QuickAction = 'expense' | 'income' | 'transfer' | 'asset' | 'liability' | 'snapshot' | null;

/** 'desktop' = the "+ Add" pill with a dropdown (top bar, laptops).
 *  'header'  = the same dropdown behind a round icon-only "+" (top bar, phones).
 *  'fab' / 'center' = the floating round "+" and its fan (no longer used by the bottom bar). */
/** The phone top bar's menu, top to bottom. No action = the Import page. */
const HEADER_ITEMS: { action?: Exclude<QuickAction, null>; label: string; icon: typeof Plus; color: string }[] = [
  { action: 'asset', label: 'Asset', icon: Coins, color: 'text-blue-700 dark:text-blue-400' },
  { action: 'liability', label: 'Liability', icon: Landmark, color: 'text-negative' },
  { action: 'expense', label: 'Expense', icon: ArrowUpRight, color: 'text-negative' },
  { action: 'income', label: 'Income', icon: ArrowDownRight, color: 'text-positive' },
  { action: 'transfer', label: 'Transfer', icon: ArrowLeftRight, color: 'text-ink' },
  { action: 'snapshot', label: 'Snapshot', icon: Camera, color: 'text-muted' },
  { label: 'Import statement', icon: Upload, color: 'text-positive' },
];

export default function QuickAddMenu({ variant = 'desktop' }: { variant?: 'desktop' | 'header' | 'fab' | 'center' }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState<QuickAction>(null);
  const ref = useRef<HTMLDivElement>(null);
  // The header fan is rendered in a portal (so the sticky top bar can't clip
  // or stack it), which puts it outside `ref` in the DOM. Track it separately
  // so tapping a fan button isn't mistaken for a click outside the menu.
  const fanRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  // Centre of the header "+" when its menu opened; the close button is drawn there.
  const [anchor, setAnchor] = useState({ x: 0, y: 28 });
  // Top of the pill column: just below the index bar, measured when the menu opens.
  const [listTop, setListTop] = useState(66);
  const navigate = useNavigate();

  useEffect(() => {
    const onClickOutside = (e: Event) => {
      if (inToast(e.target)) return;
      const t = e.target as Node;
      if (ref.current?.contains(t) || fanRef.current?.contains(t)) return;
      setMenuOpen(false);
    };
    const evs = ['pointerdown', 'touchstart', 'mousedown'] as const;
    evs.forEach((ev) => document.addEventListener(ev, onClickOutside as EventListener, true));
    return () => evs.forEach((ev) => document.removeEventListener(ev, onClickOutside as EventListener, true));
  }, []);

  // Header fan: Escape or a resize/rotation closes it (the arc is laid out
  // once, from the screen size at the moment it opened).
  useEffect(() => {
    if (!menuOpen || variant !== 'header') return;
    const close = () => setMenuOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [menuOpen, variant]);

  // Keyboard shortcut (desktop): Ctrl+A (Cmd+A on Mac) opens the Add Asset
  // page. It leaves the normal "Select all" alone while typing in a field or
  // while a dialog is open, so copying text out of inputs still works.
  useEffect(() => {
    if (variant !== 'desktop') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.shiftKey || e.altKey) return;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'a') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      setMenuOpen(false);
      navigate('/wealth?add=1&entry=asset&step=category');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant, navigate]);

  // Keyboard shortcut (desktop): Ctrl+Shift+S (Cmd+Shift+S on Mac) opens the Save Net Worth
  // Snapshot dialog from any page. Same rules as Ctrl+A above: it does nothing while typing in
  // a field or while another dialog is open, and it closes the Add menu if that was showing.
  useEffect(() => {
    if (variant !== 'desktop') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || !e.shiftKey) return;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      setMenuOpen(false);
      setActive('snapshot');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant]);

  // Locks background scroll while the pill/dropdown menu is open — its
  // backdrop (fab variant) or the page behind it (desktop variant) would
  // otherwise keep scrolling underneath the open menu.
  useBodyScrollLock(menuOpen);
  // Lets the dropdown + its dim layer show above an open page panel (see index.css).
  useTopbarMenuFlag(menuOpen);

  const open = (action: QuickAction) => {
    // Asset and Liability get the full Wealth page add flow (category ->
    // type -> details, with all the class-specific fields like symbol,
    // quantity, avg cost, institution, etc.) instead of the stripped-down
    // quick-add form, so people get the same complete experience from
    // anywhere in the app.
    if (action === 'asset' || action === 'liability') {
      setMenuOpen(false);
      navigate(`/wealth?add=1&entry=${action}&step=category`);
      return;
    }
    setActive(action);
    setMenuOpen(false);
  };

  // 'center' is the raised + in the middle of the bottom nav: same mobile FAB, but its menu opens centred above it.
  const isCenter = variant === 'center';
  const isFab = variant === 'fab' || isCenter;
  const isHeader = variant === 'header';

  return (
    <>
      <div className={!isFab && !isHeader ? 'relative z-[2]' : 'relative'} ref={ref}>
        {menuOpen && isFab && (
          <div
            className={`fixed inset-0 z-20 ${isCenter ? 'fan-backdrop' : 'bg-slate-900/30'}`}
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        <button
          ref={btnRef}
          onClick={() => {
            if (isHeader && !menuOpen && btnRef.current) {
              const r = btnRef.current.getBoundingClientRect();
              const y = r.top + r.height / 2;
              setAnchor({ x: r.left + r.width / 2, y });
              // 10px = the same gap as between pills. Never higher than just under the close button.
              const bar = document.getElementById('app-marquee')?.getBoundingClientRect();
              setListTop(Math.max(y + 38, (bar?.bottom ?? 0) + 10));
            }
            setMenuOpen((o) => !o);
          }}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          // The centre "+" shrinks with the bottom bar (--p is set by BottomNav).
          style={isCenter ? { width: 52, height: 52, scale: 'calc(1 - 0.077 * var(--p, 0))' } : undefined}
          aria-label="Quick add"
          title={isFab || isHeader ? 'Quick add' : `Quick add (${SHORTCUT_HINT.addAsset} adds an asset, ${SHORTCUT_HINT.snapshot} saves a snapshot)`}
          className={
            isHeader
              ? `fab-button${menuOpen ? ' fab-open' : ''} tap-scale mx-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-white`
              : isFab
                ? `fab-button${menuOpen ? ' fab-open' : ''} tap-scale relative z-30 flex items-center justify-center text-white ${isCenter ? '' : 'h-14 w-14'}`
                : buttonClasses('primary', 'md', 'pl-3 pr-3')
          }
        >
          {isHeader ? <Plus size={18} className="fab-icon" /> : isFab ? <Plus size={24} className="fab-icon" /> : (
            <>
              <Plus size={16} /> Add <ChevronDown size={15} className="opacity-80" />
            </>
          )}
        </button>

        {menuOpen && isCenter && (
          // Fan: round action buttons spread in an arc around the centre "+".
          <div className="absolute left-1/2 top-1/2 z-30 h-0 w-0">
            {FAN_ITEMS.map(({ action, label, icon: Icon }, i) => {
              // Six buttons, 30° apart, symmetric around the top (165°…15°).
              const angle = ((165 - i * 30) * Math.PI) / 180;
              const ry = Math.min(FAN_RY_MAX, window.innerHeight * 0.32);
              const x = Math.cos(angle) * FAN_RX;
              const y = -Math.sin(angle) * ry;
              return (
                <button
                  key={action}
                  onClick={() => open(action)}
                  aria-label={label}
                  style={
                    {
                      '--fx': `${x.toFixed(1)}px`,
                      '--fy': `${y.toFixed(1)}px`,
                      transform: 'translate(calc(-50% + var(--fx)), calc(-50% + var(--fy)))',
                      animationDelay: `${i * 25}ms`,
                    } as React.CSSProperties
                  }
                  className="animate-fan-in keep-round tap-scale absolute left-0 top-0 flex h-[62px] w-[62px] flex-col items-center justify-center gap-0.5 rounded-full border border-line bg-surface text-[10px] font-medium text-ink shadow-lg"
                >
                  <Icon size={18} className="text-muted" />
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {menuOpen && isHeader &&
          createPortal(
            // Phone top bar: the close button sits where the "+" was, with a column of pills
            // under it, lined up on the right and appearing one after another from the button.
            <div ref={fanRef} className="fixed inset-0 z-[60]">
              <div className="animate-backdrop-in absolute inset-0 bg-slate-900/25" onClick={() => setMenuOpen(false)} aria-hidden="true" />
              <button
                onClick={() => setMenuOpen(false)}
                aria-label="Close quick add"
                style={{ top: anchor.y - 28, left: anchor.x - 28, width: 56, height: 56 }}
                className="fab-button fab-open tap-scale absolute flex items-center justify-center text-white"
              >
                <Plus size={26} className="fab-icon" />
              </button>
              <div className="absolute right-3 flex flex-col items-end gap-2.5" style={{ top: listTop }}>
                {HEADER_ITEMS.map(({ action, label, icon: Icon, color }, i) => (
                  <button
                    key={label}
                    onClick={() => {
                      if (action) return open(action);
                      setMenuOpen(false);
                      navigate('/import');
                    }}
                    style={{ animationDelay: `${i * 30}ms` }}
                    className="animate-pill-in keep-round tap-scale flex h-12 items-center gap-3 rounded-full border border-line bg-surface pl-4 pr-5 text-[16px] font-medium text-ink shadow-lg whitespace-nowrap"
                  >
                    <Icon size={20} className={color} />
                    {label}
                  </button>
                ))}
              </div>
            </div>,
            document.body,
          )}

        {menuOpen && isFab && !isCenter && (
          <div
            className="absolute bottom-full right-0 mb-3 flex flex-col items-end gap-2 z-30"
            style={{ transformOrigin: 'bottom right' }}
          >
            <PillItem delay={5} icon={ArrowUpRight} color="text-muted" label="Expense" onClick={() => open('expense')} />
            <PillItem delay={4} icon={ArrowDownLeft} color="text-muted" label="Income" onClick={() => open('income')} />
            <PillItem delay={3} icon={ArrowLeftRight} color="text-muted" label="Transfer" onClick={() => open('transfer')} />
            <PillItem delay={2} icon={Coins} color="text-muted" label="Asset" onClick={() => open('asset')} />
            <PillItem delay={1} icon={Landmark} color="text-muted" label="Liability" onClick={() => open('liability')} />
            <PillItem delay={0} icon={Camera} color="text-muted" label="Snapshot" onClick={() => open('snapshot')} />
          </div>
        )}

        {menuOpen && !isFab && !isHeader &&
          createPortal(
            // Laptop: dim + soften the page behind the dropdown. It sits just
            // under the sticky top bar (z-30), so the Add button and its menu
            // stay bright and clickable; a click anywhere on the dim closes it.
            <div
              className="topbar-menu-backdrop animate-backdrop-in fixed inset-0 z-[29] bg-slate-900/30 backdrop-blur-[3px]"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />,
            document.body,
          )}

        {menuOpen && !isFab && !isHeader && document.getElementById('app-topbar') &&
          createPortal(
            // Same dim + soften, drawn INSIDE the top bar so the bar itself is dimmed too.
            // -bottom-px also covers the bar's 1px bottom border, which would otherwise show as a bright line.
            // It sits under this Add button and its menu (z-[2] above), which stay bright.
            <div
              className="animate-backdrop-in absolute inset-x-0 top-0 -bottom-px z-[1] bg-slate-900/30 backdrop-blur-[3px]"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />,
            document.getElementById('app-topbar')!,
          )}

        {menuOpen && !isFab && !isHeader && (
          <div className="animate-menu-in absolute right-0 mt-2 w-60 bg-surface border border-line rounded-xl shadow-lg overflow-hidden z-30 pb-1">
            <p className="px-4 pt-3 pb-1 text-xs font-medium text-faint">
              Wealth
            </p>
            <MenuItem icon={Coins} color="text-muted" label="Asset" hint={isHeader ? undefined : SHORTCUT_HINT.addAsset} onClick={() => open('asset')} />
            <MenuItem icon={Landmark} color="text-muted" label="Liability" onClick={() => open('liability')} />
            <MenuItem icon={Camera} color="text-muted" label="Snapshot" hint={isHeader ? undefined : SHORTCUT_HINT.snapshot} onClick={() => open('snapshot')} />

            <div className="border-t border-line-soft mt-1" />
            <p className="px-4 pt-3 pb-1 text-xs font-medium text-faint">
              Cashflow
            </p>
            <MenuItem icon={ArrowDownLeft} color="text-muted" label="Expense" onClick={() => open('expense')} />
            <MenuItem icon={ArrowUpRight} color="text-muted" label="Income" onClick={() => open('income')} />
            <MenuItem icon={ArrowLeftRight} color="text-muted" label="Transfer" onClick={() => open('transfer')} />
          </div>
        )}
      </div>

      <Modal open={active === 'expense'} onClose={() => setActive(null)} title="Add Expense">
        <TransactionForm type="expense" onDone={() => setActive(null)} />
      </Modal>
      <Modal open={active === 'income'} onClose={() => setActive(null)} title="Add Income">
        <TransactionForm type="income" onDone={() => setActive(null)} />
      </Modal>
      <Modal open={active === 'transfer'} onClose={() => setActive(null)} title="Record Transfer">
        <TransferForm onDone={() => setActive(null)} />
      </Modal>
      <Modal open={active === 'snapshot'} onClose={() => setActive(null)} title="Save Net Worth Snapshot">
        <SnapshotForm onDone={() => setActive(null)} />
      </Modal>
    </>
  );
}

/** Individual floating pill button used by the mobile FAB's expanded menu —
 *  each action gets its own rounded-full white pill (icon + label) stacked
 *  above the FAB, rather than one dropdown card. */
function PillItem({
  icon: Icon,
  color,
  label,
  onClick,
  delay = 0,
}: {
  icon: typeof Plus;
  color: string;
  label: string;
  onClick: () => void;
  delay?: number;
}) {
  return (
    <button
      onClick={onClick}
      style={{ animationDelay: `${delay * 30}ms` }}
      className="animate-pill-in tap-scale flex items-center gap-2 border border-line bg-surface pl-3 pr-4 py-2 shadow-lg text-sm font-medium text-ink whitespace-nowrap"
    >
      <Icon size={15} className={color} />
      {label}
    </button>
  );
}

function MenuItem({
  icon: Icon,
  color,
  label,
  hint,
  onClick,
}: {
  icon: typeof Plus;
  color: string;
  label: string;
  /** Shortcut shown on the right, e.g. "Ctrl+A". */
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="menu-row-3d w-full flex items-center gap-3 px-4 py-2 text-sm font-medium text-ink-2 hover:bg-surface-hover"
    >
      <Icon size={18} className={color} />
      {label}
      {hint && <span className="ml-auto text-xs font-normal text-faint">{hint}</span>}
    </button>
  );
}

const inputClass = inputClasses;

const DEFAULT_CATEGORIES: Record<string, string[]> = {
  expense: ['Food', 'Groceries', 'Transport', 'Rent', 'Bills', 'Shopping'],
  income: ['Salary', 'Interest', 'Dividend', 'Freelance', 'Gift', 'Refund'],
};

/** Small tappable shortcut under a field. */
function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`tap-scale rounded-full border px-3 py-1 text-xs font-medium ${active ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface text-ink-2 hover:bg-surface-hover'}`}
    >
      {children}
    </button>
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

export function TransactionForm({ type, onDone }: { type: TransactionType; onDone: () => void }) {
  const user = useAuthStore((s) => s.user);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [date, setDate] = useState(toIsoDate());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const transactions = useTransactionsStore((s) => s.transactions);
  const mine = transactions.filter((t) => t.type === type && (!activeProfileId || t.profileId === activeProfileId));

  // Most-used categories first, topped up with common ones.
  const counts = new Map<string, number>();
  mine.forEach((t) => counts.set(t.category, (counts.get(t.category) ?? 0) + 1));
  const used = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
  const chips = [...used, ...DEFAULT_CATEGORIES[type].filter((c) => !used.some((u) => u.toLowerCase() === c.toLowerCase()))].slice(0, 6);

  const now = new Date();
  const yesterday = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const monthTotal = mine
    .filter((t) => t.date.slice(0, 7) === date.slice(0, 7) && t.currency === currency)
    .reduce((sum, t) => sum + t.amount, 0);
  const recent = [...mine].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  const submit = async (another = false) => {
    if (busy || !user) return;
    const value = Number(amount);
    if (!category.trim()) {
      toast.error('Enter a category.');
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      toast.error('Enter an amount greater than 0.');
      return;
    }
    setBusy(true);
    try {
      const t: Transaction = {
        id: crypto.randomUUID(),
        type,
        category: category.trim(),
        amount: value,
        currency,
        date,
        note: note.trim() || undefined,
        // Same as the Money page's own Add form: file it under the profile
        // that's currently selected. Without this the record had no owner and
        // was hidden from every profile-specific view (Money, Overview...).
        profileId: activeProfileId ?? undefined,
      };
      // Firestore rejects undefined fields.
      if (!t.note) delete t.note;
      await upsertDoc(user, 'transactions', t);
      if (another) {
        setCategory('');
        setAmount('');
        setNote('');
        toast.success('Saved. Add the next one.');
      } else {
        onDone();
      }
    } catch {
      toast.error('Could not save this. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Field label="Category" required>
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={inputClass}
          placeholder={type === 'income' ? 'e.g. Salary' : 'e.g. Rent, Groceries'}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <Chip key={c} active={category === c} onClick={() => setCategory(c)}>{c}</Chip>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount" required>
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} placeholder="0" />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} className={inputClass} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        {[100, 500, 1000, 5000].map((n) => (
          <Chip key={n} onClick={() => setAmount(String((Number(amount) || 0) + n))}>+{n.toLocaleString('en-IN')}</Chip>
        ))}
        {amount && <Chip onClick={() => setAmount('')}>Clear</Chip>}
      </div>
      <Field label="Date" required>
        <DateInput value={date} onChange={(v) => setDate(v)} className={inputClass} />
      </Field>
      <div className="flex gap-2">
        <Chip active={date === toIsoDate()} onClick={() => setDate(toIsoDate())}>Today</Chip>
        <Chip active={date === yesterday} onClick={() => setDate(yesterday)}>Yesterday</Chip>
      </div>
      <Field label="Note">
        <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder="Optional" />
      </Field>
      <p className="text-xs text-muted">
        {type === 'income' ? 'Received' : 'Spent'} this month: {formatPreciseCurrency(monthTotal, currency)}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => submit(true)} disabled={busy} className={buttonClasses('secondary', 'md', 'w-full justify-center')}>
          Save &amp; add another
        </button>
        <button onClick={() => submit()} disabled={busy} className={buttonClasses('primary', 'md', 'w-full justify-center')}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
      {recent.length > 0 && (
        <div className="border-t border-line-soft pt-3">
          <p className="text-xs font-medium text-faint mb-1">Recent, tap to repeat</p>
          {recent.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setCategory(t.category);
                setAmount(String(t.amount));
                setCurrency(t.currency);
                setNote(t.note ?? '');
              }}
              className="flex w-full justify-between rounded-lg px-2 py-1.5 text-sm text-ink-2 hover:bg-surface-hover"
            >
              <span>{t.category}</span>
              <span>{formatPreciseCurrency(t.amount, t.currency)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TransferForm({ onDone }: { onDone: () => void }) {
  const user = useAuthStore((s) => s.user);
  const assets = useAssetsStore((s) => s.assets);
  const [fromId, setFromId] = useState(assets[0]?.id ?? '');
  const [toId, setToId] = useState(assets[1]?.id ?? assets[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const from = assets.find((a) => a.id === fromId);
  const to = assets.find((a) => a.id === toId);
  const value = Number(amount);
  const options = assets.map((a) => ({ value: a.id, label: `${a.name.toUpperCase()} · ${formatPreciseCurrency(a.value, a.currency ?? 'INR')}` }));

  if (assets.length < 2) {
    return (
      <p className="text-sm text-slate-500">
        Add at least two assets in Wealth before recording a transfer between them.
      </p>
    );
  }

  const submit = async () => {
    if (busy || !user) return;
    if (!from || !to) {
      toast.error('Pick both accounts.');
      return;
    }
    if (fromId === toId) {
      toast.error('Choose two different assets to transfer between.');
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      toast.error('Enter an amount greater than 0.');
      return;
    }
    // Otherwise the source would clamp to 0 while the destination still gained
    // the full amount — creating money out of nothing.
    if (value > from.value) {
      toast.error(`That's more than the balance in ${from.name}.`);
      return;
    }
    if ((from.currency ?? 'INR') !== (to.currency ?? 'INR')) {
      toast.error('Transfers between assets in different currencies aren\u2019t supported here.');
      return;
    }
    setBusy(true);
    try {
      const updatedFrom: Asset = { ...from, value: from.value - value, updatedAt: Date.now() };
      const updatedTo: Asset = { ...to, value: to.value + value, updatedAt: Date.now() };
      await upsertDoc(user, 'assets', updatedFrom);
      await upsertDoc(user, 'assets', updatedTo);
      onDone();
    } catch {
      toast.error('Could not complete the transfer. Please check your balances and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Field label="From" required>
        <CustomSelect
          value={fromId}
          onChange={setFromId}
          className={inputClass}
          options={options}
        />
      </Field>
      <div className="flex justify-center">
        <Chip onClick={() => { setFromId(toId); setToId(fromId); }}>⇅ Swap</Chip>
      </div>
      <Field label="To" required>
        <CustomSelect
          value={toId}
          onChange={setToId}
          className={inputClass}
          options={options}
        />
      </Field>
      <Field label="Amount" required>
        <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} placeholder="0" />
      </Field>
      {from && (
        <div className="flex flex-wrap gap-2">
          {[25, 50, 100].map((pct) => (
            <Chip key={pct} onClick={() => setAmount(String(Math.floor(from.value * pct) / 100))}>
              {pct === 100 ? 'All' : `${pct}%`}
            </Chip>
          ))}
        </div>
      )}
      {from && to && from.id !== to.id && value > 0 && (from.currency ?? 'INR') === (to.currency ?? 'INR') && (
        <div className="rounded-lg border border-line p-3 text-sm space-y-1">
          {value > from.value ? (
            <p className="text-negative">That's more than the balance in {from.name}.</p>
          ) : (
            [[from, from.value - value] as const, [to, to.value + value] as const].map(([a, after]) => (
              <div key={a.id} className="flex justify-between gap-3">
                <span className="text-muted">{a.name} after</span>
                <span className="font-medium text-ink">{formatPreciseCurrency(after, a.currency ?? 'INR')}</span>
              </div>
            ))
          )}
        </div>
      )}
      <button onClick={submit} disabled={busy} className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-60 disabled:cursor-not-allowed">
        {busy ? 'Recording…' : 'Record Transfer'}
      </button>
    </div>
  );
}

function SnapshotForm({ onDone }: { onDone: () => void }) {
  const user = useAuthStore((s) => s.user);
  const assets = useAssetsStore((s) => s.assets);
  const liabilities = useLiabilitiesStore((s) => s.liabilities);
  const snapshots = useSnapshotsStore((s) => s.snapshots);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  // Current values only — the same calculation as the Overview's Net worth card:
  // live prices applied, fully-sold holdings left out (snapshots are household-wide).
  const totalAssets = assets
    .filter((a) => !isFullySold(a))
    .reduce((s, a) => s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value, 0);
  const totalLiabilities = liabilities.reduce((s, l) => s + l.outstanding, 0);
  const netWorth = totalAssets - totalLiabilities;
  const breakdown = computeBreakdown(assets, livePrices, sipValues, liveGoldPricePerGram);

  const today = toIsoDate();
  // Reuse today's snapshot if one was already saved today, instead of
  // adding another point on the same date — two+ snapshots sharing a date
  // squash the Overview chart's x-axis (every tick reads the same day) and
  // draw a misleading near-vertical jump between them.
  const todaysSnapshot = snapshots.find((s) => s.date === today);
  const previous = snapshots.filter((s) => s.date < today).sort((a, b) => b.date.localeCompare(a.date))[0];

  const submit = async () => {
    if (!user) return;
    const snapshot: Snapshot = {
      id: todaysSnapshot?.id ?? crypto.randomUUID(),
      date: today,
      netWorth,
      totalAssets,
      totalLiabilities,
      breakdown,
    };
    await upsertDoc(user, 'snapshots', snapshot);
    onDone();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {todaysSnapshot
          ? "This updates today's snapshot with your current net worth."
          : "This saves today's net worth so you can track how it changes over time on your Overview chart."}
      </p>
      <div className="bg-slate-50 dark:bg-slate-700 rounded-lg p-4 text-sm space-y-1">
        <div className="flex justify-between">
          <span className="text-slate-500">Total Assets</span>
          <span className="font-medium text-ink">{formatPreciseCurrency(totalAssets)}</span>
        </div>
        {BREAKDOWN_GROUPS.filter((g) => breakdown[g.key]).map((g) => (
          <div key={g.key} className="flex justify-between pl-3 text-xs">
            <span className="text-slate-500">{g.label}</span>
            <span className="text-ink">{formatPreciseCurrency(breakdown[g.key])}</span>
          </div>
        ))}
        <div className="flex justify-between">
          <span className="text-slate-500">Total Liabilities</span>
          <span className="font-medium text-ink">{formatPreciseCurrency(totalLiabilities)}</span>
        </div>
        <div className="flex justify-between border-t border-slate-200 dark:border-slate-600 pt-1 mt-1">
          <span className="text-slate-500">Net Worth</span>
          <span className="font-semibold text-ink">{formatPreciseCurrency(netWorth)}</span>
        </div>
      </div>
      {previous && (
        <p className="text-sm text-muted">
          Change since {previous.date.split('-').reverse().join('/')}:{' '}
          <span className={netWorth >= previous.netWorth ? 'text-positive' : 'text-negative'}>
            {netWorth >= previous.netWorth ? '+' : '−'}{formatPreciseCurrency(Math.abs(netWorth - previous.netWorth))}
          </span>
        </p>
      )}
      <button onClick={submit} className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white">
        Save Snapshot
      </button>
    </div>
  );
}
