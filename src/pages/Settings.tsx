import LoadingDots from '../components/LoadingDots';
import { openContactLink, openSupportMail } from '../config/support';
import { useState, useEffect, useRef, Suspense, type ReactNode } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { LogOut, ArrowLeft, ChevronRight, Database, FileText, KeyRound, LockKeyhole, RefreshCw, Share2, SlidersHorizontal, Sparkles, UserRound, Lock, Smartphone, Users, Check, ShieldCheck, Trash2, AlertTriangle, Plus, Eye, EyeOff, Minus, Type, Maximize, Pencil, Download, Upload, Mail, Bell, Keyboard, MoreVertical, Camera } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useShareStore } from '../store/shareStore';
import { useToastStore, toast } from '../store/toastStore';
import { createShareLink, revokeShareLink, shareUrl } from '../utils/shareLink';
import { SHORTCUT_GROUPS } from '../config/shortcuts';
import { useAvatarStore } from '../store/avatarStore';
import { useAvatarUrl } from '../hooks/useAvatarUrl';
import { useDisplayName } from '../hooks/useDisplayName';
import { useHoldingsExport } from '../hooks/useHoldingsExport';
import ExportButton from '../components/ExportButton';
import { useAppLockStore } from '../store/appLockStore';
import { useDisplaySettingsStore, FONT_MIN_SCALE, FONT_MAX_SCALE, SCREEN_MIN_SCALE, SCREEN_MAX_SCALE } from '../store/displaySettingsStore';
import { useAlertsStore } from '../store/alertsStore';
import { useGoldSettingsStore, DEFAULT_PREMIUM_PERCENT, applyGoldPremium } from '../store/goldSettingsStore';
import { CLIENT_PROJECT_ID, enablePushNow, pushBlocker, sendTestPush, type PushTestResult } from '../hooks/usePushSubscription';
import { useNotificationPreferencesStore, HOLDING_MOVE_OPTIONS, type NotificationChannelKey } from '../store/notificationPreferencesStore';
import InfoTip from '../components/ui/InfoTip';
import PinBoxInput, { type PinBoxInputHandle } from '../components/PinBoxInput';
import CurrencySelect from '../components/CurrencySelect';
import { fetchFxRate } from '../utils/marketPrices';
import { CURRENCY_SYMBOLS } from '../utils/currency';
import { loadImageFromFile } from '../utils/imageResize';
import { formatDateTime } from '../utils/date';
import { sendTestDigest } from '../utils/weeklyDigestApi';
import { sendResetLink } from '../utils/pinReset';
import AvatarCropModal from '../components/AvatarCropModal';
import ProfileAvatar from '../components/ProfileAvatar';
import BasicDetailsCard from '../components/BasicDetailsCard';
import { deleteAllUserData, upsertDoc, removeDoc, saveAvatar, assignOrphanDataToProfile, setCommonOnly, reassignProfileData, setDefaultProfile, bulkUpsertDocs } from '../hooks/useFirestoreSync';
import { useAssetsStore } from '../store/assetsStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useGoalsStore } from '../store/goalsStore';
import { useTransactionsStore } from '../store/transactionsStore';
import { useSnapshotsStore } from '../store/snapshotsStore';
import { useBudgetStore } from '../store/budgetStore';
import { useFinancialProfileStore } from '../store/financialProfileStore';
import { buildBackup, downloadBackupJson, readBackupFile, countBackupItems, type AurafinBackup } from '../utils/backup';
import { useHouseholdProfilesStore, PROFILE_COLOURS, allSlotOf } from '../store/householdProfilesStore';
import { useInstallPromptStore, triggerInstallPrompt } from '../store/installPromptStore';
import type { HouseholdProfile } from '../types';
import Modal from '../components/Modal';
import UpdateDot from '../components/UpdateDot';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import { useUrlTab } from '../hooks/useUrlTab';
import { useMenuHeight } from '../hooks/useMenuHeight';
import { PageHeader, Button, RequiredMark } from '../components/ui';
import type { ReportSectionKey } from '../components/PortfolioPdfReport';
import { lazyWithRetry } from '../utils/lazyWithRetry';

// Loaded only when the Reports tab is opened: the PDF report pulls in the charts library.
const PortfolioExportModal = lazyWithRetry(() =>
  import('../components/PortfolioExportModal').then((m) => ({ default: m.PortfolioExportModal }))
);
const PortfolioPdfReport = lazyWithRetry(() =>
  import('../components/PortfolioPdfReport').then((m) => ({ default: m.PortfolioPdfReport }))
);
const REPORT_SECTIONS: { key: ReportSectionKey; label: string }[] = [
  { key: 'summary', label: 'Portfolio summary' },
  { key: 'cashflow', label: 'Monthly cashflow' },
  { key: 'breakdown', label: 'Asset breakdown' },
  { key: 'liabilities', label: 'Liabilities' },
  { key: 'holdings', label: 'Current holdings' },
  { key: 'sold', label: 'Sold investments' },
];

type Tab = 'basic' | 'reports' | 'password' | 'pin' | 'shared' | 'preferences' | 'notifications' | 'profiles' | 'data' | 'shortcuts';

const TABS: { key: Tab; label: string }[] = [
  { key: 'basic', label: 'Basic details' },
  { key: 'reports', label: 'Reports' },
  { key: 'password', label: 'Change password' },
  { key: 'pin', label: 'Change Aurafin pincode' },
  { key: 'preferences', label: 'Preferences' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'profiles', label: 'Profiles' },
  { key: 'shared', label: 'Shared access' },
  { key: 'data', label: 'Data' },
  { key: 'shortcuts', label: 'Shortcuts' },
];

const NAV_ICONS: Record<string, LucideIcon> = {
  basic: UserRound,
  reports: FileText,
  password: KeyRound,
  pin: LockKeyhole,
  preferences: SlidersHorizontal,
  notifications: Bell,
  profiles: Users,
  shared: Share2,
  data: Database,
  shortcuts: Keyboard,
};

const NAV_ITEMS = TABS;

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="bg-surface rounded-2xl border border-line p-6 shadow-sm">
      {children}
    </div>
  );
}

