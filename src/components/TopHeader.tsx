import { useTopbarMenuFlag } from '../hooks/useTopbarMenuFlag';
import RefreshBar from './RefreshBar';
import { SHORTCUT_HINT } from '../config/shortcuts';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun, Globe, Eye, EyeOff, ChevronDown, MoreVertical, LogOut, BookOpen } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useAvatarUrl } from '../hooks/useAvatarUrl';
import { useDisplayName } from '../hooks/useDisplayName';
import { useUiStore } from '../store/uiStore';
import { toast } from '../store/toastStore';
import QuickAddMenu from './QuickAddMenu';
import LockButton from './LockButton';
import AppLogo from './AppLogo';
import GlobalSearch from './GlobalSearch';
import NotificationBell from './NotificationBell';
import MarketTicker, { MarketTickerMarquee } from './MarketTicker';
import { IconButton } from './ui';
import UpdateDot from './UpdateDot';
import { inToast } from '../utils/toastGuard';
import { isViewOnly } from '../utils/viewOnly';
import { notifyViewOnly } from '../utils/viewOnlyNotice';
import { AddStub, BellStub, SearchStub } from './ViewOnlyStubs';

// A share link looks identical to the real app; the controls that need an account only show a notice.
const VIEW_ONLY = isViewOnly();

const menuPanel =
  'animate-menu-in absolute right-0 mt-2 bg-surface border border-line rounded-xl shadow-lg overflow-hidden z-30';
const menuItem =
  'w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-ink-2 hover:bg-surface-hover text-left';

/** The sticky 56px top bar. Desktop: search icon · add · privacy/theme/notifications · account.
 *  Mobile: brand + profile on the left, search / privacy / overflow menu on the right. */
