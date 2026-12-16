import { Check } from 'lucide-react';
import Modal from './Modal';
import { IPO_INVESTOR_TYPES } from '../utils/ipo';
import type { IpoCategory } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Highlights the current choice (when changing it from the details screen). */
  selected?: IpoCategory;
  onSelect: (c: IpoCategory) => void;
}

/** "Investor type" popup shown when Apply / Pre-apply is tapped in the IPO list. */
export default function IpoInvestorTypeModal({ open, onClose, selected, onSelect }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Investor type" widthClassName="max-w-sm">
      <ul className="-mx-1 divide-y divide-line">
        {IPO_INVESTOR_TYPES.map((t) => (
          <li key={t.key}>
            <button
              type="button"
              onClick={() => onSelect(t.key)}
              className="w-full flex items-center justify-between gap-3 px-1 py-4 text-left text-base text-ink hover:text-brand-600 transition-colors"
            >
              <span>{t.label}</span>
              {selected === t.key && <Check size={18} className="text-brand-600" />}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
