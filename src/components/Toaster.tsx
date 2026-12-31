import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Info, Trash2, X } from 'lucide-react';
import { useToastStore, type Toast, type ToastTone } from '../store/toastStore';
import { useBottomSlot } from '../store/bottomSlotStore';
import { useUiStore } from '../store/uiStore';
import { useSwipeDismiss } from '../hooks/useSwipeDismiss';

const TONE_CLASSES: Record<ToastTone, string> = {
  error: 'bg-red-600',
  success: 'bg-emerald-700',
  info: 'bg-[#171717] dark:bg-[#171717] dark:border dark:border-white/10',
};

const TONE_ICONS = {
  error: { Icon: CircleAlert, color: 'text-red-500' },
  success: { Icon: CircleCheck, color: 'text-emerald-400' },
  info: { Icon: Info, color: 'text-white' },
};

const RING_R = 13;
const RING_C = 2 * Math.PI * RING_R;

/** Circle that drains over `ms`, with the whole seconds left in the middle (4 → 3 → 2 → 1). */
function CountdownRing({ ms }: { ms: number }) {
  const [left, setLeft] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    const start = Date.now();
    const t = window.setInterval(() => setLeft(Math.max(1, Math.ceil((ms - (Date.now() - start)) / 1000))), 200);
    return () => window.clearInterval(t);
  }, [ms]);
  return (
    <span className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center text-[13px] font-semibold tabular-nums" aria-hidden>
      <svg viewBox="0 0 32 32" className="absolute inset-0 -rotate-90">
        <circle cx="16" cy="16" r={RING_R} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2.5" />
        <circle
          cx="16"
          cy="16"
          r={RING_R}
          fill="none"
          stroke="#7fd9a8"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={RING_C}
          style={{ animation: `toast-ring ${ms}ms linear forwards` }}
        />
      </svg>
      {left}
    </span>
  );
}

function SwipeToast({ id, tone, message, edge, action, lifetimeMs }: { id: number; tone: ToastTone; message: string; edge: 'up' | 'down'; action?: Toast['action']; lifetimeMs: number }) {
  const dismiss = useToastStore((s) => s.dismiss);
  const swipe = useSwipeDismiss(() => dismiss(id), edge);
  const base = `${swipe.flung ? '' : 'animate-backdrop-in'} select-none pointer-events-auto max-w-md w-full text-left text-sm font-medium text-white rounded-xl shadow-lg px-4 py-3 ${TONE_CLASSES[tone]}`;
  if (action?.pill) {
    // Rounded dark pill, like the "Amounts are hidden" notice: text, button, countdown.
    return (
      <div
        {...swipe.bind}
        style={swipe.style}
        className={`${swipe.flung ? '' : 'animate-backdrop-in'} select-none pointer-events-auto flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[#1B2420] py-1.5 pl-4 pr-1.5 text-sm font-medium text-white shadow-[0_8px_24px_rgba(20,30,25,0.28)]`}
      >
        <Trash2 size={17} aria-hidden />
        <span>{message}</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            action.onClick();
            dismiss(id);
          }}
          className="h-[34px] shrink-0 rounded-full bg-white px-4 text-sm font-bold text-[#17402B] active:scale-[0.97] transition"
        >
          {action.label}
        </button>
        <CountdownRing ms={lifetimeMs} />
      </div>
    );
  }
  if (action) {
    // Message + action button side by side; the whole bar still swipes away.
    return (
      <div {...swipe.bind} style={swipe.style} className={`${base} flex items-center justify-between gap-3`}>
        <span className="min-w-0 flex-1">{message}</span>
        <CountdownRing ms={lifetimeMs} />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            action.onClick();
            dismiss(id);
          }}
          className="shrink-0 rounded-md px-1 py-0.5 text-[13px] font-semibold uppercase tracking-wide text-[#7fd9a8] hover:text-white"
        >
          {action.label}
        </button>
      </div>
    );
  }
  // Plain notices use the same box as the "Low network connection" banner.
  // A message may carry a title and a detail line, separated by a newline.
  const { Icon, color } = TONE_ICONS[tone];
  const [title, ...rest] = message.split('\n');
  return (
    <div
      {...swipe.bind}
      style={swipe.style}
      onClick={() => { if (!swipe.wasDragged()) dismiss(id); }}
      className={`${swipe.flung ? '' : 'animate-dialog-in'} select-none pointer-events-auto w-full max-w-md flex items-center gap-3.5 rounded-2xl px-4 py-3 bg-[#1b1d23] text-white border border-white/5 shadow-lg`}
    >
      <Icon size={26} className={`shrink-0 ${color}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight break-words">{title}</p>
        {rest.length > 0 && <p className="text-xs text-slate-400 mt-0.5">{rest.join(' ')}</p>}
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          dismiss(id);
        }}
        aria-label="Dismiss"
        className="tap-scale shrink-0 h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white transition-colors"
      >
        <X size={18} />
      </button>
    </div>
  );
}

/** A bottom toast waits for its turn in the shared bottom slot, so it never
 *  overlaps another bottom notice. Its timer only starts once it is showing. */
function BottomToast({ t }: { t: Toast }) {
  const dismiss = useToastStore((s) => s.dismiss);
  const active = useBottomSlot(`toast-${t.id}`, true);
  // The Notifications page hides the nav bar, so no room is left for it there.
  const navHidden = useUiStore((s) => s.notificationsOpen);
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => dismiss(t.id), t.lifetimeMs);
    return () => window.clearTimeout(timer);
  }, [active, dismiss, t.id, t.lifetimeMs]);
  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-toast-root
      className={`fixed left-0 right-0 z-[71] flex flex-col items-center gap-2 px-4 pointer-events-none md:bottom-4 ${
        navHidden ? 'bottom-[calc(env(safe-area-inset-bottom)_+_16px)]' : 'bottom-[calc(80px_+_env(safe-area-inset-bottom)_+_12px)]'
      }`}
    >
      <SwipeToast id={t.id} tone={t.tone} message={t.message} edge="down" action={t.action} lifetimeMs={t.lifetimeMs} />
    </div>
  );
}

/** Renders active toasts. Top ones sit clear of the notch; bottom ones sit
 *  above the nav bar (and above the network banner while that is showing).
 *  Tap one, or swipe it away, to dismiss it. */
export default function Toaster() {
  const toasts = useToastStore((s) => s.toasts);

  if (toasts.length === 0) return null;
  const top = toasts.filter((t) => t.placement === 'top');
  const bottom = toasts.filter((t) => t.placement === 'bottom');

  return (
    <>
      <style>{`@keyframes toast-ring{from{stroke-dashoffset:0}to{stroke-dashoffset:${RING_C}}}`}</style>
      {top.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          data-toast-root
          className="fixed left-0 right-0 z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none"
          style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
        >
          {top.map((t) => (
            <SwipeToast key={t.id} id={t.id} tone={t.tone} message={t.message} edge="up" action={t.action} lifetimeMs={t.lifetimeMs} />
          ))}
        </div>
      )}
      {bottom.map((t) => (
        <BottomToast key={t.id} t={t} />
      ))}
    </>
  );
}
