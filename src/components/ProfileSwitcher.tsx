import { useRef, useState, useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Check, ChevronDown, ChevronsUpDown, Layers, Settings } from 'lucide-react';
import { useHouseholdProfilesStore, allSlotOf } from '../store/householdProfilesStore';
import { useAvatarUrl } from '../hooks/useAvatarUrl';
import { useHoverMenu } from '../hooks/useHoverMenu';
import { inToast } from '../utils/toastGuard';
import ProfileAvatar from './ProfileAvatar';

/**
 * Household profile selector. `compact` is the small mobile-header trigger;
 * the default is the sidebar's bordered selector, which collapses to just the
 * coloured initial when the sidebar is an icon rail (`.sb-*` rules in index.css).
 */
export default function ProfileSwitcher({
  compact = false,
  titleLabel,
  stack = false,
}: {
  compact?: boolean;
  /** Render the trigger as a page-title button (e.g. "Overview") that opens the profile menu. */
  titleLabel?: ReactNode;
  /** Render the trigger as overlapping profile avatars (All · each profile), the active one ringed. */
  stack?: boolean;
}) {
  const profiles = useHouseholdProfilesStore((s) => s.profiles);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const setActiveProfileId = useHouseholdProfilesStore((s) => s.setActiveProfileId);
  const navigate = useNavigate();
  const avatarUrl = useAvatarUrl();

  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const hover = useHoverMenu(setOpen, 0); // close the moment the mouse moves away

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
  // A photo set on the profile itself always wins; otherwise only the owner's
  // profile (and "All") falls back to the account photo from Settings.
  const ownPhoto = activeProfile?.photo ?? null;
  const showPhoto = !!ownPhoto || (!!avatarUrl && (!activeProfile || activeProfile.id === ownerProfile?.id));
  const triggerPhoto = ownPhoto ?? avatarUrl;

  // Only worth showing once there's actually more than one profile to
  // switch between — otherwise it's just an inert label. As a title trigger
  // it falls back to the plain title.
  if (profiles.length === 0) return titleLabel ? <>{titleLabel}</> : null;

  const itemClass =
    'w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface-hover';

  const menu = (
    // The padding (not a margin) covers the gap under the button, so moving into the menu never closes it.
    <div
      className={`absolute top-full pt-1.5 z-30 ${
        stack ? 'right-0 w-56' : compact ? 'left-0 w-52' : 'left-0 min-w-full w-56'
      }`}
    >
    <div className="animate-menu-in bg-surface border border-line rounded-xl shadow-lg overflow-hidden py-1">
      <button
        onClick={() => {
          setActiveProfileId(null);
          setOpen(false);
        }}
        className={itemClass}
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="keep-round h-5 w-5 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
        ) : (
          <Layers size={15} className="text-muted shrink-0" />
        )}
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
          {p.photo ? (
            <ProfileAvatar profile={p} className="h-5 w-5 rounded-full text-[10px]" />
          ) : (
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: p.colour }} />
          )}
          <span className="flex-1 text-left break-words">{p.name}</span>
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
    </div>
  );

  if (stack) {
    // Each circle switches the profile directly (no popup). The active one is ringed and sits on top.
    const chip =
      'keep-round tap-scale h-8 w-8 rounded-full border-2 border-surface flex items-center justify-center text-[12px] font-semibold text-white shrink-0';
    const slot = allSlotOf(profiles);
    const items: (typeof profiles[number] | null)[] = [...profiles];
    items.splice(slot, 0, null);
    // The selected circle always sits in the middle of the stack; the others keep their order on either side.
    const isActiveItem = (p: (typeof items)[number]) => (p === null ? activeProfileId === null : activeProfileId === p.id);
    const others = items.filter((p) => !isActiveItem(p));
    const current = items.find(isActiveItem);
    const ordered = current === undefined ? items : [...others.slice(0, Math.floor(items.length / 2)), current, ...others.slice(Math.floor(items.length / 2))];
    return (
      <div className="flex items-center pl-2" role="group" aria-label="Switch profile">
        {ordered.map((p) => {
          const active = isActiveItem(p);
          return (
            <motion.button
              key={p ? p.id : 'all'}
              type="button"
              onClick={() => setActiveProfileId(p ? p.id : null)}
              aria-label={p ? `Switch to ${p.name}` : 'Switch to all profiles'}
              aria-pressed={active}
              title={p ? p.name : 'All profiles'}
              layout
              initial={false}
              animate={{ scale: active ? 1.12 : 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className={`${chip} -ml-2 ${p ? '' : 'bg-slate-400'} ${active ? 'ring-2 ring-brand-600 z-10' : ''}`}
              style={p ? { backgroundColor: p.colour } : undefined}
            >
              {p?.photo ? (
                <img src={p.photo} alt="" className="keep-round h-full w-full rounded-full object-cover" />
              ) : p ? (
                p.name.charAt(0).toUpperCase()
              ) : avatarUrl ? (
                // "All profiles" shows the common account photo from Settings.
                <img src={avatarUrl} alt="" className="keep-round h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <Layers size={14} />
              )}
            </motion.button>
          );
        })}
      </div>
    );
  }

  if (titleLabel) {
    return (
      <span className="relative inline-block" ref={ref} {...hover.trigger}>
        <button
          type="button"
          onClick={hover.onClick}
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
      <div className="relative" ref={ref} {...hover.trigger}>
        <button
          type="button"
          onClick={hover.onClick}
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
    <div className="relative" ref={ref} {...hover.trigger}>
      <button
        type="button"
        onClick={hover.onClick}
        title={`Profile: ${activeLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="sb-chip w-full h-10 flex items-center gap-2.5 px-2.5 rounded-lg border border-line bg-surface text-sm font-medium text-ink hover:bg-surface-hover transition-colors"
      >
        {showPhoto ? (
          <img
            src={triggerPhoto!}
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
