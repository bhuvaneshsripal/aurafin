import { Lock } from 'lucide-react';
import { useAppLockStore } from '../store/appLockStore';
import { cn } from './ui/cn';

/**
 * One-tap "lock the app now" button. Only rendered once an App Lock PIN is
 * set (Settings → App Lock); tapping it brings the PIN screen straight back.
 */
export default function LockButton({ className }: { className?: string }) {
  const enabled = useAppLockStore((s) => s.enabled);
  const lockNow = useAppLockStore((s) => s.lockNow);
  if (!enabled) return null;
  return (
    <button
      type="button"
      onClick={lockNow}
      title="Lock app"
      aria-label="Lock app"
      className={cn(
        'tap-scale inline-flex items-center justify-center shrink-0 h-8 w-8 rounded-lg text-muted hover:bg-surface-hover hover:text-ink transition-colors',
        className
      )}
    >
      <Lock size={17} strokeWidth={1.9} />
    </button>
  );
}
