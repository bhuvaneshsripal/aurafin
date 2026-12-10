import { toast } from '../store/toastStore';

/** The one message shown whenever someone taps a control that a share link cannot use. */
export function notifyViewOnly(what?: string): void {
  const name = (what || '').replace(/\s+/g, ' ').trim();
  // Bottom of the screen (above the nav bar), so it never covers the top bar.
  toast.bottom.info(
    name && name.length <= 40
      ? `“${name}” is not available in view mode`
      : 'This is not available in view mode',
  );
}
