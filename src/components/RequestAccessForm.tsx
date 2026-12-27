import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { openSupportMail } from '../config/support';

type Field = 'name' | 'phone' | 'email' | 'purpose';

const FIELDS: { key: Field; label: string; required?: boolean; type?: string; autoComplete?: string; max: number }[] = [
  { key: 'name', label: 'Name', required: true, autoComplete: 'name', max: 80 },
  { key: 'phone', label: 'Phone number (optional)', type: 'tel', autoComplete: 'tel', max: 20 },
  { key: 'email', label: 'Email', required: true, type: 'email', autoComplete: 'email', max: 160 },
  { key: 'purpose', label: 'Why do you need this app? (optional)', max: 1000 },
];

/** For visitors without the access password: sends their details to the owner, who emails the password. */
export default function RequestAccessForm({ onBack }: { onBack: () => void }) {
  const [values, setValues] = useState<Record<Field, string>>({ name: '', phone: '', email: '', purpose: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [website, setWebsite] = useState(''); // hidden trap for bots
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (busy) return;
    const name = values.name.trim();
    const email = values.email.trim();
    const phone = values.phone.trim();
    const next: Partial<Record<Field, string>> = {};
    if (!name) next.name = 'Enter your name';
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = email ? 'Enter a valid email' : 'Enter your email';
    if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) next.phone = 'Enter a valid phone number';
    setErrors(next);
    setFailed('');
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const res = await fetch('/api/push/test?access=1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, phone, purpose: values.purpose.trim(), website }),
      });
      const data = await res.json().catch(() => null);
      if (data?.ok) setSent(true);
      else setFailed(data?.error ?? `Could not send your request. Please try again. (error ${res.status})`);
    } catch {
      setFailed('No connection. Please check your internet and try again.');
    } finally {
      setBusy(false);
    }
  };

  const emailInstead = () =>
    openSupportMail(
      'Aurafin access request',
      `Name: ${values.name}\nPhone: ${values.phone}\nEmail: ${values.email}\nPurpose: ${values.purpose}`
    );

  if (sent) {
    return (
      <div className="login-modal-body">
        <p role="status" className="text-ink-2 text-[0.875em] mb-[1em]">
          Request sent. The password will be emailed to <strong className="break-all">{values.email.trim()}</strong>. Check your spam folder too.
        </p>
        <button type="button" onClick={onBack} className="btn-press login-btn bg-brand-600 hover:bg-brand-700 text-white font-medium">
          I have the password
        </button>
      </div>
    );
  }

  return (
    <div className="login-modal-body">
      <p className="text-ink-2 text-[0.875em] mb-[1em]">Share your details and we will email you the password.</p>
      <form
        className="login-fields"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {FIELDS.map((f) => {
          const shared = {
            id: `request-${f.key}`,
            placeholder: ' ',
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
            <div key={f.key} className={`lf${errors[f.key] ? ' lf-err' : ''}`}>
              {f.key === 'purpose' ? (
                <textarea {...shared} rows={3} />
              ) : (
                <input {...shared} type={f.type ?? 'text'} autoComplete={f.autoComplete} />
              )}
              <label htmlFor={shared.id} className="lf-label">
                {f.label}
                {f.required && <span className="lf-star" aria-hidden="true">*</span>}
              </label>
              {f.required && <span className="lf-req" aria-hidden="true">*</span>}
              {errors[f.key] && <p className="lf-msg" role="alert">{errors[f.key]}</p>}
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
        <p className="text-center text-xs text-muted">
          We use these details only to reply to you.{' '}
          <button type="button" onClick={onBack} className="text-primary-ink hover:underline font-medium">
            Back to password
          </button>
        </p>
      </form>
    </div>
  );
}
