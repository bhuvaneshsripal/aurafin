import { PAGE_SHORTCUT_BY_PATH } from '../config/shortcuts';
import ValuationIcon from './icons/ValuationIcon';
import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Target,
  Settings,
  FileUp,
  Calculator,
  MessageSquare,
  LineChart,
  Gem,
  Wallet,
  Bookmark,
  NotebookPen,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAvatarUrl } from '../hooks/useAvatarUrl';
import { useDisplayName } from '../hooks/useDisplayName';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useUiStore } from '../store/uiStore';
import ProfileSwitcher from './ProfileSwitcher';
import AppLogo from './AppLogo';
import LockButton from './LockButton';
import FeedbackModal from './FeedbackModal';
import UpdateDot from './UpdateDot';
import NoteDot from './NoteDot';

import { handleActiveTabTap } from '../utils/tabTap';
import { isViewOnly } from '../utils/viewOnly';
import { notifyViewOnly } from '../utils/viewOnlyNotice';

type NavLinkDef = { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean };

// Grouped by what the person is doing, not by how the app is built.
const groups: { label: string; links: NavLinkDef[] }[] = [
  {
    label: 'Portfolio',
    links: [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      { to: '/wealth', label: 'Wealth', icon: Gem, end: true },
      { to: '/wealth/performance', label: 'Performance', icon: LineChart },
      { to: '/aura-today', label: 'Aura Today', icon: Newspaper },
    ],
  },
  {
    label: 'Money & planning',
    links: [
      { to: '/transactions', label: 'Money', icon: Wallet },
      { to: '/note', label: 'Note', icon: NotebookPen },
    ],
  },
  {
    label: 'Tools',
    links: [
      { to: '/import', label: 'Import', icon: FileUp },
      { to: '/watchlist', label: 'Watchlist', icon: Bookmark },
      { to: '/essentials', label: 'Essentials', icon: Target },
      { to: '/valuation', label: 'Valuation', icon: ValuationIcon as unknown as typeof LayoutDashboard },
      { to: '/calculators', label: 'Calculators', icon: Calculator },
    ],
  },
];

const accountLinks: NavLinkDef[] = [
  { to: '/settings', label: 'Settings', icon: Settings },
];

const VIEW_ONLY = isViewOnly();
const navGroups = groups;

/** True when the sidebar shows icons only (collapsed, or a tablet-width screen). Hover tooltips
 *  are shown only then: next to a visible name they just cover the button below. */
function useIconRail() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const [tablet, setTablet] = useState(() => window.matchMedia('(max-width: 1023.98px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023.98px)');
    const on = () => setTablet(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return tablet || collapsed;
}

function NavItem({ to, label, icon: Icon, end }: NavLinkDef) {
  const location = useLocation();
  const rail = useIconRail();
  return (
    <NavLink
      to={to}
      // Clicking the page you're already on refreshes it (fresh data, main view, top of page),
      // and no extra history entry, so Back still goes exactly one step.
      replace={location.pathname === to}
      onClick={(e) => {
        if (location.pathname === to) handleActiveTabTap(e);
      }}
      end={end ?? to === '/'}
      title={!rail ? undefined : PAGE_SHORTCUT_BY_PATH[to] ? `${label} (${PAGE_SHORTCUT_BY_PATH[to]})` : label}
      className={({ isActive }) =>
        `sb-item flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[14px] font-medium transition-colors duration-150 ${
          isActive
            ? 'bg-primary-soft text-primary-ink'
            : 'text-slate-600 hover:bg-surface-hover hover:text-ink'
        }`
      }
    >
      <span className="relative shrink-0 inline-flex">
        <Icon size={18} strokeWidth={1.75} className="shrink-0" />
        {to === '/settings' && <UpdateDot />}
        {to === '/note' && <NoteDot />}
      </span>
      <span className="sb-label truncate">{label}</span>
    </NavLink>
  );
}

/** Shown under the logo when the account has no household profiles yet. */
function AccountChip() {
  const avatarUrl = useAvatarUrl();
  const navigate = useNavigate();
  const name = useDisplayName('Your account');
  const initial = name.charAt(0).toUpperCase();
  return (
    <button
      type="button"
      onClick={() => {
        if (VIEW_ONLY) return notifyViewOnly('Settings');
        navigate('/settings');
      }}
      title={name}
      className="sb-chip w-full h-10 flex items-center gap-2.5 px-2.5 rounded-lg border border-line bg-surface text-sm font-medium text-ink hover:bg-surface-hover transition-colors"
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt="" className="h-5 w-5 rounded-md object-cover shrink-0" referrerPolicy="no-referrer" />
      ) : (
        <span className="h-5 w-5 rounded-md shrink-0 flex items-center justify-center text-[11px] font-semibold text-white bg-brand-600">
          {initial}
        </span>
      )}
      <span className="sb-label truncate flex-1 text-left">{name}</span>
    </button>
  );
}

