import { useRef, useState, useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronsUpDown, Layers, Settings } from 'lucide-react';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useAvatarUrl } from '../hooks/useAvatarUrl';
import { inToast } from '../utils/toastGuard';

/**
 * Household profile selector. `compact` is the small mobile-header trigger;
 * the default is the sidebar's bordered selector, which collapses to just the
 * coloured initial when the sidebar is an icon rail (`.sb-*` rules in index.css).
 */
export default function ProfileSwitcher({
  compact = false,
  titleLabel,
}: {
  compact?: boolean;
  /** Render the trigger as a page-title button (e.g. "Overview") that opens the profile menu. */
  titleLabel?: ReactNode;
}) {
  const profiles = useHouseholdProfilesStore((s) => s.profiles);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const setActiveProfileId = useHouseholdProfilesStore((s) => s.setActiveProfileId);
  const navigate = useNavigate();
  const avatarUrl = useAvatarUrl();

  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: Event) => {
      if (inToast(e.target)) return;
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const evs = ['pointerdown', 'touchstart', 'mousedown'] as const;
    evs.forEach((ev) => document.addEventListener(ev, onClickOutside as EventListener, true));
    return () => evs.forEach((ev) => document.removeEventListener(ev, onClickOutside as EventListener, true));
  }, []);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? null;
  const activeLabel = activeProfile ? activeProfile.name : 'All profiles';
  const activeColour = activeProfile ? activeProfile.colour : '#9a9a94';
  // The account photo belongs to the account owner's own profile (the
  // default one, or the oldest when none is flagged); other household
  // members keep their coloured initial.
  const ownerProfile = profiles.find((p) => p.isDefault) ?? profiles[0];
  // "All profiles" is the account owner's combined view, so it shows their photo too.
  const showPhoto = !!avatarUrl && (!activeProfile || activeProfile.id === ownerProfile?.id);

  // Only worth showing once there's actually more than one profile to
  // switch between — otherwise it's just an inert label. As a title trigger
  // it falls back to the plain title.
  if (profiles.length === 0) return titleLabel ? <>{titleLabel}</> : null;

  const itemClass =
    'w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface-hover';

  const menu = (
    <div
      className={`animate-menu-in absolute top-full mt-1.5 bg-surface border border-line rounded-xl shadow-lg overflow-hidden z-30 py-1 ${
        compact ? 'left-0 w-52' : 'left-0 min-w-full w-56'
      }`}
    >
      <button
        onClick={() => {
          setActiveProfileId(null);
          setOpen(false);
        }}
        className={itemClass}
      >
        <Layers size={15} className="text-muted shrink-0" />
        <span className="flex-1 text-left">All profiles</span>
        {activeProfileId === null && <Check size={15} className="text-primary-ink shrink-0" />}
      </button>

      <div className="my-1 border-t border-line-soft" />

      {profiles.map((p) => (
        <button
          key={p.id}
          onClick={() => {
            setActiveProfileId(p.id);
            setOpen(false);
          }}
          className={itemClass}
        >
          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: p.colour }} />
          <span className="flex-1 text-left truncate">{p.name}</span>
          {activeProfileId === p.id && <Check size={15} className="text-primary-ink shrink-0" />}
        </button>
      ))}

      <div className="my-1 border-t border-line-soft" />

      <button
        onClick={() => {
          setOpen(false);
          navigate('/settings', { state: { tab: 'profiles' } });
        }}
        className={itemClass}
      >
        <Settings size={15} className="text-muted shrink-0" />
        Manage profiles
      </button>
    </div>
  );

  if (titleLabel) {
    return (
      <span className="relative inline-block" ref={ref}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${activeLabel} — switch profile`}
          className="tap-scale inline-flex items-center gap-1.5 text-left"
        >
          {titleLabel}
          <ChevronDown size={16} className={`text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && menu}
      </span>
    );
  }

  if (compact) {
    return (
      <div className="relative" ref={ref}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title="Switch profile"
          aria-label="Switch profile"
          className="tap-scale flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-md max-w-[7rem] text-slate-600 dark:text-slate-300 hover:bg-surface-hover"
        >
          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: activeColour }} />
          <span className="truncate text-xs font-medium leading-none">{activeLabel}</span>
          <ChevronDown size={12} className={`text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && menu}
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={`Profile: ${activeLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="sb-chip w-full h-10 flex items-center gap-2.5 px-2.5 rounded-lg border border-line bg-surface text-sm font-medium text-ink hover:bg-surface-hover transition-colors"
      >
        {showPhoto ? (
          <img
            src={avatarUrl!}
            alt=""
            className="keep-round h-6 w-6 rounded-full object-cover shrink-0"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span
            className="h-5 w-5 rounded-md shrink-0 flex items-center justify-center text-[11px] font-semibold text-white"
            style={{ backgroundColor: activeColour }}
          >
            {activeProfile ? activeProfile.name.charAt(0).toUpperCase() : <Layers size={12} />}
          </span>
        )}
        <span className="sb-label truncate flex-1 text-left">{activeLabel}</span>
        <ChevronsUpDown size={14} className="sb-label text-muted shrink-0" />
      </button>
      {open && menu}
    </div>
  );
}
