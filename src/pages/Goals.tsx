import { useState } from 'react';
import { Plus, Trash2, Pencil, Scale } from 'lucide-react';
import { useGoalsStore } from '../store/goalsStore';
import { useAuthStore } from '../store/authStore';
import { useAssetsStore } from '../store/assetsStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { upsertDoc, removeDoc } from '../hooks/useFirestoreSync';
import { toast } from '../store/toastStore';
import Modal from '../components/Modal';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import type { Goal } from '../types';
import { formatCurrency, hideNumber } from '../utils/privateFormat';
import CurrencySelect from '../components/CurrencySelect';
import { resolveAssetValues } from '../utils/assetValues';
import { isFullySold } from '../utils/investmentPnl';
import { inputClasses, RequiredMark } from '../components/ui';

export default function Goals() {
  const goals = useGoalsStore((s) => s.goals);
  const user = useAuthStore((s) => s.user);
  const assets = useAssetsStore((s) => s.assets);
  const liabilities = useLiabilitiesStore((s) => s.liabilities);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Goal | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Same calc Dashboard uses for the headline Net Worth figure — kept in
  // sync here so a goal linked to Net Worth always shows the live number,
  // not whatever was typed in when the goal was created.
  const totalAssets = assets.filter((a) => !isFullySold(a)).reduce(
    (s, a) => s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value,
    0
  );
  const totalLiabilities = liabilities.reduce((s, l) => s + l.outstanding, 0);
  const netWorth = totalAssets - totalLiabilities;

  const handleDelete = async (id: string) => {
    if (!user) return;
    await removeDoc(user, 'goals', id);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const removed = pendingDelete;
      await handleDelete(removed.id);
      toast.undo('Goal deleted', () => {
        if (user) void upsertDoc(user, 'goals', removed);
      });
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSave = async (goal: Goal) => {
    if (!user) return;
    await upsertDoc(user, 'goals', goal);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Goals</h1>
          <p className="text-slate-500 text-sm mt-1">{goals.length} active goals</p>
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors bg-brand-600 hover:bg-brand-700 text-white"
        >
          <Plus size={16} /> Add Goal
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {goals.map((g) => {
          const currentAmount = g.linkedToNetWorth ? netWorth : g.currentAmount;
          const pct =
            g.targetAmount > 0 ? Math.min(100, Math.max(0, Math.round((currentAmount / g.targetAmount) * 100))) : 0;
          return (
            <div key={g.id} className="bg-surface rounded-2xl border border-line p-5 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-semibold text-ink truncate">{g.name}</h3>
                  {g.linkedToNetWorth && (
                    <span className="flex items-center gap-1 shrink-0 text-xs font-medium bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded-full">
                      <Scale size={10} /> Net Worth
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      setEditing(g);
                      setModalOpen(true);
                    }}
                    className="text-slate-600 hover:text-brand-600"
                  >
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => setPendingDelete(g)} className="text-red-500 hover:text-red-600">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-2">
                <div className="h-full bg-brand-600 rounded-full" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {formatCurrency(currentAmount, g.currency)} {g.linkedToNetWorth ? '(net worth)' : 'saved'}
                </span>
                <span>{hideNumber(`${pct}%`)} of {formatCurrency(g.targetAmount, g.currency)}</span>
              </div>
            </div>
          );
        })}
        {goals.length === 0 && (
          <div className="col-span-full bg-surface rounded-2xl border border-line p-10 text-center text-slate-600">
            No goals yet. Set a retirement corpus, emergency fund, or education target.
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Goal' : 'Add Goal'}>
        <GoalForm initial={editing} onSave={handleSave} />
      </Modal>

      <ConfirmDeleteModal
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        busy={deleting}
        title="Delete this goal?"
        description={<>This will permanently delete <strong>{pendingDelete?.name}</strong>. This can't be undone.</>}
      />
    </div>
  );
}

function GoalForm({ initial, onSave }: { initial: Goal | null; onSave: (g: Goal) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [targetAmount, setTargetAmount] = useState(initial?.targetAmount?.toString() ?? '');
  const [currentAmount, setCurrentAmount] = useState(initial?.currentAmount?.toString() ?? '0');
  const [currency, setCurrency] = useState(initial?.currency ?? 'INR');
  const [linkedToNetWorth, setLinkedToNetWorth] = useState(initial?.linkedToNetWorth ?? false);

  const submit = () => {
    if (!name || !targetAmount) return;
    onSave({
      id: initial?.id ?? crypto.randomUUID(),
      name,
      targetAmount: Number(targetAmount),
      currentAmount: Number(currentAmount || 0),
      currency,
      linkedToNetWorth,
    });
  };

  return (
    <div className="space-y-4">
      <Field label="Goal Name" required>
        <input value={name} onChange={(e) => setName(e.target.value.toUpperCase())} className={`${inputClass}`} placeholder="e.g. Retirement Corpus" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target Amount" required>
          <input
            type="number"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            className={inputClass}
            placeholder="0"
          />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} className={inputClass} />
        </Field>
      </div>

      <label className="flex items-start gap-3 border border-line rounded-lg px-3 py-3 cursor-pointer">
        <input
          type="checkbox"
          checked={linkedToNetWorth}
          onChange={(e) => setLinkedToNetWorth(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-brand-600"
        />
        <span>
          <span className="block text-sm font-medium text-ink-2">Track automatically with Net Worth</span>
          <span className="block text-xs text-slate-600 mt-0.5">
            Progress will use your live Net Worth (total assets − total liabilities) from the Dashboard
            instead of a number you enter manually.
          </span>
        </span>
      </label>

      <Field label={linkedToNetWorth ? 'Current Progress (auto — from Net Worth)' : 'Current Progress'}>
        <input
          type="number"
          value={currentAmount}
          onChange={(e) => setCurrentAmount(e.target.value)}
          className={inputClass}
          placeholder="0"
          disabled={linkedToNetWorth}
        />
      </Field>

      <button onClick={submit} className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white">
        Save Goal
      </button>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-500 mb-1 block">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
    </label>
  );
}

const inputClass = inputClasses;
