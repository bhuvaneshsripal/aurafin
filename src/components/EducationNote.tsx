import { Info } from 'lucide-react';

/** The one-line "education only" note, shown on the Valuation page only. */
export default function EducationNote({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-center justify-center gap-1.5 text-center text-xs text-muted ${className}`}>
      <Info size={13} className="shrink-0" aria-hidden="true" />
      For education purposes only. Not investment advice.
    </p>
  );
}
