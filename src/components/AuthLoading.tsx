import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';

/** Full-screen "please wait" shown while logging in, signing up and opening the account.
 *  It covers the page, so buttons can't be tapped twice while a request is in flight. */
export default function AuthLoading({ message }: { message: string }) {
  return createPortal(
    <div role="status" aria-live="polite" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-black/35 backdrop-blur-[6px] px-6 text-center">
      <Loader2 size={32} className="animate-spin text-white" aria-hidden="true" />
      <p className="text-[16px] font-semibold text-white drop-shadow">{message}</p>
    </div>,
    document.body
  );
}
