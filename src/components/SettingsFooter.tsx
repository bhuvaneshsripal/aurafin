import { openContactLink, openSupportMail } from '../config/support';

/** Credit and help links, kept at the bottom of the screen on Settings pages (mt-auto in a flex column). */
export default function SettingsFooter() {
  return (
    <footer className="mt-auto flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-line-soft pt-4 text-xs text-faint">
      <span>Developed by Bhuvanesh S</span>
      <button type="button" onClick={() => openContactLink()} className="text-muted hover:text-ink hover:underline">
        Contact us
      </button>
      <button type="button" onClick={() => openSupportMail('Aurafin support')} className="text-muted hover:text-ink hover:underline">
        Support
      </button>
    </footer>
  );
}
