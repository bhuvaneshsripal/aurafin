import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, MailCheck } from 'lucide-react';
import Modal from './Modal';
import RequestAccessForm from './RequestAccessForm';
import './accessModal.css';
import { recentRequest } from '../utils/accessRequestStore';
import { checkAccessPassword } from '../config/accessGate';
import { CONTACT_URL, openContactLink, openSupportMail } from '../config/support';

interface AccessPasswordModalProps {
  open: boolean;
  onClose: () => void;
  /** Called once the correct password has been entered. */
  onUnlock: () => void;
  /** When true, "Contact us" (LinkedIn) and "Support" (email) links are shown below Continue, for people who don't have the password. */
  contactOnly?: boolean;
}

export { CONTACT_URL };

/** Asks for the access password before login, sign-up or the demo. */
export default function AccessPasswordModal({ open, onClose, onUnlock, contactOnly = false }: AccessPasswordModalProps) {
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  // True while the "I don't have the password" form is showing.
  const [requesting, setRequesting] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  // Set when this browser already asked for the password in the last 7 days.
  const pending = open && !requesting ? recentRequest() : null;

  const shake = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    fieldRef.current?.animate(
      [0, -8, 8, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 350 }
    );
  };

  // Start clean every time the dialog is opened.
  useEffect(() => {
    if (open) {
      setValue('');
      setShow(false);
      setError('');
      setRequesting(false);
    }
  }, [open]);

  const submit = () => {
    if (!value.trim()) {
      setError('Enter the password');
      shake();
      return;
    }
    if (!checkAccessPassword(value)) {
      setError('Incorrect password. Please try again.');
      shake();
      return;
    }
    onUnlock();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!requesting}
      widthClassName="max-w-[25rem]"
      title={
        <span className="flex items-center gap-2.5">
          <img src="/logo-icon.png" alt="" className="h-8 w-8" />
          <span className="font-brand text-[1.25rem]">{requesting ? 'Request access' : 'Enter password'}</span>
        </span>
      }
    >
      {requesting ? (
        <RequestAccessForm onBack={() => setRequesting(false)} />
      ) : (
      <div className="login-modal-body access-ui">
        <p className="text-ink-2 text-[0.875em] mb-[1em]">{contactOnly ? 'Sign-up needs an access password. Enter it below, or request access.' : 'Enter the access password to continue.'}</p>
        {pending && (
          <p className="access-note">
            <MailCheck size={18} aria-hidden="true" />
            <span>
              You asked for access on {new Date(pending.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. Watch{' '}
              <strong className="break-all">{pending.email}</strong> for the password.
            </span>
          </p>
        )}
        <form
          className="login-fields"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div ref={fieldRef} className={`lf has-icon${error ? ' lf-err' : ''}`}>
            <div className="access-field">
            <Lock size={17} aria-hidden="true" className="access-icon" />
            <input
              id="access-password"
              type={show ? 'text' : 'password'}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder=" "
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError('');
              }}
              aria-invalid={!!error}
              className="lf-input has-eye"
            />
            <label htmlFor="access-password" className="lf-label">Password</label>
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              tabIndex={-1}
              aria-label={show ? 'Hide password' : 'Show password'}
              className="lf-eye"
            >
              {show ? <EyeOff size="1.125em" /> : <Eye size="1.125em" />}
            </button>
            </div>
            {error && (
              <p className="lf-msg" role="alert">
                {error}
              </p>
            )}
          </div>
          <button
            type="submit"
            className="btn-press login-btn bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-medium"
          >
            Continue
          </button>
          <p className="access-foot">
            Don’t have the password?{' '}
            <button type="button" onClick={() => setRequesting(true)} className="text-primary-ink hover:underline font-medium">
              Request access
            </button>
          </p>
          {contactOnly && (
            <p className="text-center text-xs text-muted mt-1">
              <button
                type="button"
                onClick={() => { onClose(); openContactLink(); }}
                className="text-primary-ink hover:underline font-medium"
              >
                Contact us
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => { onClose(); openSupportMail('Aurafin support'); }}
                className="text-primary-ink hover:underline font-medium"
              >
                Support
              </button>
            </p>
          )}
        </form>
      </div>
      )}
    </Modal>
  );
}
