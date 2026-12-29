import { useState } from 'react';
import { Bell, BellRing, Clock, TrendingUp, Mail, ArrowRight } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useAlertsStore } from '../store/alertsStore';
import { useNotificationPreferencesStore } from '../store/notificationPreferencesStore';
import { enablePushNow, removePushSubscription } from '../hooks/usePushSubscription';

const ROWS = [
  { icon: Clock, title: 'Market open and close', text: 'Nifty, Sensex and Bank Nifty levels' },
  { icon: TrendingUp, title: 'Big price moves', text: 'When an index or your holding jumps or drops' },
  { icon: Mail, title: 'Weekly summary', text: 'Your portfolio by email every Saturday' },
];

function setWeeklyEmail(on: boolean) {
  const s = useNotificationPreferencesStore.getState();
  if (s.prefs.weeklyDigestEmail !== on) s.toggle('weeklyDigestEmail');
}

/** Intro question for new accounts: nothing is sent until the person picks here. */
export default function OnboardingAlertsStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const user = useAuthStore((s) => s.user);
  const guest = (user as { isAnonymous?: boolean } | null)?.isAnonymous === true;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const turnOn = async () => {
    if (!user || busy) return;
    setBusy(true);
    setWeeklyEmail(true);
    let error: string | null = null;
    if (guest) {
      // Guests have no account to push to: in-app alerts plus the browser permission only.
      useAlertsStore.getState().setEnabled(true);
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission();
    } else {
      // Never leave the person stuck here if the browser or network does not answer.
      error = await Promise.race([
        enablePushNow(user.uid),
        new Promise<string>((resolve) => setTimeout(() => resolve('This is taking too long. You can finish turning it on in Settings > Notifications.'), 20000)),
      ]);
    }
    setBusy(false);
    if (error) setProblem(error);
    else onDone();
  };

  const keepOff = () => {
    useAlertsStore.getState().setEnabled(false);
    setWeeklyEmail(false);
    if (user) void removePushSubscription(user.uid);
    onDone();
  };

  return (
    <div className="flex flex-col items-center text-center">
      <div className="w-16 h-16 rounded-full bg-primary-soft text-primary-ink flex items-center justify-center">
        <BellRing size={28} />
      </div>
      <h2 className="mt-5 font-luxury text-2xl font-semibold text-ink">Turn on notifications?</h2>
      <p className="mt-2 text-sm text-muted">Choose what works for you. Nothing is sent until you do.</p>

      <ul className="mt-5 w-full rounded-2xl border border-line divide-y divide-line-soft text-left">
        {ROWS.filter((r) => !guest || r.icon !== Mail).map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-ink">
              <Icon size={17} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">{title}</span>
              <span className="block text-xs text-muted">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      {problem && (
        <p role="alert" className="mt-4 w-full rounded-xl bg-negative-soft p-3 text-left text-xs text-negative">
          {problem}
        </p>
      )}

      {problem ? (
        <button type="button" onClick={onDone} className="mt-5 w-full h-12 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2">
          Continue <ArrowRight size={16} />
        </button>
      ) : (
        <>
          <button type="button" onClick={() => void turnOn()} disabled={busy} className="mt-5 w-full h-12 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
            <Bell size={16} /> {busy ? 'Turning on…' : 'Turn on'}
          </button>
          <button type="button" onClick={keepOff} disabled={busy} className="mt-2.5 w-full h-12 rounded-xl border border-line text-ink text-sm font-semibold hover:bg-surface-hover disabled:opacity-60">
            Keep off
          </button>
        </>
      )}

      <p className="mt-4 text-xs text-muted">Change this anytime in Settings &gt; Notifications.</p>
      <button type="button" onClick={onBack} disabled={busy} className="mt-2 -ml-3 h-11 px-3 rounded-lg self-start text-sm font-medium text-muted hover:text-ink hover:bg-surface-hover">
        ← Back
      </button>
    </div>
  );
}
