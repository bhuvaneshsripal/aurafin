import { Bell, ChevronDown, Plus, Search } from 'lucide-react';
import { IconButton, buttonClasses } from './ui';
import { notifyViewOnly } from '../utils/viewOnlyNotice';

/**
 * Look-alikes of the top-bar Search / Add / Notifications buttons for a share link. They are drawn
 * exactly like the real ones so the page looks the same, but they never mount the real panels
 * (which talk to the owner's account); tapping one only shows the "not available in view mode" notice.
 */
export function SearchStub() {
  return (
    <button
      type="button"
      onClick={() => notifyViewOnly('Search')}
      title="Search Aurafin"
      aria-label="Search Aurafin"
      className="tap-scale h-9 w-9 flex items-center justify-center rounded-lg text-muted hover:bg-surface-hover hover:text-ink shrink-0 transition-colors"
    >
      <Search size={18} />
    </button>
  );
}

export function BellStub() {
  return (
    <div className="relative shrink-0">
      <IconButton label="Notifications" onClick={() => notifyViewOnly('Notifications')}>
        <span className="relative inline-flex">
          <Bell size={18} />
        </span>
      </IconButton>
    </div>
  );
}

export function AddStub({ variant = 'desktop' }: { variant?: 'desktop' | 'header' }) {
  const isHeader = variant === 'header';
  return (
    <button
      type="button"
      onClick={() => notifyViewOnly('Add')}
      aria-label="Quick add"
      title="Quick add"
      className={
        isHeader
          ? 'fab-button tap-scale mx-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-white'
          : buttonClasses('primary', 'md', 'pl-3 pr-3')
      }
    >
      {isHeader ? (
        <Plus size={18} className="fab-icon" />
      ) : (
        <>
          <Plus size={16} /> Add <ChevronDown size={15} className="opacity-80" />
        </>
      )}
    </button>
  );
}