export default function Sidebar() {
  const hasProfiles = useHouseholdProfilesStore((s) => s.profiles.length > 0);
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const rail = useIconRail();

  return (
    <aside
      style={{ width: 'var(--sb-w)' }}
      className="sb-fit hidden md:flex md:sticky top-0 left-0 flex-col shrink-0 h-dvh border-r border-line bg-surface px-3 py-2 transition-[width] duration-200"
    >
      {/* Brand */}
      <div className="sb-brand min-h-9 mb-2 px-1 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2.5 min-w-0">
          <AppLogo className="w-7 h-7 rounded-full" />
          <span className="sb-label font-brand text-[17px] text-ink truncate">
            Aurafin<span className="text-brand-600">.</span>
          </span>
        </span>
        {/* Shown only when an App Lock PIN is set. */}
        <LockButton />
      </div>

      {/* Profile / account selector */}
      <div className="mb-2">{hasProfiles ? <ProfileSwitcher /> : <AccountChip />}</div>

      {/* Navigation */}
      <div className="sb-main min-h-0 overflow-y-auto no-scrollbar -mx-1 px-1">
        {navGroups.map((g) => (
          <nav key={g.label} aria-label={g.label} style={{ flexGrow: g.links.length }}>
            <p className="sb-label px-2.5 text-xs font-medium text-faint">{g.label}</p>
            <div className="sb-rail-only h-px bg-line-soft mx-2 mb-1" />
            <div className="flex flex-col">
              {g.links.map((link) => (
                <NavItem key={link.to} {...link} />
              ))}
            </div>
          </nav>
        ))}
      </div>

      {/* Account */}
      <div className="sb-foot pt-1 mt-1 border-t border-line-soft">
        <nav aria-label="Account" className="flex flex-col">
          {accountLinks.map((link) => (
            <NavItem key={link.to} {...link} />
          ))}
          <button
            type="button"
            onClick={() => (VIEW_ONLY ? notifyViewOnly('Feedback') : setFeedbackOpen(true))}
            title={rail ? 'Feedback' : undefined}
            className="sb-item flex w-full items-center gap-2.5 h-9 px-2.5 rounded-lg text-[14px] font-medium text-slate-600 hover:bg-surface-hover hover:text-ink transition-colors"
          >
            <MessageSquare size={18} strokeWidth={1.75} className="shrink-0" />
            <span className="sb-label truncate">Feedback</span>
          </button>
        </nav>

        <button
          type="button"
          onClick={toggleSidebar}
          title={!rail ? undefined : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="sb-item hidden lg:flex w-full items-center gap-2.5 h-9 px-2.5 rounded-lg text-[14px] font-medium text-muted hover:bg-surface-hover hover:text-ink transition-colors"
        >
          {collapsed ? <PanelLeftOpen size={18} strokeWidth={1.75} /> : <PanelLeftClose size={18} strokeWidth={1.75} />}
          <span className="sb-label">Collapse</span>
        </button>

      </div>
      {!VIEW_ONLY && <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />}
    </aside>
  );
}
