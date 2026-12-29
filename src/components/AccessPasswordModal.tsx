import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, MailCheck } from 'lucide-react';
import Modal from './Modal';
import RequestAccessForm from './RequestAccessForm';
import './accessModal.css';
import { recentRequest } from '../utils/accessRequestStore';
import { checkAccessPassword } from '../config/accessGate';
import { CONTACT_URL } from '../config/support';

interface AccessPasswordModalProps {
  open: boolean;
  onClose: () => void;
  /** Called once the correct password has been entered. */
  onUnlock: () => void;
  /** When true, the text explains that sign-up needs an access password, which is sent by email on request. */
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
  const [busy, setBusy] = useState(false);
  // Goes up each time the dialog opens or closes, so a late server reply for a closed dialog is ignored.
  const attempt = useRef(0);
  // A type="password" box makes browsers offer to save it. A text box drawn as dots does not;
  // browsers that can't draw dots that way fall back to a password box.
  const [canMask] = useState(() => CSS.supports('-webkit-text-security', 'disc'));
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
    attempt.current++;
    setBusy(false);
    // Never keep what was typed once the dialog is closed.
    setValue('');
    if (open) {
      setShow(false);
      setError('');
      setRequesting(false);
    }
  }, [open]);

  const submit = async () => {
    if (busy) return;
    if (!value.trim()) {
      setError('Enter the password');
      shake();
      return;
    }
    const mine = ++attempt.current;
    setBusy(true);
    const result = await checkAccessPassword(value);
    if (mine !== attempt.current) return;
    setBusy(false);
    setValue('');
    if (!result.ok) {
      setError(result.error ?? 'Incorrect password. Please try again.');
      shake();
      return;
    }
    onUnlock();
  };

  // "Try demo" (not sign-up) is a full cream screen (like the sign-up page) with the preview video beside the password box.
  const demo = !contactOnly && !requesting;

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropClassName={demo ? 'access-sandal' : undefined}
      backdropContent={
        demo ? (
          <button
            type="button"
            className="access-back"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          >
            <ArrowLeft size={18} aria-hidden="true" /> Back
          </button>
        ) : undefined
      }
      widthClassName={`max-w-[25rem] ${demo ? 'access-demo' : `access-modal${requesting ? ' access-modal-request' : ''}`}`}
      footer={
        demo ? (
          <div className="access-stage">
            <video
              className="access-video"
              src="/demo/aurafin-demo.mp4"
              poster="/demo/aurafin-demo.jpg"
              autoPlay
              muted
              loop
              playsInline
              disablePictureInPicture
              tabIndex={-1}
              aria-label="Aurafin app preview with sample data"
            />
          </div>
        ) : undefined
      }
      title={
        <span className="flex items-center gap-2.5">
          <img src="/logo-icon.png" alt="" className="h-8 w-8" />
          <span className="access-title font-brand text-[1.25rem]">{requesting ? 'Request access' : 'Enter password'}</span>
          {/* Laptop only: fills the green side panel. */}
          <span className="access-side">
            {requesting ? 'Share your details and we will email you the password.' : 'All your money in one place.'}
          </span>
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
            void submit();
          }}
        >
          <div ref={fieldRef} className={`lf has-icon${error ? ' lf-err' : ''}`}>
            <label htmlFor="access-password" className="access-label">
              Password<b className="access-req" aria-hidden="true"> *</b>
            </label>
            <div className="access-field">
            <Lock size={17} aria-hidden="true" className="access-icon" />
            <input
              id="access-password"
              type={show || canMask ? 'text' : 'password'}
              style={!show && canMask ? ({ WebkitTextSecurity: 'disc' } as CSSProperties) : undefined}
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore
              data-bwignore
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Type the password here"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError('');
              }}
              aria-invalid={!!error}
              className="lf-input has-eye"
            />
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
            disabled={busy}
            className="btn-press login-btn bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-medium"
          >
            {busy ? 'Checking…' : 'Continue'}
          </button>
          <p className="access-foot">
            Don’t have the password?{' '}
            <button type="button" onClick={() => setRequesting(true)} className="text-primary-ink hover:underline font-medium">
              Request access
            </button>
          </p>
        </form>
      </div>
      )}
    </Modal>
  );
}
