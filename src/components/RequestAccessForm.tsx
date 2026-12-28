import { useEffect, useState } from 'react';
import { Check, Loader2, Mail, MessageSquare, Phone, User } from 'lucide-react';
import { openSupportMail } from '../config/support';
import { loadDraft, markSent, saveDraft } from '../utils/accessRequestStore';

type Field = 'name' | 'phone' | 'email' | 'purpose';

const FIELDS: { key: Field; label: string; required?: boolean; type?: string; autoComplete?: string; max: number; hint: string; icon: typeof User }[] = [
  { key: 'name', label: 'Name', required: true, autoComplete: 'name', max: 80, hint: 'Your full name', icon: User },
  { key: 'email', label: 'Email', required: true, type: 'email', autoComplete: 'email', max: 160, hint: 'you@example.com', icon: Mail },
  { key: 'phone', label: 'Phone number', required: true, type: 'tel', autoComplete: 'tel', max: 20, hint: '+91 98765 43210', icon: Phone },
  { key: 'purpose', label: 'Anything else? (optional)', max: 500, hint: 'Tell us a little more', icon: MessageSquare },
];

const REASONS = ['Track investments', 'Budget and expenses', 'Net worth', 'Just exploring'];

/** For visitors without the access password: sends their details to the owner, who emails the password. */
export default function RequestAccessForm({ onBack }: { onBack: () => void }) {
  const [draft] = useState(loadDraft);
  const [values, setValues] = useState<Record<Field, string>>({ name: draft.name, phone: draft.phone, email: draft.email, purpose: draft.purpose });
  const [reasons, setReasons] = useState<string[]>(draft.reasons);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [reasonError, setReasonError] = useState('');
  const [website, setWebsite] = useState(''); // hidden trap for bots
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [sent, setSent] = useState(false);

  // Keep what has been typed, so closing the popup by mistake loses nothing.
  useEffect(() => {
    if (!sent) saveDraft({ ...values, reasons });
  }, [values, reasons, sent]);

  // The ticked reasons and the typed note travel together as "purpose".
  const purposeText = () => [reasons.join(', '), values.purpose.trim()].filter(Boolean).join('\n');
  const toggleReason = (r: string) => {
    setReasons((list) => (list.includes(r) ? list.filter((x) => x !== r) : [...list, r]));
    setReasonError('');
  };

  const submit = async () => {
    if (busy) return;
    const name = values.name.trim();
    const email = values.email.trim();
    const phone = values.phone.trim();
    const next: Partial<Record<Field, string>> = {};
    if (!name) next.name = 'Enter your name';
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = email ? 'Enter a valid email' : 'Enter your email';
    if (!/^\+?[\d\s()-]{7,20}$/.test(phone) || phone.replace(/\D/g, '').length < 7)
      next.phone = phone ? 'Enter a valid phone number' : 'Enter your phone number';
    setErrors(next);
    setFailed('');
    const noReason = reasons.length === 0;
    setReasonError(noReason ? 'Pick at least one reason' : '');
    if (Object.keys(next).length || noReason) return;

    setBusy(true);
    try {
      const res = await fetch('/api/push/test?access=1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, phone, purpose: purposeText(), reasons, website }),
      });
      const data = await res.json().catch(() => null);
      if (data?.ok) {
        markSent(email);
        setSent(true);
      } else setFailed(data?.error ?? `Could not send your request. Please try again. (error ${res.status})`);
    } catch {
      setFailed('No connection. Please check your internet and try again.');
    } finally {
      setBusy(false);
    }
  };

  const emailInstead = () =>
    openSupportMail(
      'Aurafin access request',
      `Name: ${values.name}\nPhone: ${values.phone}\nEmail: ${values.email}\nPurpose: ${purposeText()}`
    );

  if (sent) {
    return (
      <div className="login-modal-body access-ui text-center">
        <span className="access-tick" aria-hidden="true">
          <Check size={30} strokeWidth={3} />
        </span>
        <p role="status" className="text-ink font-semibold mt-3">Request sent</p>
        <ol className="access-steps">
          <li>We read your request.</li>
          <li>
            We email the password to <strong className="break-all">{values.email.trim()}</strong>.
          </li>
          <li>Come back and enter it. Check spam if you don’t see the email.</li>
        </ol>
        <button type="button" onClick={onBack} className="btn-press login-btn bg-brand-600 hover:bg-brand-700 text-white font-medium">
          I have the password
        </button>
      </div>
    );
  }

  return (
    <div className="login-modal-body access-ui">
      <p className="access-intro text-ink-2 text-[0.875em] mb-[1em]">Share your details and we will email you the password.</p>
      <form
        className="login-fields"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {FIELDS.map((f) => {
          const Icon = f.icon;
          const shared = {
            id: `request-${f.key}`,
            placeholder: f.hint,
            value: values[f.key],
            maxLength: f.max,
            required: f.required,
            'aria-invalid': !!errors[f.key],
            className: 'lf-input',
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              setValues((v) => ({ ...v, [f.key]: e.target.value }));
              if (errors[f.key]) setErrors((x) => ({ ...x, [f.key]: undefined }));
            },
          };
          return (
            <div key={f.key} className={`lf has-icon access-${f.key}${errors[f.key] ? ' lf-err' : ''}`}>
              {f.key === 'purpose' && (
                <div className="access-chips" role="group" aria-label="Why do you need it? Required, pick at least one">
                  <span>
                    Why do you need it?<b className="access-req" aria-hidden="true"> *</b>
                  </span>
                  {REASONS.map((r) => (
                    <button key={r} type="button" aria-pressed={reasons.includes(r)} onClick={() => toggleReason(r)} className="access-chip">
                      {reasons.includes(r) && <Check size={13} aria-hidden="true" />}
                      {r}
                    </button>
                  ))}
                  {reasonError && <p className="lf-msg w-full" role="alert">{reasonError}</p>}
                </div>
              )}
              <label htmlFor={shared.id} className="access-label">
                {f.label}
                {f.required && <b className="access-req" aria-hidden="true"> *</b>}
              </label>
              <div className="access-field">
              <Icon size={17} aria-hidden="true" className="access-icon" />
              {f.key === 'purpose' ? (
                <textarea {...shared} rows={2} />
              ) : (
                <input {...shared} type={f.type ?? 'text'} autoComplete={f.autoComplete} />
              )}
              </div>
              {errors[f.key] && <p className="lf-msg" role="alert">{errors[f.key]}</p>}
              {f.key === 'purpose' && <p className="access-count">{values.purpose.length} / {f.max}</p>}
            </div>
          );
        })}
        <input
          type="text"
          name="website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
        {failed && (
          <p role="alert" className="text-[0.875em] text-red-500">
            {failed}{' '}
            <button type="button" onClick={emailInstead} className="underline font-medium">
              Email us instead
            </button>
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="btn-press login-btn flex items-center justify-center gap-[0.6em] bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-medium disabled:opacity-60"
        >
          {busy && <Loader2 className="login-icon animate-spin" aria-hidden="true" />}
          {busy ? 'Sending…' : 'Send request'}
        </button>
        <p className="access-foot">
          Have the password?{' '}
          <button type="button" onClick={onBack} className="text-primary-ink hover:underline font-medium">
            Enter it
          </button>
        </p>
      </form>
    </div>
  );
}