export default function TopHeader() {
  const logout = useAuthStore((s) => s.logout);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const togglePrivacy = useUiStore((s) => s.togglePrivacy);
  const navigate = useNavigate();
  const location = useLocation();

  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  // Profile / overflow menus must show above an open page panel, not behind it.
  useTopbarMenuFlag(profileOpen || mobileMenuOpen);

  // Logs out immediately (no confirmation). Fades a full-screen overlay in
  // first, then flips the real auth state — so leaving the app reads as a
  // smooth log out instead of an abrupt cut to the Login screen.
  const handleLogout = () => {
    if (VIEW_ONLY) {
      setProfileOpen(false);
      setMobileMenuOpen(false);
      notifyViewOnly('Log out');
      return;
    }
    if (signingOut) return;
    setProfileOpen(false);
    setMobileMenuOpen(false);
    setSigningOut(true);
    window.setTimeout(async () => {
      try {
        await logout();
      } catch {
        // Sign-out failed (e.g. offline): drop the full-screen overlay instead
        // of leaving the app stuck on "Logging out…" forever.
        setSigningOut(false);
        toast.error('Could not log out. Please check your connection and try again.');
      }
    }, 320);
  };

  // Safety net: if logging out never finishes, take the blank cover away
  // instead of leaving the app stuck on an empty screen.
  useEffect(() => {
    if (!signingOut) return;
    const t = window.setTimeout(() => {
      setSigningOut(false);
      toast.error('Logging out is taking too long. Please try again.');
    }, 8000);
    return () => window.clearTimeout(t);
  }, [signingOut]);

  const profileRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.key.toLowerCase() !== 'm') return;
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (typing) return;
      e.preventDefault();
      togglePrivacy();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePrivacy]);

  // Tap / click anywhere outside an open menu closes it straight away. Listens in the capture phase to
  // pointer, touch, mouse and click events (so a page element that stops propagation, or a phone that
  // skips the mouse events, can't leave the pop-up stuck open). Esc, window blur and rotating also close it.
  useEffect(() => {
    const closeAll = () => {
      setProfileOpen(false);
      setMobileMenuOpen(false);
    };
    const onOutside = (e: Event) => {
      if (inToast(e.target)) return;
      const t = e.target as Node | null;
      if (profileRef.current && !profileRef.current.contains(t)) setProfileOpen(false);
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(t)) setMobileMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    const opts = { capture: true } as const;
    const events = ['pointerdown', 'touchstart', 'mousedown', 'click'] as const;
    events.forEach((ev) => document.addEventListener(ev, onOutside, opts));
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', closeAll);
    window.addEventListener('resize', closeAll);
    return () => {
      events.forEach((ev) => document.removeEventListener(ev, onOutside, opts));
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', closeAll);
      window.removeEventListener('resize', closeAll);
    };
  }, []);

  // Close whichever dropdown is open as soon as the page is scrolled. Scroll
  // events don't bubble, so listen in the capture phase to also catch nested
  // scroll containers; `wheel` covers a mouse wheel on a page too short to
  // actually scroll. (touchmove is deliberately not used: finger jitter during
  // a tap on "Log out" could close the menu before the tap registers.)
  const anyMenuOpen = profileOpen || mobileMenuOpen;
  useEffect(() => {
    if (!anyMenuOpen) return;
    const close = () => {
      setProfileOpen(false);
      setMobileMenuOpen(false);
    };
    window.addEventListener('scroll', close, { capture: true, passive: true });
    window.addEventListener('wheel', close, { passive: true });
    return () => {
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('wheel', close);
    };
  }, [anyMenuOpen]);

  const displayName = useDisplayName();
  const initial = (displayName || 'A').charAt(0).toUpperCase();
  const avatarUrl = useAvatarUrl();

  const avatar = (size: string) =>
    avatarUrl ? (
      <img src={avatarUrl} alt="" className={`keep-round ${size} rounded-full object-cover shrink-0`} referrerPolicy="no-referrer" />
    ) : (
      <div className={`keep-round ${size} rounded-full bg-brand-600 text-white flex items-center justify-center text-[13px] font-semibold shrink-0`}>
        {initial}
      </div>
    );

  return (
    <>
      <div
        id="app-topbar"
        className="sticky top-0 z-30 h-14 grid grid-cols-[auto_1fr] md:flex items-center gap-2 sm:gap-3 px-4 sm:px-6 md:px-8 bg-surface border-b border-line md:justify-between"
      >
        {/* Mobile: brand mark + lock button (when a PIN is set), left-aligned. The profile switcher lives on the Overview title. */}
        <span className="md:hidden flex items-center gap-2 min-w-0">
          <AppLogo className="w-6 h-6 rounded-full shrink-0" />
          <span className="font-brand text-[15px] text-ink truncate shrink-0">
            Aurafin<span className="text-brand-600">.</span>
          </span>
          <LockButton />
        </span>

        {/* Desktop */}
        {/* Market indices, then the globe button (opens the All Indices page). */}
        <div className="hidden md:flex flex-1 items-center gap-3 min-w-0">
          <MarketTicker />
          <IconButton
            label="All indices"
            onClick={() => navigate('/indices')}
            className={`shrink-0 border border-line ${location.pathname === '/indices' ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15' : 'bg-surface-muted'}`}
          >
            <Globe size={18} />
          </IconButton>
        </div>

        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          {/* Search icon sits just before the green Add button; clicking opens the search box. */}
          {VIEW_ONLY ? <SearchStub /> : <GlobalSearch />}

          <div className="shrink-0 mr-1">
            {VIEW_ONLY ? <AddStub /> : <QuickAddMenu />}
          </div>

          <IconButton
            label={`${privacyMode ? 'Show amounts' : 'Hide amounts'} (${SHORTCUT_HINT.privacy})`}
            onClick={togglePrivacy}
            className={privacyMode ? 'bg-slate-200 dark:bg-slate-700 text-ink hover:bg-slate-300 dark:hover:bg-slate-600' : undefined}
          >
            {privacyMode ? <EyeOff size={18} /> : <Eye size={18} />}
          </IconButton>

          {VIEW_ONLY ? <BellStub /> : <NotificationBell />}

          <div className="w-px h-6 bg-line mx-1.5 shrink-0" />

          <div className="relative shrink-0" ref={profileRef}>
            <button
              onClick={() => setProfileOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              className="flex items-center gap-2 pl-1 pr-2 h-9 rounded-lg hover:bg-surface-hover transition-colors"
            >
              {avatar('h-7 w-7')}
              <span className="text-sm font-medium text-ink-2 hidden lg:inline max-w-[9rem] truncate">
                {displayName}
              </span>
              <ChevronDown size={15} className="text-muted" />
            </button>

            {profileOpen && (
              <div className={`${menuPanel} w-60`}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    if (VIEW_ONLY) return notifyViewOnly('Settings');
                    navigate('/settings');
                  }}
                  className="w-full px-4 py-3 border-b border-line-soft text-left hover:bg-surface-hover transition-colors"
                >
                  <p className="text-sm font-semibold text-ink truncate">{displayName || 'Your account'}</p>
                </button>
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    if (VIEW_ONLY) return notifyViewOnly('Tutorial');
                    navigate('/tutorial');
                  }}
                  className={menuItem}
                >
                  <BookOpen size={16} className="text-muted" />
                  Tutorial
                </button>
                <button
                  onClick={() => {
                    toggleTheme();
                    setProfileOpen(false);
                  }}
                  className={menuItem}
                >
                  {theme === 'dark' ? <Sun size={16} className="text-muted" /> : <Moon size={16} className="text-muted" />}
                  {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                </button>
                                <div className="border-t border-line-soft" />
                <button
                  onClick={handleLogout}
                  className={`${menuItem} text-red-600 dark:text-red-400`}
                >
                  <LogOut size={16} />
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile toolbar, right column */}
        <div className="tb-phone flex md:hidden items-center shrink-0 justify-self-end">
          {VIEW_ONLY ? <SearchStub /> : <GlobalSearch />}

          {VIEW_ONLY ? <BellStub /> : <NotificationBell />}

          {/* Add (asset, expense, income...). The show/hide eye moved to the middle of the bottom bar. */}
          {VIEW_ONLY ? <AddStub variant="header" /> : <QuickAddMenu variant="header" />}

          <div className="relative" ref={mobileMenuRef}>
            <IconButton label="Menu" onClick={() => setMobileMenuOpen((o) => !o)}>
              <span className="relative inline-flex">
                <MoreVertical size={18} />
                <UpdateDot />
              </span>
            </IconButton>

            {mobileMenuOpen && (
              <div className={`${menuPanel} w-64`}>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (VIEW_ONLY) return notifyViewOnly('Settings');
                    navigate('/settings');
                  }}
                  className="w-full px-4 py-3 border-b border-line-soft flex items-center gap-3 text-left hover:bg-surface-hover transition-colors"
                >
                  {avatar('h-9 w-9')}
                  <span className="min-w-0 flex-1 text-sm font-semibold text-ink truncate">{displayName || 'Your account'}</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (VIEW_ONLY) return notifyViewOnly('Tutorial');
                    navigate('/tutorial');
                  }}
                  className={menuItem}
                >
                  <BookOpen size={17} className="text-muted" />
                  Tutorial
                </button>

                <button
                  onClick={() => {
                    toggleTheme();
                    setMobileMenuOpen(false);
                  }}
                  className={menuItem}
                >
                  {theme === 'dark' ? <Sun size={17} className="text-muted" /> : <Moon size={17} className="text-muted" />}
                  {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                </button>

                                <div className="border-t border-line-soft" />

                <button
                  onClick={handleLogout}
                  className={`${menuItem} text-red-600 dark:text-red-400`}
                >
                  <LogOut size={17} />
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile only: scrolling index strip pinned just under the top bar. */}
      <MarketTickerMarquee id="app-marquee" className="md:hidden sticky top-14 z-20" />
      <RefreshBar />

      {signingOut && (
        <div className="animate-backdrop-in fixed inset-0 z-[200] flex flex-col items-center justify-center gap-3 bg-page"></div>
      )}
    </>
  );
}
