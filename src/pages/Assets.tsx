import { useState } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { useAssetsStore } from '../store/assetsStore';
import { useAuthStore } from '../store/authStore';
import { upsertDoc, removeDoc } from '../hooks/useFirestoreSync';
import { toast } from '../store/toastStore';
import Modal from '../components/Modal';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import type { Asset, AssetClass } from '../types';
import { ASSET_CLASS_LABELS } from '../utils/currency';
import { formatCurrency } from '../utils/privateFormat';
import { withDefaultKnown } from '../utils/holdingKnown';
import CurrencySelect from '../components/CurrencySelect';
import CustomSelect from '../components/CustomSelect';
import { inputClasses, RequiredMark } from '../components/ui';

const ASSET_CLASSES = Object.keys(ASSET_CLASS_LABELS) as AssetClass[];

export default function Assets() {
  const assets = useAssetsStore((s) => s.assets);
  const user = useAuthStore((s) => s.user);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Asset | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openNew = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (asset: Asset) => {
    setEditing(asset);
    setModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    await removeDoc(user, 'assets', id);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const removed = pendingDelete;
      await handleDelete(removed.id);
      toast.undo('Asset deleted', () => {
        if (user) void upsertDoc(user, 'assets', removed);
      });
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSave = async (asset: Asset) => {
    if (!user) return;
    await upsertDoc(user, 'assets', withDefaultKnown(asset));
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Assets</h1>
          <p className="text-slate-500 text-sm mt-1">
            {assets.length} tracked · {formatCurrency(assets.reduce((s, a) => s + a.value, 0))} total
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors bg-brand-600 hover:bg-brand-700 text-white"
        >
          <Plus size={16} /> Add Asset
        </button>
      </div>

      <div className="bg-surface rounded-2xl border border-line overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Class</th>
              <th className="px-4 py-3 font-medium">Value</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {assets.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3 font-medium text-ink">{a.name}</td>
                <td className="px-4 py-3 text-slate-500">{ASSET_CLASS_LABELS[a.assetClass]}</td>
                <td className="px-4 py-3 text-ink">{formatCurrency(a.value, a.currency)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2 justify-end">
                    <button onClick={() => openEdit(a)} className="text-slate-600 hover:text-brand-600">
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => setPendingDelete(a)} className="text-red-500 hover:text-red-600">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {assets.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-slate-600">
                  No assets yet. Add your first one to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Asset' : 'Add Asset'}>
        <AssetForm initial={editing} onSave={handleSave} />
      </Modal>

      <ConfirmDeleteModal
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        busy={deleting}
        title="Delete this asset?"
        description={<>This will permanently delete <strong>{pendingDelete?.name}</strong>. This can't be undone.</>}
      />
    </div>
  );
}

function AssetForm({ initial, onSave }: { initial: Asset | null; onSave: (a: Asset) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [assetClass, setAssetClass] = useState<AssetClass>(initial?.assetClass ?? 'stock');
  const [value, setValue] = useState(initial?.value?.toString() ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'INR');

  const submit = () => {
    if (!name || !value) return;
    onSave({
      id: initial?.id ?? crypto.randomUUID(),
      name,
      assetClass,
      value: Number(value),
      currency,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="space-y-4">
      <Field label="Name" required>
        <input value={name} onChange={(e) => setName(e.target.value.toUpperCase())} className={`${inputClass}`} placeholder="e.g. HDFC Flexicap SIP" />
      </Field>
      <Field label="Asset Class">
        <CustomSelect
          value={assetClass}
          onChange={(v) => setAssetClass(v as AssetClass)}
          className={inputClass}
          options={ASSET_CLASSES.map((c) => ({ value: c, label: ASSET_CLASS_LABELS[c] }))}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Value" required>
          <input
            type="number"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={inputClass}
            placeholder="0"
          />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} className={`${inputClass} appearance-none`} />
        </Field>
      </div>
      <button onClick={submit} className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white">
        Save Asset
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

// Shared box styling for every field in the form — a fixed height, border,
// radius and padding — so text inputs and dropdowns line up and look like
// one consistent set of boxes instead of mismatched sizes.
const inputClass = inputClasses;
