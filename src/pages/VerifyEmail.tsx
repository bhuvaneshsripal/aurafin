import { useCallback, useEffect, useState } from 'react';
import { MailCheck } from 'lucide-react';
import { auth } from '../firebase/config';
import { useAuthStore } from '../store/authStore';
import { hideBootShell } from '../utils/bootShell';
import { sendVerificationMail } from '../utils/verifyMail';

/** Shown to a new email/password account until the link sent to that address has been opened. */
export default function VerifyEmail() {
  const email = useAuthStore((s) => s.user?.email);
  const logout = useAuthStore((s) => s.logout);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => hideBootShell(), []);
  useEffect(() => {
    if (!wait) return;
    const t = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  /** `quiet`: the automatic check on return, which says nothing if the link is still unopened. */
  const check = useCallback(async (quiet: boolean) => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      await user.reload();
      if (user.emailVerified) {
        await user.getIdToken(true);
        window.location.reload();
      } else if (!quiet) {
        setMessage({ ok: false, text: 'Not verified yet. Open the link in the email, then try again.' });
      }
    } catch {
      if (!quiet) setMessage({ ok: false, text: 'Could not check. Please check your internet connection.' });
    }
  }, []);

  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === 'visible') void check(true); };
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [check]);

  const resend = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setBusy(true);
    try {
      await sendVerificationMail(user);
      setMessage({ ok: true, text: 'Sent again. Check your inbox and spam folder.' });
      setWait(60);
    } catch {
      setMessage({ ok: false, text: 'Could not send right now. Please wait a minute and try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-page px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft text-primary-ink">
          <MailCheck size={28} />
        </span>
        <h1 className="mt-4 text-2xl font-semibold text-ink">Verify your email</h1>
        <p className="mt-2 text-sm text-muted break-words">
          We sent a link to <strong className="text-ink">{email}</strong>. Open it to confirm this email is yours.
        </p>
        {message && (
          <p role="status" className={`mt-4 text-sm ${message.ok ? 'text-positive' : 'text-negative'}`}>{message.text}</p>
        )}
        <button type="button" onClick={() => void check(false)} className="mt-5 h-12 w-full rounded-xl bg-brand-600 hover:bg-brand-700 text-sm font-semibold text-white">
          I have verified
        </button>
        <button type="button" onClick={() => void resend()} disabled={busy || wait > 0} className="mt-2.5 h-12 w-full rounded-xl border border-line text-sm font-semibold text-ink hover:bg-surface-hover disabled:opacity-60">
          {wait > 0 ? `Send again in ${wait}s` : 'Send the link again'}
        </button>
        <button type="button" onClick={() => void logout()} className="mt-3 h-11 px-3 text-sm font-medium text-muted hover:text-ink">
          Use a different email
        </button>
      </div>
    </div>
  );
}
