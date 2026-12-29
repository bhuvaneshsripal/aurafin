/** Line version of the Aurafin coin (rim, rising bars and arrow) in the current text colour. */
export default function LogoOutline({ size = 72, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="30" />
      <circle cx="32" cy="32" r="24.5" strokeWidth="1.25" />
      <path d="M21 45v-8M29 45V33M37 45v-9M45 45V31" />
      <path d="M18 31l10-9 7 5 11-11" />
      <path d="M38 16h8v8" />
    </svg>
  );
}
