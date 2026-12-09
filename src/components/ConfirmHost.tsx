import { useConfirmStore } from '../store/confirmStore';
import ConfirmDeleteModal from './ConfirmDeleteModal';

/** Renders the dialog behind `confirmAction()`. Mounted once in App. */
export default function ConfirmHost() {
  const open = useConfirmStore((s) => s.open);
  const options = useConfirmStore((s) => s.options);
  const settle = useConfirmStore((s) => s.settle);
  return (
    <ConfirmDeleteModal
      open={open}
      onClose={() => settle(false)}
      onConfirm={() => settle(true)}
      title={options.title ?? 'Delete this?'}
      description={options.description ?? "This can't be undone."}
      confirmLabel={options.confirmLabel ?? 'Delete'}
      tone={options.tone ?? 'destructive'}
    />
  );
}