/** Profile picture + name at the top of the settings menu. Clicking the picture changes it. */
function ProfileHeader() {
  const user = useAuthStore((s) => s.user);
  const setCustomUrl = useAvatarStore((s) => s.setDataUrl);
  const displayUrl = useAvatarUrl();
  const name = useDisplayName('Your Account');
  const created = user ? ('metadata' in user ? user.metadata?.creationTime : user.createdAt) : undefined;
  const since = (() => {
    const d = created ? new Date(created) : null;
    if (!d || Number.isNaN(d.getTime())) return '';
    const mon = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
    return ` SINCE ${mon}'${String(d.getFullYear()).slice(-2)}`;
  })();
  const ringUnit = `AURAFIN${since} • `;

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [cropImage, setCropImage] = useState<HTMLImageElement | null>(null);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setError('');
    try {
      // Opens the crop/zoom editor; the photo is saved once the person confirms.
      setCropImage(await loadImageFromFile(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that image.');
    }
  };

  const handleCropConfirm = async (dataUrl: string) => {
    setCropImage(null);
    if (!user) return;
    setSaving(true);
    setError('');
    try {
      // Show it straight away rather than waiting on the Firestore round-trip.
      setCustomUrl(dataUrl);
      await saveAvatar(user.uid, dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your photo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col items-center px-5 pt-4 pb-7">
      <div className="relative h-40 w-40 flex items-center justify-center">
        <svg viewBox="0 0 160 160" className="pointer-events-none absolute inset-0 h-full w-full text-ink-2" aria-hidden>
          <defs>
            <path id="profile-ring" d="M 80,80 m -66,0 a 66,66 0 1,1 132,0 a 66,66 0 1,1 -132,0" />
          </defs>
          <text fill="currentColor" fontSize="10.5" fontWeight="500" letterSpacing="1.5">
            <textPath href="#profile-ring" textLength={2 * Math.PI * 66 - 2} lengthAdjust="spacing">
              {ringUnit.repeat(2)}
            </textPath>
          </text>
        </svg>
        <label className={`relative block rounded-full ${saving ? 'opacity-60' : 'cursor-pointer'}`} aria-label="Change profile photo">
          {displayUrl ? (
            <img src={displayUrl} alt="" className="keep-round h-24 w-24 rounded-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <div className="keep-round h-24 w-24 rounded-full bg-primary-soft text-primary-ink flex items-center justify-center text-3xl font-semibold">
              {name.charAt(0).toUpperCase()}
            </div>
          )}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={saving}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              void handleFile(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="mt-4 text-[16px] font-semibold text-ink text-center break-words max-w-full">{name}</p>
      {error && <p className="text-xs text-red-500 mt-1 text-center">{error}</p>}
      <AvatarCropModal open={!!cropImage} image={cropImage} onCancel={() => setCropImage(null)} onConfirm={handleCropConfirm} />
    </div>
  );
}

function SetPasswordCard() {
  const user = useAuthStore((s) => s.user);
  // `user` may briefly be the cached optimistic profile (uid/email only) right after a refresh, before
  // Firebase confirms the full session and fills in providerData; it self-corrects once that resolves.
  const hasPasswordProvider = (user && 'providerData' in user ? user.providerData : []).some(
    (p) => p.providerId === 'password'
  );
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const send = async () => {
    if (state === 'sending') return;
    setState('sending');
    setError('');
    const res = await sendResetLink('password');
    if (res.ok) {
      setMaskedEmail(res.email ?? user?.email ?? 'your email');
      setCooldown(res.cooldown ?? 60);
      setState('sent');
    } else {
      setError(res.error ?? 'Could not send the email. Please try again.');
      setState('idle');
    }
  };

  return (
    <Card>
      <h2 className="text-sm font-semibold text-ink">{hasPasswordProvider ? 'Change Password' : 'Set Password'}</h2>
      <p className="text-sm text-muted mt-1">
        {hasPasswordProvider
          ? 'We\u2019ll email you a link to choose a new password for logging in with email and password.'
          : 'Set a password so you can also log in with email and password, in addition to Google. We\u2019ll email you a link to choose it.'}
      </p>

      {state === 'sent' ? (
        <div className="mt-4">
          <p className="text-[15px] text-ink">
            Check your inbox for a link to set your password. It expires in 1 hour.
          </p>
          <p className="text-xs text-muted mt-1">Sent to {maskedEmail}. Check spam if you don&apos;t see it.</p>
          <button
            type="button"
            disabled={cooldown > 0}
            onClick={() => void send()}
            className="mt-3 text-sm font-medium text-brand-600 disabled:text-muted disabled:cursor-not-allowed"
          >
            {cooldown > 0 ? `Email me again in ${cooldown}s` : 'Email me again'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void send()}
          disabled={state === 'sending'}
          className="mt-4 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white px-5 py-2 rounded-lg text-sm font-medium"
        >
          {state === 'sending' ? 'Sending…' : 'Email me a link'}
        </button>
      )}
      {error && <p role="alert" className="text-xs text-red-500 mt-2">{error}</p>}
    </Card>
  );
}

function AppLockCard() {
  const { enabled, setPin, disable, lockNow, verifyPin } = useAppLockStore();
  const [open, setOpen] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [disablePin, setDisablePin] = useState('');
  const [disableError, setDisableError] = useState('');
  const [oldPin, setOldPin] = useState('');
  const [pin, setPinInput] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');
  const confirmPinRef = useRef<PinBoxInputHandle>(null);
  const newPinRef = useRef<PinBoxInputHandle>(null);
  // Changing an existing PIN must prove the current one first.
  const needsOldPin = enabled;

  const openModal = () => {
    setOldPin('');
    setPinInput('');
    setConfirmPin('');
    setPinError('');
    setOpen(true);
  };

  // Jump to the next set of boxes once a 4-digit PIN is complete — done
  // as an effect so it fires after the digit has committed to the DOM,
  // rather than mid-keystroke where the focus call was getting lost.
  useEffect(() => {
    if (pin.length === 4) {
      confirmPinRef.current?.focus();
    }
  }, [pin]);
  useEffect(() => {
    if (needsOldPin && oldPin.length === 4) {
      newPinRef.current?.focus();
    }
  }, [oldPin, needsOldPin]);

  const openDisable = () => {
    setDisablePin('');
    setDisableError('');
    setConfirmDisable(true);
  };
  const closeDisable = () => {
    setConfirmDisable(false);
    setDisablePin('');
    setDisableError('');
  };
  // Turning the lock off must prove the current PIN, same as changing it.
  const confirmDisableLock = () => {
    if (!/^\d{4}$/.test(disablePin)) {
      setDisableError('Enter your current 4-digit PIN.');
      return;
    }
    const res = verifyPin(disablePin);
    if (!res.ok) {
      setDisableError(res.error ?? 'Incorrect current PIN.');
      setDisablePin('');
      return;
    }
    disable();
    closeDisable();
  };

  const savePin = () => {
    if (needsOldPin) {
      if (!/^\d{4}$/.test(oldPin)) {
        setPinError('Enter your current 4-digit PIN.');
        return;
      }
      const res = verifyPin(oldPin);
      if (!res.ok) {
        setPinError(res.error ?? 'Incorrect current PIN.');
        setOldPin('');
        return;
      }
    }
    if (!/^\d{4}$/.test(pin)) {
      setPinError('PIN must be exactly 4 digits.');
      return;
    }
    if (pin !== confirmPin) {
      setPinError('PINs do not match.');
      return;
    }
    setPin(pin);
    setOpen(false);
    setOldPin('');
    setPinInput('');
    setConfirmPin('');
    setPinError('');
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <Lock size={20} className="text-slate-700 dark:text-slate-300 shrink-0" />
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            App Lock
            <InfoTip>
              Protect Aurafin with a 4-digit PIN. The PIN is asked again only after you close the tab or clear the app from recent apps (or tap Lock now), and after you log out and log in again. There is no limit on wrong attempts, so your net worth stays private if someone else picks up your device.
            </InfoTip>
          </h2>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {enabled ? (
            <>
              <Button onClick={lockNow} leftIcon={<Lock size={16} />}>
                Lock Now
              </Button>
              <Button variant="soft" onClick={openModal}>
                Change PIN
              </Button>
              <Button variant="danger" onClick={openDisable}>
                Disable Lock
              </Button>
            </>
          ) : (
            <button
              onClick={openModal}
              className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors bg-brand-600 hover:bg-brand-700 text-white"
            >
              <Lock size={16} />
              Set Up PIN
            </button>
          )}
        </div>
      </div>

      {enabled && (
        <div className="flex items-center gap-1.5 mt-4">
          <ShieldCheck size={16} className="text-brand-600" />
          <span className="text-sm font-medium text-brand-600">App Lock is enabled</span>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={needsOldPin ? 'Change PIN' : 'Set Up App Lock'}>
        <div className="space-y-4">
          {needsOldPin && (
            <div>
              <label className="block text-xs text-muted mb-2 text-center">Current PIN<RequiredMark /></label>
              <PinBoxInput value={oldPin} onChange={setOldPin} autoFocus />
            </div>
          )}
          <div>
            <label className="block text-xs text-muted mb-2 text-center">{needsOldPin ? 'New 4-digit PIN' : '4-digit PIN'}<RequiredMark /></label>
            <PinBoxInput ref={newPinRef} value={pin} onChange={setPinInput} autoFocus={!needsOldPin} />
          </div>
          <div>
            <label className="block text-xs text-muted mb-2 text-center">{needsOldPin ? 'Confirm new PIN' : 'Confirm PIN'}<RequiredMark /></label>
            <PinBoxInput ref={confirmPinRef} value={confirmPin} onChange={setConfirmPin} />
          </div>
          {pinError && <p className="text-xs text-red-500">{pinError}</p>}
          <button
            onClick={savePin}
            className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white"
          >
            Save PIN
          </button>
        </div>
      </Modal>

      <Modal open={confirmDisable} onClose={closeDisable} title="Disable App Lock?">
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Anyone with access to this device will be able to open <span className="font-luxury">Aurafin</span> without a PIN. Enter your current PIN to turn the lock off.
          </p>
          <div>
            <label className="block text-xs text-muted mb-2 text-center">Current PIN<RequiredMark /></label>
            <PinBoxInput value={disablePin} onChange={setDisablePin} autoFocus />
          </div>
          {disableError && <p className="text-xs text-red-500">{disableError}</p>}
          <div className="flex gap-3">
            <button
              onClick={closeDisable}
              className="flex-1 border border-line text-ink-2 py-2 rounded-lg text-sm font-medium hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              onClick={confirmDisableLock}
              className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg text-sm font-medium"
            >
              Disable
            </button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

function InstallAppCard() {
  const installed = useInstallPromptStore((s) => s.installed);

  return (
    <Card>
      <div className="flex gap-3">
        <Smartphone size={20} className="text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm font-semibold text-ink">Install App</h2>
          {installed ? (
            <p className="text-xs text-brand-600 mt-1 flex items-center gap-1">
              <Check size={13} /> <span className="font-luxury">Aurafin</span> is installed as an app on this device
            </p>
          ) : (
            <p className="text-xs text-muted mt-1">
              Add <span className="font-luxury">Aurafin</span> to your home screen for instant access. Opens like a
              native app with no browser tabs.
            </p>
          )}
        </div>
      </div>

      {!installed && (
        <>
          <div className="mt-4 space-y-2.5">
            <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
              <span className="flex items-center justify-center h-5 w-5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-medium text-muted shrink-0">
                1
              </span>
              Open the browser menu
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
              <span className="flex items-center justify-center h-5 w-5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-medium text-muted shrink-0">
                2
              </span>
              Choose <span className="font-medium text-ink">Install app</span> or{' '}
              <span className="font-medium text-ink">Add to Home Screen</span>
            </div>
          </div>

          <button
            onClick={triggerInstallPrompt}
            className="mt-4 border border-line text-ink-2 px-4 py-2 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Show Install Prompt
          </button>
        </>
      )}
    </Card>
  );
}

function SharedAccessCard() {
  const user = useAuthStore((s) => s.user);
  const token = useShareStore((s) => s.token);
  const ready = useShareStore((s) => s.ready);
  const name = useDisplayName('');
  const push = useToastStore((s) => s.push);
  const [busy, setBusy] = useState<'create' | 'renew' | 'stop' | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [copied, setCopied] = useState(false);
  const guest = !user || user.isAnonymous === true;
  const link = token ? shareUrl(token) : '';

  const create = async (kind: 'create' | 'renew') => {
    if (!user || busy) return;
    setBusy(kind);
    try {
      await createShareLink(user.uid, name, token);
      push(kind === 'renew' ? 'New link created. The old one no longer works.' : 'View-only link created.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : "Couldn't create the link. Check your connection and try again.", 'error');
    } finally {
      setBusy(null);
    }
  };

  const stop = async () => {
    if (!user || busy) return;
    setBusy('stop');
    try {
      await revokeShareLink(user.uid, token);
      setConfirmStop(false);
      push('Sharing stopped. The link no longer works.', 'success');
    } catch {
      push("Couldn't stop sharing. Check your connection and try again.", 'error');
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers / insecure context: select the text in a temporary field instead.
      const ta = document.createElement('textarea');
      ta.value = link;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        /* the person can still select the link by hand */
      }
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card>
      <div className="flex gap-3">
        <Users size={20} className="text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" />
        <div className="flex-1">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            Shared Access
            <InfoTip>
              Create a link and send it to anyone (spouse, advisor, CA). They can only look at your portfolio. They cannot edit, add or delete anything, and they do not need an account. Stop sharing at any time and the link dies immediately.
            </InfoTip>
          </h2>
          <p className="text-xs text-muted mt-1">
            Anyone with the link can view your net worth, holdings, loans and goals. They cannot change anything.
          </p>
        </div>
      </div>

      {guest ? (
        <p className="mt-4 text-sm text-muted">Log in with an account (not guest mode) to create a view-only link.</p>
      ) : !ready ? (
        <LoadingDots className="mt-4" />
      ) : !token ? (
        <div className="mt-4">
          <Button onClick={() => void create('create')} loading={busy === 'create'} leftIcon={<Share2 size={15} />}>
            Create view-only link
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              readOnly
              value={link}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="View-only link"
              className="flex-1 min-w-0 border border-line bg-white dark:bg-slate-800 text-ink rounded-lg px-3 py-2 text-sm"
            />
            <Button onClick={() => void copy()} leftIcon={copied ? <Check size={15} /> : <Share2 size={15} />}>
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <a href={link} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">
              Preview
            </a>
            <button
              type="button"
              onClick={() => void create('renew')}
              disabled={busy !== null}
              className="text-slate-600 dark:text-slate-300 hover:underline disabled:opacity-50"
            >
              {busy === 'renew' ? 'Creating…' : 'Create a new link'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmStop(true)}
              disabled={busy !== null}
              className="text-red-600 hover:underline disabled:opacity-50"
            >
              Stop sharing
            </button>
          </div>
          <p className="text-xs text-muted">
            The shared page updates by itself while you use Aurafin. Making a new link stops the old one.
          </p>
        </div>
      )}

      <Modal open={confirmStop} onClose={() => setConfirmStop(false)} title="Stop sharing?">
        <div className="space-y-4">
          <p className="text-sm text-ink-2">The link will stop working right away for everyone who has it.</p>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setConfirmStop(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void stop()} loading={busy === 'stop'}>
              Stop sharing
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

function SizeStepper({
  icon,
  label,
  description,
  value,
  min,
  max,
  onIncrease,
  onDecrease,
  onReset,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  onIncrease: () => void;
  onDecrease: () => void;
  onReset: () => void;
}) {
  const percent = Math.round(value * 100);
  const atMin = value <= min;
  const atMax = value >= max;
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 border-b last:border-b-0 border-line-soft">
      <div className="flex items-start gap-3 min-w-0">
        <div className="text-muted mt-0.5 shrink-0">{icon}</div>
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-ink">{label}</h3>
          <p className="text-xs text-muted mt-0.5">{description}</p>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onDecrease}
          disabled={atMin}
          aria-label={`Decrease ${label.toLowerCase()}`}
          className="h-8 w-8 flex items-center justify-center rounded-full border border-line text-slate-600 dark:text-slate-300 hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          onClick={onReset}
          title="Reset to default"
          className="w-12 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums hover:text-brand-600 dark:hover:text-brand-400"
        >
          {percent}%
        </button>
        <button
          type="button"
          onClick={onIncrease}
          disabled={atMax}
          aria-label={`Increase ${label.toLowerCase()}`}
          className="h-8 w-8 flex items-center justify-center rounded-full border border-line text-slate-600 dark:text-slate-300 hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

function DisplaySizeCard() {
  const {
    fontScale,
    screenScale,
    increaseFont,
    decreaseFont,
    resetFont,
    increaseScreen,
    decreaseScreen,
    resetScreen,
  } = useDisplaySettingsStore();

  return (
    <Card>
      <h2 className="text-sm font-semibold text-ink mb-1">Display Size</h2>
      <p className="text-xs text-muted mb-2">
        Tap <strong>−</strong> or <strong>+</strong> to adjust. Tap the percentage to reset it.
      </p>
      <div>
        <SizeStepper
          icon={<Type size={18} />}
          label="Font Size"
          description="Text size across the whole app."
          value={fontScale}
          min={FONT_MIN_SCALE}
          max={FONT_MAX_SCALE}
          onIncrease={increaseFont}
          onDecrease={decreaseFont}
          onReset={resetFont}
        />
        <SizeStepper
          icon={<Maximize size={18} />}
          label="Screen Size"
          description="Zoom level of the page content."
          value={screenScale}
          min={SCREEN_MIN_SCALE}
          max={SCREEN_MAX_SCALE}
          onIncrease={increaseScreen}
          onDecrease={decreaseScreen}
          onReset={resetScreen}
        />
      </div>
    </Card>
  );
}

function FloatingEyeCard() {
  const on = useDisplaySettingsStore((s) => s.floatingEye);
  const setOn = useDisplaySettingsStore((s) => s.setFloatingEye);
  const pos = useDisplaySettingsStore((s) => s.eyePos);
  const setPos = useDisplaySettingsStore((s) => s.setEyePos);
  return (
    <Card>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            Floating eye button
            <InfoTip>
              A second show/hide-amounts eye on the screen. Press and hold it, then drag to move it
              anywhere. Turn off to hide it.
            </InfoTip>
          </h2>
        </div>
        <Toggle checked={on} onChange={() => setOn(!on)} label="Show floating eye button" />
      </div>
      {on && pos && (
        <button
          type="button"
          onClick={() => setPos(null)}
          className="mt-3 text-xs font-medium text-brand-600 hover:underline"
        >
          Reset position
        </button>
      )}
    </Card>
  );
}

/** Reference gaps between the raw spot rate and Indian rates; tap one to use it. */
const GOLD_SUGGESTIONS = [
  { label: 'Indian gold rate excluding GST', percent: 13.04 },
  { label: 'Indian gold rate including GST', percent: 15.58 },
  { label: 'Combined effective tax', percent: 18.45 },
];

function GoldRateCard() {
  const premiumPercent = useGoldSettingsStore((s) => s.premiumPercent);
  const setPremiumPercent = useGoldSettingsStore((s) => s.setPremiumPercent);
  // Local draft so typing "1" then "7" for "17" doesn't briefly commit "1".
  const [draft, setDraft] = useState(String(premiumPercent));

  useEffect(() => {
    setDraft(String(premiumPercent));
  }, [premiumPercent]);

  const MIN = -10;
  const MAX = 30;
  const save = (n: number) => {
    const clamped = Math.round(Math.min(MAX, Math.max(MIN, n)) * 100) / 100;
    setPremiumPercent(clamped);
    setDraft(String(clamped));
  };
  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(parsed)) save(parsed);
    else setDraft(String(premiumPercent));
  };
  const isDefault = Math.abs(premiumPercent - DEFAULT_PREMIUM_PERCENT) < 0.005;
  const example = Math.round(applyGoldPremium(10000, premiumPercent)).toLocaleString('en-IN');
  const stepBtn =
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-lg font-semibold text-ink-2 transition-colors hover:border-brand-600 hover:text-brand-700 active:scale-95 disabled:opacity-40';

  return (
    <Card>
      <div className="mb-1 flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          Gold Rate Calibration
          <InfoTip>
            The live gold rate is derived from a global spot price, which typically reads lower than
            Indian retail/bullion rates (import duty, GST, dealer margin). Compare the "Live Gold
            Price" card on your Dashboard against a source you trust — like Goodreturns or your local
            jeweller — and adjust this until they match.
          </InfoTip>
        </h2>
        {isDefault ? (
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-800 dark:bg-brand-500/10 dark:text-brand-300">Default</span>
        ) : (
          <button
            type="button"
            onClick={() => save(DEFAULT_PREMIUM_PERCENT)}
            className="rounded-full border border-line px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 hover:bg-brand-50/60 dark:text-brand-300"
          >
            Reset to {DEFAULT_PREMIUM_PERCENT}%
          </button>
        )}
      </div>
      <p className="mb-4 text-xs text-muted">Extra % added on top of the raw spot rate, to match Indian retail prices.</p>

      <div className="flex items-center justify-center gap-3">
        <button type="button" aria-label="Decrease by 0.1" className={stepBtn} disabled={premiumPercent <= MIN} onClick={() => save(premiumPercent - 0.1)}>
          −
        </button>
        <div className="flex items-baseline justify-center rounded-2xl border border-line bg-surface-muted px-4 py-2 focus-within:ring-2 focus-within:ring-brand-500">
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min={MIN}
            max={MAX}
            value={draft}
            aria-label="Gold rate calibration percent"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            className="w-24 bg-transparent text-center font-numeric text-3xl font-semibold text-ink focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="text-xl font-semibold text-muted">%</span>
        </div>
        <button type="button" aria-label="Increase by 0.1" className={stepBtn} disabled={premiumPercent >= MAX} onClick={() => save(premiumPercent + 0.1)}>
          +
        </button>
      </div>

      <input
        type="range"
        min={MIN}
        max={MAX}
        step="0.1"
        value={premiumPercent}
        onChange={(e) => save(Number(e.target.value))}
        aria-label="Adjust gold rate calibration"
        className="mt-4 w-full accent-brand-600"
      />
      <div className="flex justify-between text-[11px] text-muted">
        <span>{MIN}%</span>
        <span>{MAX}%</span>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold text-ink">Suggested values</p>
        <ul className="divide-y divide-line-soft overflow-hidden rounded-xl border border-line">
          {GOLD_SUGGESTIONS.map((g) => {
            const active = Math.abs(premiumPercent - g.percent) < 0.005;
            return (
              <li key={g.label} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="min-w-0 text-[13px] text-ink-2">{g.label}</span>
                <button
                  type="button"
                  onClick={() => save(g.percent)}
                  aria-pressed={active}
                  className={`shrink-0 rounded-full border px-3 py-1 font-numeric text-[13px] font-semibold transition-colors ${
                    active
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-line text-ink hover:border-brand-600 hover:text-brand-700'
                  }`}
                >
                  {active ? `✓ ${g.percent}%` : `Use ${g.percent}%`}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="mt-3 rounded-xl bg-surface-muted px-3 py-2 text-center text-xs text-ink-2">
        Example: a raw rate of <span className="font-numeric font-semibold">₹10,000</span> is shown as{' '}
        <span className="font-numeric font-semibold text-ink">₹{example}</span>
      </p>
    </Card>
  );
}

/** iOS-style pill toggle switch — used by the Notifications card below.
 *  A plain button (not a checkbox) so it's trivially keyboard- and
 *  screen-reader-accessible via role="switch"/aria-checked without extra
 *  wiring. */
function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-surface shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

type NotificationChannel = { key: NotificationChannelKey; label: string; icon: typeof Mail };

// The weekly digest is the only notification type listed here — no subscription/recurring-payment reminders since
// this app has no billing to remind anyone about.
const NOTIFICATION_ROWS: { title: string; channels: NotificationChannel[] }[] = [
  {
    title: 'Weekly portfolio digest',
    channels: [{ key: 'weeklyDigestEmail', label: 'Email', icon: Mail }],
  },
];

/** Lets the person check that alerts reach this phone even when the app is closed. */
function ClosedAppAlertsCard() {
  const uid = useAuthStore((st) => st.user?.uid);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PushTestResult | null>(null);
  const [enableError, setEnableError] = useState<string | null>(null);
  const [enabledNow, setEnabledNow] = useState(false);
  const blocker = pushBlocker();
  const permission = typeof Notification === 'undefined' ? 'denied' : Notification.permission;

  // One tap: allow notifications, register this phone, then send a test to it.
  const run = async () => {
    if (!uid) return;
    setBusy(true);
    setResult(null);
    const err = await enablePushNow(uid);
    setEnableError(err);
    if (!err) {
      setEnabledNow(true);
      setResult(await sendTestPush());
    }
    setBusy(false);
  };

  let message: string | null = enableError ?? blocker;
  if (!message && result) {
    if (result.server && (!result.server.vapid || !result.server.serviceAccount))
      message = 'This phone is registered, but the server push keys (VAPID_* / FIREBASE_SERVICE_ACCOUNT) are missing on Vercel. Add them and redeploy (see PUSH_SETUP.md).';
    else if (result.error) message = `Could not send: ${result.error}`;
    else if (result.devices === 0)
      message =
        result.projectId && CLIENT_PROJECT_ID && result.projectId !== CLIENT_PROJECT_ID
          ? `The server is connected to a different Firebase project ("${result.projectId}") than this app ("${CLIENT_PROJECT_ID}"). Replace FIREBASE_SERVICE_ACCOUNT on Vercel with a key from "${CLIENT_PROJECT_ID}", then redeploy.`
          : `No device registered yet. (Server checked project "${result.projectId ?? '?'}", account ${result.uid?.slice(0, 6) ?? '?'}…, yours is ${uid?.slice(0, 6) ?? '?'}…) Tap again; if it repeats, send me this line.`;
    else if (result.sent === 0) {
      const e = result.errors?.[0];
      const why =
        e?.status === 401 || e?.status === 403
          ? 'This phone was registered with an older push key. Tap the button once more to re-register it with the current key.'
          : e?.status === 400
            ? 'VAPID_SUBJECT is invalid. Set it to mailto:you@gmail.com on Vercel and redeploy.'
            : 'Tap the button once more (it now refreshes this phone\'s registration).';
      message = `The push service rejected the message${e ? ` (${e.host || 'push service'}, HTTP ${e.status ?? '?'}${e.body ? `: ${e.body}` : ''})` : ''}. ${why}`;
    }
    else message = `Test sent to ${result.sent} device${result.sent === 1 ? '' : 's'}. If it did not appear, check the phone's notification settings for this app/browser.`;
  } else if (!message && enabledNow) {
    message = 'Registered.';
  }

  const blocked = !!blocker || permission === 'denied';
  const allowed = !blocked && (permission === 'granted' || enabledNow);
  const delivered = !enableError && !blocker && (result ? result.sent > 0 : enabledNow);
  const status = blocked
    ? { label: 'Blocked', pill: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300', dot: 'bg-amber-500' }
    : allowed
      ? { label: 'Allowed', pill: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200', dot: 'bg-emerald-500' }
      : { label: 'Off', pill: 'bg-surface-hover text-muted', dot: 'bg-slate-400' };
  const NoteIcon = delivered ? Check : AlertTriangle;

  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
          <Bell size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="text-sm font-semibold text-ink">Alerts when the app is closed</h2>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${status.pill}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
              {status.label}
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            {permission === 'granted' ? 'Notifications are allowed on this device.' : 'Tap the button to allow notifications on this phone.'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={run}
        disabled={busy || !uid}
        className="btn-press mt-4 w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 px-5 h-11 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60"
      >
        <Bell size={15} />
        {busy ? 'Working…' : permission === 'granted' ? 'Register this phone & send a test' : 'Turn on notifications'}
      </button>
      {message && (
        <div
          role="status"
          className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${
            delivered
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-900/20 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-900/20 dark:text-amber-200'
          }`}
        >
          <NoteIcon size={15} className="shrink-0 mt-px" />
          <span className="min-w-0 break-words">{message}</span>
        </div>
      )}
    </Card>
  );
}

function NotificationsCard() {
  const prefs = useNotificationPreferencesStore((s) => s.prefs);
  const toggle = useNotificationPreferencesStore((s) => s.toggle);
  const email = useAuthStore((s) => s.user?.email);
  const guest = (useAuthStore((s) => s.user) as { isAnonymous?: boolean } | null)?.isAnonymous === true;
  const [digestBusy, setDigestBusy] = useState(false);
  const [digestMsg, setDigestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const hints: Record<string, string> = {
    'Weekly portfolio digest': email
      ? `Every Saturday at 10:00 AM IST to ${email}: portfolio value, week's gainers and losers, allocation.`
      : 'Every Saturday at 10:00 AM IST, sent to your account email.',
  };

  const sendNow = async () => {
    setDigestBusy(true);
    setDigestMsg(null);
    const r = await sendTestDigest();
    setDigestMsg({ ok: r.ok, text: r.message });
    setDigestBusy(false);
  };

  return (
    <Card>
      <h2 className="text-sm font-semibold text-ink mb-4">Notifications</h2>
      <div className="space-y-2">
        {NOTIFICATION_ROWS.map((row) => (
          <div
            key={row.title}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-slate-50 dark:bg-slate-800/40 px-4 py-3"
          >
            <div className="min-w-0 flex-1 flex items-center gap-1.5">
              <span className="text-sm font-medium text-ink">{row.title}</span>
              <InfoTip label={`About ${row.title}`}>{hints[row.title]}</InfoTip>
            </div>
            <div className="flex items-center gap-5">
              {row.channels.map(({ key, label, icon: Icon }) => (
                <div key={key} className="flex items-center gap-2">
                  <Icon size={14} className="text-muted" />
                  <span className="text-xs text-muted">{label}</span>
                  <Toggle
                    checked={prefs[key]}
                    onChange={() => toggle(key)}
                    label={`${label} notifications for ${row.title}`}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {!guest && (
        <div className="mt-4">
          <button
            type="button"
            onClick={sendNow}
            disabled={digestBusy}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-brand-300 hover:underline disabled:opacity-60"
          >
            <Mail size={14} />
            {digestBusy ? 'Sending…' : 'Send digest now'}
          </button>
          {digestMsg && <p className={`text-xs mt-3 ${digestMsg.ok ? 'text-muted' : 'text-red-500'}`}>{digestMsg.text}</p>}
        </div>
      )}
    </Card>
  );
}

/** One labelled row with a toggle, used by the Advanced card. */
function AdvancedRow({ title, hint, checked, onChange }: { title: string; hint?: string; checked: boolean; onChange: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-slate-50 dark:bg-slate-800/40 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{title}</p>
        {hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}
      </div>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

/** Advanced notification controls: what is sent, how sensitive it is, and when it stays quiet. */
function AdvancedNotificationsCard() {
  const adv = useNotificationPreferencesStore((s) => s.advanced);
  const setAdvanced = useNotificationPreferencesStore((s) => s.setAdvanced);
  const marketAlerts = useAlertsStore((s) => s.enabled);
  const setMarketAlerts = useAlertsStore((s) => s.setEnabled);
  const timeCls = 'border border-line bg-white dark:bg-slate-800 text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-50';

  return (
    <Card>
      <div className="flex items-center gap-2 mb-4">
        <Sparkles size={15} className="text-brand-600" />
        <h2 className="text-sm font-semibold text-ink">Advanced notifications</h2>
      </div>

      <div className="space-y-2">
        <AdvancedRow
          title="Market & price alerts"
          checked={marketAlerts}
          onChange={() => setMarketAlerts(!marketAlerts)}
        />
      </div>

      <fieldset disabled={!marketAlerts} className={`mt-5 space-y-5 ${marketAlerts ? '' : 'opacity-50'}`}>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">Daily market summaries</h3>
          <div className="space-y-2">
            <AdvancedRow title="Pre-market (9:00 AM)" checked={adv.sessionPreOpen} onChange={() => setAdvanced({ sessionPreOpen: !adv.sessionPreOpen })} />
            <AdvancedRow title="Market open (9:15 AM)" checked={adv.sessionOpen} onChange={() => setAdvanced({ sessionOpen: !adv.sessionOpen })} />
            <AdvancedRow title="Market close (3:30 PM)" checked={adv.sessionClose} onChange={() => setAdvanced({ sessionClose: !adv.sessionClose })} />
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">Price-move alerts</h3>
          <div className="space-y-2">
            <AdvancedRow title="Index moves" checked={adv.indexMoves} onChange={() => setAdvanced({ indexMoves: !adv.indexMoves })} />
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-slate-50 dark:bg-slate-800/40 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">Holding move threshold</p>
              </div>
              <div className="flex gap-1" role="group" aria-label="Holding move thresholds">
                {HOLDING_MOVE_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={adv.holdingMoveLevels.includes(n)}
                    onClick={() => {
                      const has = adv.holdingMoveLevels.includes(n);
                      // Keep at least one level selected.
                      if (has && adv.holdingMoveLevels.length === 1) return;
                      const next = has ? adv.holdingMoveLevels.filter((l) => l !== n) : [...adv.holdingMoveLevels, n].sort((a, b) => a - b);
                      setAdvanced({ holdingMoveLevels: next });
                    }}
                    className={`h-9 min-w-[3rem] rounded-lg px-3 text-sm font-medium border transition-colors ${
                      adv.holdingMoveLevels.includes(n) ? 'bg-brand-600 border-brand-600 text-white' : 'border-line text-ink hover:bg-surface-hover'
                    }`}
                  >
                    {n}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">Quiet hours (IST)</h3>
          <AdvancedRow
            title="Silence phone pop-ups"
            checked={adv.quietHoursEnabled}
            onChange={() => setAdvanced({ quietHoursEnabled: !adv.quietHoursEnabled })}
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted">
              From
              <input type="time" value={adv.quietStart} disabled={!adv.quietHoursEnabled} onChange={(e) => e.target.value && setAdvanced({ quietStart: e.target.value })} className={timeCls} />
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              To
              <input type="time" value={adv.quietEnd} disabled={!adv.quietHoursEnabled} onChange={(e) => e.target.value && setAdvanced({ quietEnd: e.target.value })} className={timeCls} />
            </label>
          </div>
        </div>
      </fieldset>
    </Card>
  );
}

function NotificationsTab() {
  return (
    <>
      <NotificationsCard />
      <ClosedAppAlertsCard />
      <AdvancedNotificationsCard />
    </>
  );
}

/** Reports: pick what goes in the PDF, preview it, then download. */
function ReportsTab() {
  const { exportHoldings, fileName, hasAssets } = useHoldingsExport();
  const [sections, setSections] = useState<ReportSectionKey[]>(REPORT_SECTIONS.map((x) => x.key));
  const [preview, setPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const [innerH, setInnerH] = useState(0);
  const PAGE = 900;

  useEffect(() => {
    if (!preview || !wrapRef.current) return;
    const el = wrapRef.current;
    const update = () => {
      setScale(Math.min(1, el.clientWidth / PAGE));
      setInnerH(innerRef.current?.offsetHeight ?? 0);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (innerRef.current) ro.observe(innerRef.current);
    return () => ro.disconnect();
  }, [preview]);

  const toggleSection = (k: ReportSectionKey) =>
    setSections((cur) => {
      if (cur.includes(k)) return cur.length === 1 ? cur : cur.filter((x) => x !== k);
      return REPORT_SECTIONS.map((x) => x.key).filter((x) => x === k || cur.includes(x));
    });
  const allSelected = sections.length === REPORT_SECTIONS.length;

  return (
    <>
      <Card>
        <h2 className="text-sm font-semibold text-ink">Holdings file</h2>
        <p className="mt-1 mb-4 text-xs text-muted">
          Excel file with your active holdings and your sold stocks in separate tables. It is the same file as Wealth → Export.
        </p>
        <ExportButton variant="wide" onExport={exportHoldings} fileName={`${fileName}.xlsx`} disabled={!hasAssets} />
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-ink">Portfolio report</h2>
          <button
            type="button"
            onClick={() => setSections(allSelected ? [sections[0]] : REPORT_SECTIONS.map((x) => x.key))}
            className="text-xs font-medium text-brand-600 hover:underline"
          >
            {allSelected ? 'Clear' : 'Select all'}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {REPORT_SECTIONS.map(({ key, label }) => {
            const on = sections.includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => toggleSection(key)}
                className={`inline-flex items-center justify-center sm:justify-start gap-1.5 h-10 sm:h-9 rounded-xl px-3 text-sm font-medium border transition-colors duration-150 ${
                  on
                    ? 'border-brand-600 text-brand-700 bg-brand-600/5 dark:text-brand-300'
                    : 'border-line text-ink hover:bg-surface-hover'
                }`}
              >
                {on && <Check size={14} />}
                {label}
              </button>
            );
          })}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={() => setPreview((v) => !v)}
            className="btn-press inline-flex items-center gap-2 rounded-xl border border-line px-4 h-10 text-sm font-medium text-ink"
          >
            {preview ? <EyeOff size={14} /> : <Eye size={14} />}
            {preview ? 'Hide preview' : 'Preview'}
          </button>
          <button
            type="button"
            onClick={() => setDownloading(true)}
            disabled={downloading}
            className="btn-press inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 h-10 text-sm font-medium text-white disabled:opacity-60"
          >
            <Download size={14} />
            {downloading ? 'Preparing…' : 'Download PDF'}
          </button>
        </div>
      </Card>

      {preview && (
        <Card>
          <div ref={wrapRef} className="w-full overflow-hidden rounded-lg border border-line bg-white" style={{ height: innerH ? innerH * scale : undefined }}>
            <Suspense fallback={<p className="p-6 text-sm text-muted">Loading preview…</p>}>
              <div ref={innerRef} style={{ width: PAGE, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <PortfolioPdfReport reportElementId="portfolio-pdf-report-preview" sections={sections} />
              </div>
            </Suspense>
          </div>
        </Card>
      )}

      {downloading && (
        <Suspense fallback={null}>
          <PortfolioExportModal open={downloading} sections={sections} onClose={() => setDownloading(false)} />
        </Suspense>
      )}
    </>
  );
}

/** Live "1 <compare> = <base><X>" line for the chosen pair of currencies. */
function FxVsDollar({ base, compare }: { base: string; compare: string }) {
  const [rate, setRate] = useState<number | null | undefined>(undefined); // undefined = loading
  const [asOf, setAsOf] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRate(undefined);
    fetchFxRate(compare, base).then((r) => {
      if (cancelled) return;
      setRate(r);
      setAsOf(r ? new Date() : null);
    });
    return () => {
      cancelled = true;
    };
  }, [base, compare, tick]);

  const sym = CURRENCY_SYMBOLS[base] ?? base;
  const fmt = (n: number, d: number) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });

  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
      {rate === undefined ? (
        <p className="text-sm text-muted">Fetching live rate…</p>
      ) : rate === null ? (
        <p className="text-sm text-negative">Couldn't fetch the live rate. Try again.</p>
      ) : (
        <>
          <p className="text-base font-semibold text-ink">
            1 {compare} = {sym}{fmt(rate, 2)}
          </p>
          {asOf && (
            <span className="text-xs text-muted">
              Updated {asOf.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </>
      )}
      <button
        type="button"
        onClick={() => setTick((t) => t + 1)}
        aria-label="Refresh exchange rate"
        className="p-1 rounded-md text-muted hover:text-ink hover:bg-surface-hover transition-colors"
      >
        <RefreshCw size={14} className={rate === undefined ? 'animate-spin' : ''} />
      </button>
    </div>
  );
}

function PreferencesTab() {
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [compareCurrency, setCompareCurrency] = useState('USD');
  return (
    <>
      <Card>
        <h2 className="text-sm font-semibold text-ink mb-4">Base Currency</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:max-w-xl">
          <div className="min-w-0">
            <label className="block text-xs font-medium text-muted mb-1.5">Base currency</label>
            <CurrencySelect value={baseCurrency} onChange={setBaseCurrency} className="w-full border border-line bg-white dark:bg-slate-800 text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-medium text-muted mb-1.5">Compare with</label>
            <CurrencySelect value={compareCurrency} onChange={setCompareCurrency} className="w-full border border-line bg-white dark:bg-slate-800 text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
        </div>
        <FxVsDollar base={baseCurrency} compare={compareCurrency} />
      </Card>
      <GoldRateCard />
      <DisplaySizeCard />
      {/* Laptop: the eye is pinned bottom-right, so there's nothing to configure. */}
      <div className="md:hidden">
        <FloatingEyeCard />
      </div>
      <InstallAppCard />
    </>
  );
}

function ProfilesTab() {
  const user = useAuthStore((s) => s.user);
  // The common photo shown for "All profiles" (same one the All circle uses elsewhere).
  const commonPhoto = useAvatarUrl();
  const profiles = useHouseholdProfilesStore((s) => s.profiles);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const setActiveProfileId = useHouseholdProfilesStore((s) => s.setActiveProfileId);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [colour, setColour] = useState(PROFILE_COLOURS[0]);

  // When there are no profiles yet, this is the very first one — default the
  // name field to the account owner's own name instead of leaving it blank.
  const openAdd = () => {
    if (profiles.length === 0) {
      setName(user?.displayName?.trim() || '');
    }
    setAddOpen(true);
  };

  const [editingProfile, setEditingProfile] = useState<HouseholdProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editColour, setEditColour] = useState(PROFILE_COLOURS[0]);
  // This profile's own photo (undefined = none). Independent of the account photo in the Settings header.
  const [editPhoto, setEditPhoto] = useState<string | undefined>(undefined);
  const [editCropImage, setEditCropImage] = useState<HTMLImageElement | null>(null);
  const [editPhotoError, setEditPhotoError] = useState('');

  // The "default" is whatever the app opens to on a new device: the profile marked as default, or
  // "All profiles" (the combined view) when none is marked.
  const defaultProfileId = profiles.find((p) => p.isDefault)?.id ?? null;
  const allIsDefault = defaultProfileId === null;

  const maxProfiles = 5;
  const canAddMore = profiles.length < maxProfiles;

  // Data created before profiles existed (or before a 2nd profile was
  // added) has no profileId, so it doesn't show up under any specific
  // profile — only in the combined "All Profiles" view. Let the person
  // explicitly claim it for one profile rather than guessing.
  const allAssets = useAssetsStore((s) => s.assets);
  const allLiabilities = useLiabilitiesStore((s) => s.liabilities);
  const allGoals = useGoalsStore((s) => s.goals);
  const allTransactions = useTransactionsStore((s) => s.transactions);
  // "Keep in common" items stay unassigned on purpose: they live only in All profiles and are never nagged about.
  const isOrphan = (x: { profileId?: string; commonOnly?: boolean }) => !x.profileId && !x.commonOnly;
  const isCommon = (x: { profileId?: string; commonOnly?: boolean }) => !x.profileId && !!x.commonOnly;
  const orphanCount =
    allAssets.filter(isOrphan).length +
    allLiabilities.filter(isOrphan).length +
    allGoals.filter(isOrphan).length +
    allTransactions.filter(isOrphan).length;
  const commonCount =
    allAssets.filter(isCommon).length +
    allLiabilities.filter(isCommon).length +
    allGoals.filter(isCommon).length +
    allTransactions.filter(isCommon).length;
  const [showCommon, setShowCommon] = useState(false);
  const [commonBusy, setCommonBusy] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [showOrphans, setShowOrphans] = useState(false);

  // Exactly which records are unassigned, grouped by kind, so the person can see what "Claim this data" will move.
  const inr = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
  const buildGroups = (pick: (x: { profileId?: string; commonOnly?: boolean }) => boolean) => [
    {
      label: 'Assets',
      col: 'assets',
      rows: allAssets
        .filter(pick)
        .map((a) => ({ key: a.id, title: a.name || 'Unnamed asset', detail: inr(a.value) })),
    },
    {
      label: 'Liabilities',
      col: 'liabilities',
      rows: allLiabilities
        .filter(pick)
        .map((l) => ({ key: l.id, title: l.name || 'Unnamed liability', detail: '' })),
    },
    {
      label: 'Goals',
      col: 'goals',
      rows: allGoals
        .filter(pick)
        .map((g) => ({ key: g.id, title: g.name || 'Unnamed goal', detail: `Target ${inr(g.targetAmount)}` })),
    },
    {
      label: 'Transactions',
      col: 'transactions',
      rows: allTransactions
        .filter(pick)
        .map((t) => ({
          key: t.id,
          title: `${t.category || 'Uncategorised'} (${t.type})`,
          detail: `${t.date ? t.date + ' · ' : ''}${inr(t.amount)}`,
        })),
    },
  ].filter((g) => g.rows.length > 0);
  const orphanGroups = buildGroups(isOrphan);
  const commonGroups = buildGroups(isCommon);

  const storeFor = (col: string): { id: string; profileId?: string; commonOnly?: boolean }[] =>
    col === 'assets' ? allAssets : col === 'liabilities' ? allLiabilities : col === 'goals' ? allGoals : allTransactions;
  /** Keep (or stop keeping) the given records in the common view only. */
  const handleCommon = async (col: string, ids: string[], value: boolean) => {
    if (!user || !ids.length) return;
    setCommonBusy(true);
    try {
      await setCommonOnly(user, col, storeFor(col), ids, value);
    } finally {
      setCommonBusy(false);
    }
  };
  const handleCommonAll = async (value: boolean) => {
    for (const g of value ? orphanGroups : commonGroups) await handleCommon(g.col, g.rows.map((r) => r.key), value);
  };

  const handleClaimOrphanData = async (profileId: string) => {
    if (!user) return;
    setClaimingId(profileId);
    try {
      await assignOrphanDataToProfile(user, 'assets', allAssets, profileId);
      await assignOrphanDataToProfile(user, 'liabilities', allLiabilities, profileId);
      await assignOrphanDataToProfile(user, 'goals', allGoals, profileId);
      await assignOrphanDataToProfile(user, 'transactions', allTransactions, profileId);
    } finally {
      setClaimingId(null);
    }
  };

  const countForProfile = (profileId: string) =>
    allAssets.filter((a) => a.profileId === profileId).length +
    allLiabilities.filter((l) => l.profileId === profileId).length +
    allGoals.filter((g) => g.profileId === profileId).length +
    allTransactions.filter((t) => t.profileId === profileId).length;

  const [moveMenuFor, setMoveMenuFor] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);

  const handleMoveData = async (fromProfileId: string, toProfileId: string) => {
    if (!user) return;
    setMoveMenuFor(null);
    setMovingId(fromProfileId);
    try {
      await reassignProfileData(user, 'assets', allAssets, fromProfileId, toProfileId);
      await reassignProfileData(user, 'liabilities', allLiabilities, fromProfileId, toProfileId);
      await reassignProfileData(user, 'goals', allGoals, fromProfileId, toProfileId);
      await reassignProfileData(user, 'transactions', allTransactions, fromProfileId, toProfileId);
    } finally {
      setMovingId(null);
    }
  };

  const handleAdd = async () => {
    if (!user || !name.trim()) return;
    const isFirstProfile = profiles.length === 0;
    const profile: HouseholdProfile = {
      id: crypto.randomUUID(),
      name: name.trim(),
      colour,
      createdAt: Date.now(),
      isDefault: isFirstProfile,
    };
    await upsertDoc(user, 'profiles', profile);
    // Only the very first profile ever created should auto-become active/
    // default. Later ones must be set default explicitly — adding a 2nd,
    // 3rd, etc. profile should never silently bump the current default.
    if (isFirstProfile) setActiveProfileId(profile.id);
    setAddOpen(false);
    setName('');
    setColour(PROFILE_COLOURS[0]);
  };

  const openEdit = (p: HouseholdProfile) => {
    setEditingProfile(p);
    setEditName(p.name);
    setEditColour(p.colour);
    setEditPhoto(p.photo);
    setEditCropImage(null);
    setEditPhotoError('');
  };

  const handleEditPhotoFile = async (file: File | null) => {
    if (!file) return;
    setEditPhotoError('');
    try {
      setEditCropImage(await loadImageFromFile(file));
    } catch (err) {
      setEditPhotoError(err instanceof Error ? err.message : 'Could not read that image.');
    }
  };

  const handleSaveEdit = async () => {
    if (!user || !editingProfile || !editName.trim()) return;
    const updated: HouseholdProfile = { ...editingProfile, name: editName.trim(), colour: editColour, photo: editPhoto };
    await upsertDoc(user, 'profiles', updated);
    setEditingProfile(null);
  };

  const handleSetDefault = async (id: string | null) => {
    setActiveProfileId(id);
    if (!user) return;
    // Persisted account-wide (not just this device), so any other device
    // signing into this account opens straight to this profile too.
    await setDefaultProfile(user, profiles.map((p) => p.id), id);
  };

  // The list people see: every profile, with "All profiles" (null) at its saved slot.
  const rowsInOrder: (HouseholdProfile | null)[] = (() => {
    const rows: (HouseholdProfile | null)[] = [...profiles];
    if (profiles.length > 1) rows.splice(allSlotOf(profiles), 0, null);
    return rows;
  })();

  // Drag-to-reorder: while a row is being dragged the new order lives in `draftIds`; on drop it is saved
  // (profile `order` + where "All profiles" sits) and drives the avatar stack.
  const [draftIds, setDraftIds] = useState<string[] | null>(null);
  const draftRef = useRef<string[] | null>(null);
  const viewIds = draftIds ?? rowsInOrder.map((r) => (r ? r.id : 'ALL'));
  const onReorder = (ids: string[]) => {
    draftRef.current = ids;
    setDraftIds(ids);
  };
  const commitOrder = async () => {
    const ids = draftRef.current;
    draftRef.current = null;
    if (!user || !ids) {
      setDraftIds(null);
      return;
    }
    const slot = ids.indexOf('ALL');
    const ordered = ids
      .filter((id) => id !== 'ALL')
      .map((id) => profiles.find((p) => p.id === id))
      .filter((p): p is HouseholdProfile => !!p);
    try {
      await Promise.all(
        ordered.map((prof, idx) =>
          prof.order === idx && prof.allSlot === slot ? null : upsertDoc(user, 'profiles', { ...prof, order: idx, allSlot: slot })
        )
      );
    } finally {
      setDraftIds(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    const gone = profiles.find((p) => p.id === id);
    const wasActive = activeProfileId === id;
    await removeDoc(user, 'profiles', id);
    if (gone)
      toast.undo('Profile deleted', () => {
        void upsertDoc(user, 'profiles', gone);
        if (wasActive) setActiveProfileId(gone.id);
      });
    if (activeProfileId === id) {
      const remaining = profiles.filter((p) => p.id !== id);
      setActiveProfileId(remaining[0]?.id ?? null);
    }
  };

  const [pendingDeleteProfile, setPendingDeleteProfile] = useState<HouseholdProfile | null>(null);
  const confirmDeleteProfile = async () => {
    if (!pendingDeleteProfile) return;
    await handleDelete(pendingDeleteProfile.id);
    setPendingDeleteProfile(null);
  };

  return (
    <>
      <Card>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-ink">Family Profiles</h2>
          </div>
          <Users size={16} className="text-slate-600" />
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 mb-4">
          Manage your profiles. Each profile has its own assets, liabilities, transactions, and goals.{' '}
          {profiles.length}/{maxProfiles} profiles
        </p>

        {orphanCount > 0 && (
          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/40 rounded-xl px-4 py-3 mb-4">
            <div className="flex items-start gap-2">
              <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {orphanCount} item{orphanCount === 1 ? '' : 's'} of your data isn't assigned to any profile yet, so it
                  only shows up in "All Profiles", not under a specific one. Use "Claim this data" on the profile it
                  belongs to below. Items that should stay shared (joint accounts, family money) can be kept in common only.
                </p>
                <button
                  type="button"
                  disabled={commonBusy}
                  onClick={() => void handleCommonAll(true)}
                  className="mt-2 mr-3 rounded-full border border-amber-300 bg-white/70 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-white disabled:opacity-50 dark:border-amber-800 dark:bg-black/20 dark:text-amber-100"
                >
                  Keep all in common
                </button>
                <button
                  type="button"
                  onClick={() => setShowOrphans((v) => !v)}
                  className="mt-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 underline underline-offset-2"
                >
                  {showOrphans ? 'Hide items' : 'Show which items'}
                </button>
                {showOrphans && (
                  <div className="mt-3 space-y-3">
                    {orphanGroups.map((g) => (
                      <div key={g.label}>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200 mb-1">
                          {g.label} ({g.rows.length})
                        </p>
                        <ul className="rounded-lg bg-white/60 dark:bg-black/20 divide-y divide-amber-200/70 dark:divide-amber-900/40">
                          {g.rows.map((r) => (
                            <li key={r.key} className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs text-amber-900 dark:text-amber-100">
                              <span className="truncate">{r.title}</span>
                              <span className="flex shrink-0 items-center gap-2">
                                {r.detail && <span className="tabular-nums opacity-80">{r.detail}</span>}
                                <button
                                  type="button"
                                  disabled={commonBusy}
                                  onClick={() => void handleCommon(g.col, [r.key], true)}
                                  className="rounded-full border border-amber-300 px-2 py-0.5 text-[11px] font-semibold hover:bg-white/80 disabled:opacity-50 dark:border-amber-800"
                                >
                                  Keep in common
                                </button>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <Reorder.Group as="div" axis="y" values={viewIds} onReorder={onReorder} className="space-y-2.5 mb-5">
          {viewIds.map((vid) => {
            const p = vid === 'ALL' ? null : profiles.find((x) => x.id === vid);
            if (vid !== 'ALL' && !p) return null;
            const rowCls =
              'rounded-2xl border border-line bg-surface px-3 py-3 sm:px-4 flex flex-wrap items-center gap-x-3 gap-y-3 transition-colors hover:border-slate-300';
            const mainCls = 'flex items-center gap-3 min-w-0 flex-1 basis-52';
            const actionsCls =
              'flex items-center gap-2 flex-wrap max-sm:w-full max-sm:border-t max-sm:border-line-soft max-sm:pt-3';
            const pillCls =
              'h-8 px-3 rounded-full border border-line text-xs font-semibold text-ink-2 hover:border-brand-600 hover:text-brand-700 hover:bg-brand-50/60 dark:hover:text-brand-300 disabled:opacity-50 transition-colors whitespace-nowrap';
            const iconBtn =
              'h-8 w-8 rounded-full grid place-items-center text-slate-500 hover:bg-surface-hover transition-colors';
            const defaultBadge = (
              <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-500/15 px-2 py-0.5 rounded-full">
                Default
              </span>
            );
            if (!p) {
              return (
                <DragRow key="ALL" id="ALL" onDrop={commitOrder} draggable={viewIds.length > 1}>
                  {(handle) => (
                    <div className={rowCls}>
                      <div className={mainCls}>
                        {handle}
                        <span className="keep-round h-10 w-10 rounded-full bg-slate-400 text-white grid place-items-center shrink-0 overflow-hidden">
                          {commonPhoto ? (
                            <img src={commonPhoto} alt="" className="keep-round h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <Users size={18} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-ink">All profiles</span>
                            {allIsDefault && defaultBadge}
                          </div>
                          <p className="text-xs text-muted mt-0.5">Everyone combined</p>
                        </div>
                      </div>
                      {!allIsDefault && (
                        <div className={actionsCls}>
                          <button onClick={() => handleSetDefault(null)} className={pillCls}>
                            Set default
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </DragRow>
              );
            }
            const isDefault = p.id === defaultProfileId;
            const itemCount = countForProfile(p.id);
            const otherProfiles = profiles.filter((other) => other.id !== p.id);
            return (
              <DragRow key={p.id} id={p.id} onDrop={commitOrder} draggable={viewIds.length > 1}>
                {(handle) => (
                  <div className={rowCls}>
                    <div className={mainCls}>
                      {handle}
                      <ProfileAvatar profile={p} className="h-10 w-10 rounded-full text-sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-ink truncate">{p.name}</span>
                          {isDefault && defaultBadge}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {itemCount} item{itemCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    <div className={actionsCls}>
                      {orphanCount > 0 && (
                        <button
                          onClick={() => handleClaimOrphanData(p.id)}
                          disabled={claimingId === p.id}
                          className="h-8 px-3 rounded-full border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-900/50 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                        >
                          {claimingId === p.id ? 'Claiming…' : 'Claim this data'}
                        </button>
                      )}
                      {itemCount > 0 && otherProfiles.length > 0 && (
                        <div className="relative">
                          <button
                            onClick={() => setMoveMenuFor(moveMenuFor === p.id ? null : p.id)}
                            disabled={movingId === p.id}
                            className={pillCls}
                          >
                            {movingId === p.id ? 'Moving…' : 'Move data to…'}
                          </button>
                          {moveMenuFor === p.id && (
                            <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 z-20 bg-surface border border-line rounded-xl shadow-lg py-1 min-w-[160px]">
                              {otherProfiles.map((target) => (
                                <button
                                  key={target.id}
                                  onClick={() => handleMoveData(p.id, target.id)}
                                  className="w-full flex items-center gap-2 text-left px-3 py-2 text-sm text-ink-2 hover:bg-surface-hover"
                                >
                                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: target.colour }} />
                                  {target.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      {!isDefault && (
                        <button onClick={() => handleSetDefault(p.id)} className={pillCls}>
                          Set default
                        </button>
                      )}
                      <span className="flex items-center gap-1 ml-auto">
                        <button
                          onClick={() => openEdit(p)}
                          className={`${iconBtn} hover:text-brand-600`}
                          aria-label={`Edit ${p.name}`}
                          title="Edit"
                        >
                          <Pencil size={15} />
                        </button>
                        {!isDefault && (
                          <button
                            onClick={() => setPendingDeleteProfile(p)}
                            className={`${iconBtn} text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600`}
                            aria-label={`Delete ${p.name}`}
                            title="Delete"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </DragRow>
            );
          })}
        </Reorder.Group>

        {canAddMore ? (
          <button
            onClick={openAdd}
            className="flex items-center gap-2 text-brand-600 dark:text-brand-300 hover:text-brand-700 text-sm font-medium"
          >
            <Plus size={16} /> Add Profile
          </button>
        ) : (
          <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/50 border border-line rounded-xl px-4 py-3">
            <div className="flex items-center gap-2">
              <Users size={16} className="text-slate-600" />
              <p className="text-xs text-slate-600 dark:text-slate-300">
                You've reached the {maxProfiles}-profile limit for a single account.
              </p>
            </div>
          </div>
        )}

        {commonCount > 0 && (
          <div className="mt-4 rounded-xl border border-line bg-surface-muted px-4 py-3">
            <div className="flex items-start gap-2">
              <Users size={15} className="mt-0.5 shrink-0 text-slate-600" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-2">
                  <span className="font-semibold text-ink">Common data ({commonCount}).</span> These items stay in "All profiles" only and are never moved to a member by "Claim this data".
                </p>
                <div className="mt-1.5 flex items-center gap-3">
                  <button type="button" onClick={() => setShowCommon((v) => !v)} className="text-xs font-semibold text-ink underline underline-offset-2">
                    {showCommon ? 'Hide items' : 'Show which items'}
                  </button>
                  <button type="button" disabled={commonBusy} onClick={() => void handleCommonAll(false)} className="text-xs font-semibold text-muted underline underline-offset-2 hover:text-ink disabled:opacity-50">
                    Undo all
                  </button>
                </div>
                {showCommon && (
                  <div className="mt-3 space-y-3">
                    {commonGroups.map((g) => (
                      <div key={g.label}>
                        <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">{g.label} ({g.rows.length})</p>
                        <ul className="divide-y divide-line-soft rounded-lg bg-surface">
                          {g.rows.map((r) => (
                            <li key={r.key} className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs text-ink">
                              <span className="truncate">{r.title}</span>
                              <span className="flex shrink-0 items-center gap-2">
                                {r.detail && <span className="tabular-nums text-muted">{r.detail}</span>}
                                <button type="button" disabled={commonBusy} onClick={() => void handleCommon(g.col, [r.key], false)} className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold hover:bg-surface-muted disabled:opacity-50">
                                  Undo
                                </button>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Profile">
        <div className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-muted mb-1.5 block">Name<RequiredMark /></span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dad, Mom, Priya"
              className="w-full border border-line bg-white dark:bg-slate-800 text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </label>
          <div>
            <span className="text-xs font-medium text-muted mb-1.5 block">Colour</span>
            <div className="flex flex-wrap gap-2">
              {PROFILE_COLOURS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColour(c)}
                  className={`w-8 h-8 rounded-full ${colour === c ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900' : ''}`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          <button
            onClick={handleAdd}
            disabled={!name.trim()}
            className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-medium"
          >
            Save Profile
          </button>
        </div>
      </Modal>

      <Modal open={!!editingProfile} onClose={() => setEditingProfile(null)} title="Edit Profile">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <label className="relative cursor-pointer shrink-0" aria-label="Change profile photo">
              <ProfileAvatar
                profile={{ name: editName || editingProfile?.name || '?', colour: editColour, photo: editPhoto }}
                className="h-16 w-16 rounded-full text-xl"
              />
              <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-full bg-brand-600 text-white grid place-items-center border-2 border-surface">
                <Camera size={12} />
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleEditPhotoFile(file);
                  e.target.value = '';
                }}
              />
            </label>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">Profile photo</p>
              <p className="text-xs text-muted mt-0.5">Only for this profile.</p>
              <div className="flex items-center gap-3 mt-1.5">
                <label className="text-xs font-semibold text-brand-700 dark:text-brand-300 cursor-pointer hover:underline">
                  {editPhoto ? 'Change' : 'Upload'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      void handleEditPhotoFile(file);
                      e.target.value = '';
                    }}
                  />
                </label>
                {editPhoto && (
                  <button
                    type="button"
                    onClick={() => setEditPhoto(undefined)}
                    className="text-xs font-semibold text-red-500 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
          {editPhotoError && <p className="text-xs text-red-500">{editPhotoError}</p>}
          <label className="block">
            <span className="text-xs font-medium text-muted mb-1.5 block">Name<RequiredMark /></span>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="e.g. Dad, Mom, Priya"
              className="w-full border border-line bg-white dark:bg-slate-800 text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </label>
          <div>
            <span className="text-xs font-medium text-muted mb-1.5 block">Colour</span>
            <div className="flex flex-wrap gap-2">
              {PROFILE_COLOURS.map((c) => (
                <button
                  key={c}
                  onClick={() => setEditColour(c)}
                  className={`w-8 h-8 rounded-full ${editColour === c ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900' : ''}`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          <button
            onClick={handleSaveEdit}
            disabled={!editName.trim()}
            className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-medium"
          >
            Save Changes
          </button>
        </div>
      </Modal>

      <AvatarCropModal
        open={!!editCropImage}
        image={editCropImage}
        onCancel={() => setEditCropImage(null)}
        onConfirm={(dataUrl) => {
          setEditPhoto(dataUrl);
          setEditCropImage(null);
        }}
      />

      <ConfirmDeleteModal
        open={!!pendingDeleteProfile}
        onClose={() => setPendingDeleteProfile(null)}
        onConfirm={confirmDeleteProfile}
        title="Delete this profile?"
        description={
          <>
            This will permanently delete the <strong>{pendingDeleteProfile?.name}</strong> profile. Data already
            assigned to it will remain but become unassigned. This can't be undone.
          </>
        }
      />
    </>
  );
}

/** Settings > Shortcuts: the keyboard shortcuts the app understands. */
function ShortcutsTab() {
  return (
    <div className="space-y-6">
      {SHORTCUT_GROUPS.map((group) => (
        <Card key={group.title}>
          <h2 className="text-sm font-semibold text-ink mb-1">{group.title}</h2>
          <ul className="divide-y divide-line-soft">
            {group.items.map((it) => (
              <li key={it.label} className="flex items-center justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{it.label}</p>
                  <p className="text-xs text-muted mt-0.5">{it.description}</p>
                </div>
                <div className="shrink-0 flex items-center gap-1.5">
                  {it.keys.map((k, i) => (
                    <span key={k} className="inline-flex items-center gap-1.5">
                      {i > 0 && <span className="text-xs text-faint">+</span>}
                      <kbd className="min-w-[2rem] rounded-lg border border-line border-b-2 bg-surface-muted px-2.5 py-1 text-center font-sans text-[13px] font-semibold text-ink-2">
                        {k}
                      </kbd>
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      <div className="flex items-center gap-1.5 px-1 text-xs text-muted">
        <InfoTip size={16} label="About keyboard shortcuts">
          Shortcuts work on a computer with a keyboard. On a Mac, use Cmd in place of Ctrl (Cmd+Q is kept by the
          browser, so Settings has no shortcut there). Ctrl+A, Ctrl+Shift+S and Alt+N are ignored while you are typing in a box, and
          no shortcut fires while a dialog is open.
        </InfoTip>
        <span>About shortcuts</span>
      </div>
    </div>
  );
}

function DataTab() {
  const user = useAuthStore((s) => s.user);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [status, setStatus] = useState<'idle' | 'deleting' | 'error'>('idle');

  const assets = useAssetsStore((s) => s.assets);
  const liabilities = useLiabilitiesStore((s) => s.liabilities);
  const goals = useGoalsStore((s) => s.goals);
  const transactions = useTransactionsStore((s) => s.transactions);
  const snapshots = useSnapshotsStore((s) => s.snapshots);
  const budgets = useBudgetStore((s) => s.items);
  const financialProfile = useFinancialProfileStore((s) => s.profile);
  const profiles = useHouseholdProfilesStore((s) => s.profiles);

  const [pendingRestore, setPendingRestore] = useState<AurafinBackup | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const [restoreStatus, setRestoreStatus] = useState<'idle' | 'restoring' | 'done'>('idle');

  const closeModal = () => {
    setConfirmOpen(false);
    setConfirmText('');
    setStatus('idle');
  };

  const handleDeleteAll = async () => {
    if (!user || confirmText !== 'DELETE') return;
    setStatus('deleting');
    try {
      await deleteAllUserData(user);
      closeModal();
    } catch {
      setStatus('error');
    }
  };

  const handleDownloadBackup = () => {
    const backup = buildBackup({
      assets,
      liabilities,
      goals,
      transactions,
      snapshots,
      budgets,
      financialProfile,
      profiles,
    });
    downloadBackupJson(backup);
  };

  const handlePickBackupFile = async (file: File | null) => {
    if (!file) return;
    setRestoreError('');
    try {
      const backup = await readBackupFile(file);
      setPendingRestore(backup);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : "Couldn't read that file.");
    }
  };

  const closeRestoreModal = () => {
    setPendingRestore(null);
    setRestoreStatus('idle');
    setRestoreError('');
  };

  const handleConfirmRestore = async () => {
    if (!user || !pendingRestore) return;
    setRestoreStatus('restoring');
    try {
      const { data } = pendingRestore;
      if (data.assets?.length) await bulkUpsertDocs(user, 'assets', data.assets);
      if (data.liabilities?.length) await bulkUpsertDocs(user, 'liabilities', data.liabilities);
      if (data.goals?.length) await bulkUpsertDocs(user, 'goals', data.goals);
      if (data.transactions?.length) await bulkUpsertDocs(user, 'transactions', data.transactions);
      if (data.snapshots?.length) await bulkUpsertDocs(user, 'snapshots', data.snapshots);
      if (data.budgets?.length) await bulkUpsertDocs(user, 'budgets', data.budgets);
      if (data.profiles?.length) await bulkUpsertDocs(user, 'profiles', data.profiles);
      if (data.financialProfile?.[0]) await upsertDoc(user, 'financialProfile', data.financialProfile[0]);
      setRestoreStatus('done');
    } catch {
      setRestoreError('Something went wrong while restoring. Please try again.');
      setRestoreStatus('idle');
    }
  };

  return (
    <>
      <Card>
        <h2 className="text-sm font-semibold text-ink mb-1">Backup</h2>
        <p className="text-xs text-muted mb-4">
          Keep a backup file of your account that comes in handy when switching devices.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 border border-line rounded-xl p-4">
            <h3 className="text-sm font-semibold text-ink">Download backup</h3>
            <button
              onClick={handleDownloadBackup}
              className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors mt-3 bg-brand-600 hover:bg-brand-700 text-white"
            >
              <Download size={16} />
              Download Backup
            </button>
          </div>

          <div className="flex-1 border border-line rounded-xl p-4">
            <h3 className="text-sm font-semibold text-ink">Restore from backup</h3>
            <label className="mt-3 inline-flex items-center gap-2 border border-line text-ink-2 hover:bg-surface-hover px-4 py-2 rounded-lg text-sm font-medium cursor-pointer">
              <Upload size={16} />
              Choose Backup File
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  handlePickBackupFile(file);
                  e.target.value = '';
                }}
              />
            </label>
            {restoreError && !pendingRestore && <p className="text-xs text-red-500 mt-2">{restoreError}</p>}
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-ink mb-4">Data</h2>

        <div className="flex gap-3 border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 rounded-xl p-4">
          <AlertTriangle size={20} className="text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-red-600 dark:text-red-400">Delete all data</h3>
            <p className="text-xs text-muted mt-1">
              Permanently removes everything in your account. This cannot be undone.
            </p>
            <button
              onClick={() => setConfirmOpen(true)}
              className="mt-3 flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-medium"
            >
              <Trash2 size={16} />
              Delete All Data
            </button>
          </div>
        </div>
      </Card>

      <Modal open={!!pendingRestore} onClose={closeRestoreModal} title="Restore this backup?">
        {pendingRestore && (
          <>
            <p className="text-sm text-muted mb-4">
              This backup was made on <strong>{formatDateTime(pendingRestore.exportedAt)}</strong> and
              contains <strong>{countBackupItems(pendingRestore)}</strong> item{countBackupItems(pendingRestore) === 1 ? '' : 's'}.
              They'll be added into <strong>{user?.email}</strong> — anything already in your account stays as is,
              and items with the same ID as ones already in your account will be overwritten with the backup's version.
            </p>
            {restoreError && <p className="text-xs text-red-500 mb-4">{restoreError}</p>}
            {restoreStatus === 'done' ? (
              <div className="flex gap-3">
                <button
                  onClick={closeRestoreModal}
                  className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors flex-1 bg-brand-600 hover:bg-brand-700 text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="flex gap-3">
                <button
                  onClick={closeRestoreModal}
                  className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmRestore}
                  disabled={restoreStatus === 'restoring'}
                  className="flex-1 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white py-2.5 rounded-lg text-sm font-medium"
                >
                  {restoreStatus === 'restoring' ? 'Restoring...' : 'Restore'}
                </button>
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal open={confirmOpen} onClose={closeModal} title="Delete all data?">
        <p className="text-sm text-muted mb-4">
          This will permanently delete <strong>all</strong> assets, liabilities, goals, transactions,
          and snapshots for <strong>{user?.email}</strong>. This action cannot be undone.
        </p>
        <label className="block mb-4">
          <span className="text-xs font-medium text-muted mb-1.5 block">
            Type <strong>DELETE</strong> to confirm<RequiredMark />
          </span>
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            className="w-full border border-line bg-white dark:bg-slate-800 text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </label>
        {status === 'error' && (
          <p className="text-xs text-red-500 mb-4">Something went wrong. Please try again.</p>
        )}
        <div className="flex gap-3">
          <button
            onClick={closeModal}
            className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            onClick={handleDeleteAll}
            disabled={confirmText !== 'DELETE' || status === 'deleting'}
            className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-medium"
          >
            {status === 'deleting' ? 'Deleting...' : 'Delete Everything'}
          </button>
        </div>
      </Modal>
    </>
  );
}

const MENU_ENTRIES_KEY = 'aurafin-settings-menu-entries';
function menuEntries(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(MENU_ENTRIES_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
let menuEntriesMemory: string[] = [];
function wasMenuEntry(key: string): boolean {
  return menuEntriesMemory.includes(key) || menuEntries().includes(key);
}
function rememberMenuEntry(key: string) {
  if (wasMenuEntry(key)) return;
  menuEntriesMemory = [...menuEntriesMemory, key].slice(-50);
  try {
    sessionStorage.setItem(MENU_ENTRIES_KEY, JSON.stringify([...menuEntries(), key].slice(-50)));
  } catch {
    /* storage unavailable: the in-memory list still covers this visit */
  }
}

// The address the Settings menu was last showing on (phones). A refresh from the "New version" notice
// reloads onto the same address but starts a brand-new history entry, so the entry-key memory above is
// lost and a bare `?tab=` would be mistaken for a deep link, opening Basic details instead of the menu
// the person was looking at. This remembers "the menu was on screen at this address" across that reload.
const MENU_URL_KEY = 'aurafin:settingsMenuUrl';
function currentSettingsUrl(): string {
  const u = new URL(window.location.href);
  u.searchParams.delete('_r');
  return u.pathname + u.search;
}
function wasMenuUrl(): boolean {
  try {
    return sessionStorage.getItem(MENU_URL_KEY) === currentSettingsUrl();
  } catch {
    return false;
  }
}
function setMenuUrl(showingMenu: boolean) {
  try {
    if (showingMenu) sessionStorage.setItem(MENU_URL_KEY, currentSettingsUrl());
    else sessionStorage.removeItem(MENU_URL_KEY);
  } catch {
    /* storage unavailable: only the reload case loses the menu */
  }
}

export default function Settings() {
  const location = useLocation();
  const initialTab = (location.state as { tab?: Tab } | null)?.tab;
  const [tab] = useUrlTab<Tab>(
    TABS.map((t) => t.key),
    initialTab && TABS.some((t) => t.key === initialTab) ? initialTab : 'basic'
  );

  // Phones show the menu first and one section at a time; desktop shows both side by side.
  // Phones: the menu and an open section are two separate history entries,
  // told apart by `open=1` in the URL. Opening a row pushes a new entry, so the
  // phone's Back button (or the arrow at the top) returns to the menu instead of
  // landing on some other section. Desktop ignores `open`.
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // Arriving straight at a section (a link, a refresh, or "go to Profiles")
  // shows that section; the entry is then tagged open=1 so Back leaves it normally.
  // The menu's own URL also carries ?tab= (useUrlTab adds it), so a bare ?tab= is not enough to call
  // something a deep link: coming Back to the menu (e.g. from "New version") would open Basic details.
  // History entries that showed the menu are remembered by their key and are never treated as deep links.
  const [deepLinked, setDeepLinked] = useState(
    () => !!initialTab || (searchParams.has('tab') && searchParams.get('open') !== '1' && !wasMenuEntry(location.key) && !wasMenuUrl())
  );
  useEffect(() => {
    if (!deepLinked) return;
    setSearchParams({ tab, open: '1' }, { replace: true });
    setDeepLinked(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mobileOpen = searchParams.get('open') === '1' || deepLinked;
  useEffect(() => {
    if (!mobileOpen) rememberMenuEntry(location.key);
    setMenuUrl(!mobileOpen);
  }, [location.key, location.search, mobileOpen]);
  // Leaving Settings through the app (not a reload) forgets the menu address, so a later link is a real deep link.
  useEffect(() => () => setMenuUrl(false), []);
  const openedFromMenu = useRef(false);
  const logout = useAuthStore((s) => s.logout);
  const [loggingOut, setLoggingOut] = useState(false);
  const doLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setLoggingOut(false);
      toast.error('Could not log out. Please check your connection and try again.');
    }
  };

  const openItem = (key: Tab) => {
    openedFromMenu.current = true;
    // No manual scrollTo here: scrolling to the top while still on the menu entry made
    // that entry remember "top", so Back landed at the top of the menu. The router-level
    // scroll handling (useScrollRestoration) already starts the new section at the top and
    // returns the menu to exactly where it was left on Back.
    setSearchParams({ tab: key, open: '1' });
  };
  const backToMenu = () => {
    if (openedFromMenu.current) {
      openedFromMenu.current = false;
      navigate(-1);
    } else {
      setSearchParams({ tab }, { replace: true });
    }
  };
  const currentLabel = TABS.find((t) => t.key === tab)?.label ?? '';

  // Laptop: both boxes end where the menu's Notifications row does, and each scrolls on its own.
  // The footer sits below them, reached by scrolling the page.
  const menuRef = useRef<HTMLElement>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const panesHeight = useMenuHeight(menuRef);
  // A newly picked section starts at its top; the menu keeps its own scroll position.
  useEffect(() => {
    sectionRef.current?.scrollTo(0, 0);
  }, [tab]);

  return (
    <div className="space-y-5">
      <div className={mobileOpen ? 'hidden md:block' : ''}>
      <PageHeader
        title="Settings"
      />
      </div>

      <div
        style={{ height: panesHeight }}
        className="grid grid-cols-1 md:grid-cols-[340px_1fr] md:grid-rows-[minmax(0,1fr)] gap-6 items-start"
      >
        <div
          className={`min-w-0 max-w-full md:max-h-full md:flex md:flex-col md:min-h-0 ${mobileOpen ? 'hidden md:block' : 'menu-slide-in'}`}
        >
          <nav ref={menuRef} className="relative bg-surface rounded-2xl border border-line overflow-hidden flex flex-col w-full md:min-h-0 md:overflow-y-auto md:[&>*]:shrink-0">
            <ProfileHeader />
            {NAV_ITEMS.map((t) => {
              const active = tab === t.key;
              const Icon = NAV_ICONS[t.key];
              return (
                <button
                  key={t.key}
                  type="button"
                  data-menu-end={t.key === 'notifications' ? '' : undefined}
                  onClick={() => openItem(t.key)}
                  className={`press-row w-full text-left px-5 h-16 border-t border-line text-[15px] flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'font-normal text-slate-600 hover:bg-surface-hover hover:text-ink md:bg-surface-muted md:text-ink md:font-semibold'
                      : 'font-normal text-slate-600 hover:bg-surface-hover hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-ink">
                      <Icon size={18} strokeWidth={1.75} />
                    </span>
                    {t.label}
                  </span>
                  <ChevronRight size={16} className="press-chevron text-faint shrink-0" />
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => navigate('/whats-new')}
              className="press-row w-full text-left px-5 h-16 border-t border-line text-[15px] font-normal text-slate-600 hover:bg-surface-hover hover:text-ink flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-ink">
                  <RefreshCw size={18} strokeWidth={1.75} />
                  <UpdateDot className="-top-0.5 -right-0.5" />
                </span>
                New version
              </span>
              <ChevronRight size={16} className="press-chevron text-faint shrink-0" />
            </button>
            {/* Log out at the bottom of Settings (phones and laptops): it is where people look for it. */}
            <button
              type="button"
              onClick={() => void doLogout()}
              disabled={loggingOut}
              className="press-row w-full text-left px-5 h-16 border-t border-line text-[15px] font-medium text-negative hover:bg-surface-hover flex items-center gap-3 transition-colors disabled:opacity-60"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-negative-soft text-negative">
                <LogOut size={18} strokeWidth={1.75} />
              </span>
              {loggingOut ? 'Logging out…' : 'Log out'}
            </button>
          </nav>
        </div>

        <div
          ref={sectionRef}
          className={`space-y-6 min-w-0 md:h-full md:overflow-y-auto md:rounded-2xl ${mobileOpen ? 'section-slide-in' : 'hidden md:block'}`}
        >
          <button
            type="button"
            onClick={backToMenu}
            className="md:hidden inline-flex items-center gap-2 text-[15px] font-semibold text-ink py-1 mb-3"
          >
            <ArrowLeft size={18} />
            {currentLabel}
          </button>
          {tab === 'basic' && <BasicDetailsCard />}
          {tab === 'reports' && <ReportsTab />}
          {tab === 'password' && <SetPasswordCard />}
          {tab === 'pin' && <AppLockCard />}
          {tab === 'shared' && <SharedAccessCard />}
          {tab === 'preferences' && <PreferencesTab />}
          {tab === 'notifications' && <NotificationsTab />}
          {tab === 'profiles' && <ProfilesTab />}
          {tab === 'data' && <DataTab />}
          {tab === 'shortcuts' && <ShortcutsTab />}
        </div>
      </div>

      <footer className="flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-line-soft pt-4 text-xs text-faint">
        <span>Developed by Bhuvanesh S</span>
        <button type="button" onClick={() => openContactLink()} className="text-muted hover:text-ink hover:underline">
          Contact us
        </button>
        <button type="button" onClick={() => openSupportMail('Aurafin support')} className="text-muted hover:text-ink hover:underline">
          Support
        </button>
      </footer>
    </div>
  );
}


/** One draggable row of the profile list: the ⋮ handle starts the drag, so buttons in the row still tap normally. */
function DragRow({
  id,
  onDrop,
  draggable,
  children,
}: {
  id: string;
  onDrop: () => void;
  draggable: boolean;
  children: (handle: ReactNode) => ReactNode;
}) {
  const controls = useDragControls();
  const handle = draggable ? (
    <button
      type="button"
      aria-label="Drag to reorder"
      title="Drag to reorder"
      onPointerDown={(e) => {
        e.preventDefault();
        controls.start(e);
      }}
      className="touch-none select-none cursor-grab active:cursor-grabbing -ml-1.5 p-1 rounded text-slate-400 hover:text-brand-600 shrink-0"
    >
      <MoreVertical size={16} />
    </button>
  ) : null;
  return (
    <Reorder.Item
      as="div"
      value={id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      whileDrag={{ scale: 1.02, boxShadow: '0 10px 28px rgba(0,0,0,0.16)', zIndex: 20 }}
      transition={{ type: 'spring', stiffness: 600, damping: 45, mass: 0.6 }}
      className="relative"
    >
      {children(handle)}
    </Reorder.Item>
  );
}
