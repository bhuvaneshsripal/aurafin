import { useEffect, useState } from 'react';
import { Eye, EyeOff, Menu, Moon, Sun, X } from 'lucide-react';
import { useUiStore } from '../store/uiStore';
import { useAuthStore } from '../store/authStore';
import SocialLoginButtons from '../components/SocialLoginButtons';
import { friendlyAuthError } from '../utils/authErrors';
import Modal from '../components/Modal';
import LoginLanding from '../components/LoginLanding';
import SignUpScreen from '../components/SignUpScreen';
import InstallBanner from '../components/InstallBanner';
import InstallPromptModal from '../components/InstallPromptModal';
import AccessPasswordModal from '../components/AccessPasswordModal';
import { useModalBackClose } from '../hooks/useModalBackClose';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import AuthLoading from '../components/AuthLoading';

function FieldError({ message }: { message: string }) {
  return (
    <p className="lf-msg" role="alert">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <rect x="11" y="6" width="2" height="8" rx="1" fill="#fff" />
        <circle cx="12" cy="17.5" r="1.3" fill="#fff" />
      </svg>
      {message}
    </p>
  );
}

export default function Login() {
  const { loginWithGoogle, loginWithEmail, registerWithEmail, loginAsGuest, resetPassword } = useAuthStore();
  const [demoLoading, setDemoLoading] = useState(false);
  const [fullSignup, setFullSignup] = useState(false);
  const theme = useUiStore((st) => st.theme);
  const toggleTheme = useUiStore((st) => st.toggleTheme);
  const [demoError, setDemoError] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [passErr, setPassErr] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  // The menu slides down from the top edge to open and back up to close, so it stays
  // mounted for the length of the close animation before it is removed.
  const [menuClosing, setMenuClosing] = useState(false);
  // The page behind the open menu stays still (no scrolling), and tapping it closes the menu.
  useBodyScrollLock(menuOpen);
  const closeMenu = () => {
    if (!menuOpen || menuClosing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMenuOpen(false);
      return;
    }
    setMenuClosing(true);
    window.setTimeout(() => {
      setMenuOpen(false);
      setMenuClosing(false);
    }, 240);
  };
  const [googleLoading, setGoogleLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [resetting, setResetting] = useState(false);
  // Access-password gate: whatever the visitor tried to do (log in, sign up,
  // try the demo) waits here until the correct password has been entered.
  // Asked every time, nothing is remembered.
  const [gateOpen, setGateOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  // Sign-up is gated with "Contact us" only; the demo keeps the normal Continue flow.
  const [gateContactOnly, setGateContactOnly] = useState(false);

  const requireAccess = (action: () => void, contactOnly = false) => {
    setGateContactOnly(contactOnly);
    setPendingAction(() => action);
    setGateOpen(true);
  };

  const closeGate = () => {
    setGateOpen(false);
    setPendingAction(null);
  };

  const handleUnlock = () => {
    const action = pendingAction;
    setGateOpen(false);
    setPendingAction(null);
    action?.();
  };

  const submit = async () => {
    if (busy) return; // ignore double taps / Enter while a request is in flight
    setError('');
    setNotice('');
    const trimmed = email.trim();
    const eErr = !trimmed ? 'Enter an email' : !/^\S+@\S+\.\S+$/.test(trimmed) ? 'Enter a valid email' : '';
    const pErr = !password
      ? 'Enter a password'
      : mode === 'register' && password.length < 6
        ? 'Use at least 6 characters'
        : '';
    setEmailErr(eErr);
    setPassErr(pErr);
    if (eErr || pErr) return;
    setBusy(true);
    try {
      // Trimmed: a trailing space (common with mobile autofill) would
      // otherwise be rejected by Firebase as an invalid email.
      if (mode === 'login') await loginWithEmail(trimmed, password);
      else await registerWithEmail(trimmed, password);
    } catch (e) {
      setError(
        friendlyAuthError(e, mode === 'login' ? 'We couldn\u2019t log you in. Please try again.' : 'We couldn\u2019t create your account. Please try again.')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (resetting) return;
    setError('');
    setNotice('');
    const trimmed = email.trim();
    if (!trimmed || !/^\S+@\S+\.\S+$/.test(trimmed)) {
      setEmailErr(!trimmed ? 'Enter your email first' : 'Enter a valid email');
      return;
    }
    setEmailErr('');
    setResetting(true);
    try {
      await resetPassword(trimmed);
      setNotice(`If an account exists for ${trimmed}, we\u2019ve sent a password reset link. Check your inbox (and spam).`);
    } catch (e) {
      setError(friendlyAuthError(e, 'We couldn\u2019t send the reset email. Please try again.'));
    } finally {
      setResetting(false);
    }
  };

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError('');
    setNotice('');
    setEmailErr('');
    setPassErr('');
  };

  const handleGoogleLogin = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
    } catch (e) {
      // signInWithPopup rejects (e.g. popup blocked, closed by the user,
      // an unauthorized domain, or a misconfigured Firebase project) and
      // previously nothing caught that rejection - the button just looked
      // like it did nothing. Surface it instead, in plain language rather
      // than Firebase's raw "Firebase: Error (auth/...)" message.
      const code = (e as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // User closed the popup themselves - not really an error worth showing.
      } else {
        setError(friendlyAuthError(e, 'Google login failed. Please try again.'));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  // Demo = guest mode: full access, data kept only in this browser (localStorage), never in the Firestore database.
  const tryDemo = async () => {
    setDemoError('');
    setDemoLoading(true);
    try {
      await loginAsGuest();
    } catch (e) {
      const code = (e as { code?: string })?.code;
      // Unrecognised failures show their code so the real cause can be found.
      setDemoError(friendlyAuthError(e, `The demo could not start. Please try again.${code ? ` (${code})` : ''}`));
    } finally {
      setDemoLoading(false);
    }
  };

  // Login opens straight away (no access password). Create-new asks for the
  // access password, or lets the visitor request it (it is sent by email).
  const openAuth = (m: 'login' | 'register') => {
    // Only one thing on screen at a time: shut the menu and login box before opening the next step.
    setMenuOpen(false);
    setMenuClosing(false);
    if (m === 'register') {
      setLoginOpen(false);
      requireAccess(() => {
        setError('');
        setFullSignup(true);
      }, true);
      return;
    }
    switchMode('login');
    setLoginOpen(true);
  };

  // Phone Back on the sign-up page returns to the main page instead of leaving the site.
  useModalBackClose(fullSignup, () => setFullSignup(false));

  const loadingText = demoLoading
    ? 'Opening the demo…'
    : googleLoading
      ? 'Signing you in with Google…'
      : busy
        ? mode === 'login' ? 'Logging you in…' : 'Creating your account…'
        : '';

  const authForm = (
    <div className="login-modal-body login-inline">
      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={googleLoading || busy}
        className="btn-press login-btn login-btn-google flex items-center justify-center gap-[0.6em] font-medium text-ink-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <svg className="login-icon" viewBox="0 0 18 18" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.874 2.684-6.616z"
          />
          <path
            fill="#34A853"
            d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
          />
          <path
            fill="#FBBC05"
            d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A9.001 9.001 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"
          />
          <path
            fill="#EA4335"
            d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.167 6.656 3.58 9 3.58z"
          />
        </svg>
        {googleLoading ? 'Connecting…' : 'Continue with Google'}
      </button>

      <SocialLoginButtons onError={setError} disabled={googleLoading} />

      <div className="login-divider flex items-center gap-3">
        <div className="h-px bg-line flex-1" />
        <span className="text-ink-2">or use email</span>
        <div className="h-px bg-line flex-1" />
      </div>

      <div className="login-fields">
        <div className={`lf${emailErr ? ' lf-err' : ''}`}>
          <input
            id="login-email"
            type="email"
            autoComplete={mode === 'login' ? 'username' : 'email'}
            placeholder=" "
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailErr) setEmailErr('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
            }}
            aria-invalid={!!emailErr}
            className="lf-input"
          />
          <label htmlFor="login-email" className="lf-label">Email<span className="lf-star" aria-hidden="true">*</span></label>
          <span className="lf-req" aria-hidden="true">*</span>
          {emailErr && <FieldError message={emailErr} />}
        </div>
        <div className={`lf${passErr ? ' lf-err' : ''}`}>
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder=" "
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (passErr) setPassErr('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
            }}
            aria-invalid={!!passErr}
            className="lf-input has-eye"
          />
          <label htmlFor="login-password" className="lf-label">Password<span className="lf-star" aria-hidden="true">*</span></label>
          <span className="lf-req" aria-hidden="true">*</span>
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            tabIndex={-1}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="lf-eye"
          >
            {showPassword ? <EyeOff size="1.125em" /> : <Eye size="1.125em" />}
          </button>
          {passErr && <FieldError message={passErr} />}
        </div>
        {error && (
          <p role="alert" className="text-[0.875em] text-red-500">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-[0.875em] text-brand-600">
            {notice}
          </p>
        )}
        {mode === 'login' && (
          <div className="text-right">
            <button
              type="button"
              onClick={handleForgotPassword}
              disabled={resetting}
              className="text-brand-600 font-medium text-[0.875em] disabled:opacity-50"
            >
              {resetting ? 'Sending link…' : 'Forgot password?'}
            </button>
          </div>
        )}
        <button
          onClick={submit}
          disabled={busy}
          aria-busy={busy}
          className="btn-press login-btn flex items-center justify-center gap-[0.6em] bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-medium disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {mode === 'login' ? 'Log In' : 'Sign Up'}
        </button>
      </div>

      <p className="login-switch text-ink-2 text-center">
        {mode === 'login' ? "No account yet? " : 'Already have an account? '}
        <button
          type="button"
          onClick={() => openAuth(mode === 'login' ? 'register' : 'login')}
          className="text-brand-600 font-medium"
        >
          {mode === 'login' ? 'Create one' : 'Log in'}
        </button>
      </p>

      <p className="login-terms text-ink-2 text-center">
        By continuing, you agree to our{' '}
        <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a> and{' '}
        <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
      </p>
    </div>
  );

  // The header highlights whichever section is being read.
  const [activeSection, setActiveSection] = useState('');
  useEffect(() => {
    if (fullSignup) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      const here = ['features', 'reviews', 'privacy', 'faq'].find((id) => {
        const box = document.getElementById(id)?.getBoundingClientRect();
        return box && box.top <= line && box.bottom > line;
      });
      setActiveSection(here ?? '');
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    schedule();
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
    };
  }, [fullSignup]);

  if (fullSignup) {
    return (
      <SignUpScreen
        onBack={() => setFullSignup(false)}
        onLogin={() => {
          setFullSignup(false);
          openAuth('login');
        }}
      />
    );
  }

  return (
    <div className="animate-page-in lp-screen bg-page">
      <header className="lp-header bg-surface border-b border-line">
        <div className="lp-brand">
          <img src="/logo-icon.png" alt="" className="lp-brand-logo" />
          <span className="font-brand text-ink lp-brand-name">
            Aurafin<span className="text-brand-500">.</span>
          </span>
        </div>
        <nav className="lp-nav">
          <div className="fb-nav-links">
            <a href="#features" aria-current={activeSection === 'features' ? 'location' : undefined}>Features</a>
            <a href="#reviews" aria-current={activeSection === 'reviews' ? 'location' : undefined}>Reviews</a>
            <a href="#privacy" aria-current={activeSection === 'privacy' ? 'location' : undefined}>Privacy</a>
            <a href="#faq" aria-current={activeSection === 'faq' ? 'location' : undefined}>FAQ</a>
            <a href="/calculators">Calculators</a>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="btn-press lp-theme-btn lp-desk-only"
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" onClick={() => openAuth('login')} className="btn-press lp-nav-btn lp-nav-outline lp-desk-only">
            Log in
          </button>
          <button type="button" onClick={() => openAuth('register')} className="btn-press lp-nav-btn bg-brand-600 hover:bg-brand-700 text-white">
            Get Started
          </button>
          <button
            type="button"
            onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            className="btn-press lp-theme-btn lp-burger"
          >
            {menuOpen && !menuClosing ? <X size={22} /> : <Menu size={22} />}
          </button>
        </nav>
        {menuOpen && (
          <>
            <div className={`lp-menu-scrim${menuClosing ? ' is-closing' : ''}`} onClick={closeMenu} onTouchEnd={(e) => { e.preventDefault(); closeMenu(); }} aria-hidden="true" />
            <div className={`lp-menu bg-surface${menuClosing ? ' is-closing' : ''}`} role="menu">
              <div className="lp-menu-top">
                <div className="lp-brand">
                  <img src="/logo-icon.png" alt="" className="lp-brand-logo" />
                  <span className="font-brand text-ink lp-brand-name">
                    Aurafin<span className="text-brand-500">.</span>
                  </span>
                </div>
                <button type="button" onClick={closeMenu} aria-label="Close menu" className="btn-press lp-theme-btn">
                  <X size={22} />
                </button>
              </div>
              <a href="#features" onClick={closeMenu}>Features</a>
              <a href="#reviews" onClick={closeMenu}>Reviews</a>
              <a href="#privacy" onClick={closeMenu}>Privacy</a>
              <a href="#faq" onClick={closeMenu}>FAQ</a>
              <a href="/calculators" onClick={closeMenu}>Calculators</a>
              <div className="lp-menu-sep" />
              <button type="button" onClick={() => { closeMenu(); openAuth('login'); }}>Log in</button>
              <button type="button" onClick={() => { toggleTheme(); closeMenu(); }}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
            </div>
          </>
        )}
      </header>

      <main className="lp-main lp-main-landing">
        <LoginLanding
          onSignup={() => openAuth('register')}
          onDemo={() => requireAccess(tryDemo)}
          demoLoading={demoLoading}
          demoError={demoError}
        />
      </main>

      <InstallBanner hidden={loginOpen || gateOpen || menuOpen} />
      <InstallPromptModal />
      {loadingText && <AuthLoading message={loadingText} />}

      <Modal open={loginOpen} onClose={() => setLoginOpen(false)} title="Welcome back">
        {authForm}
      </Modal>

      <AccessPasswordModal open={gateOpen} onClose={closeGate} onUnlock={handleUnlock} contactOnly={gateContactOnly} />

    </div>
  );
}
