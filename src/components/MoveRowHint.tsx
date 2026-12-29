import { useState } from 'react';

/**
 * A tiny looping picture of "hold a row, then drag it": one row is pressed, lifts and swaps places
 * with the row below. Plays three times, and again when pointed at or tapped.
 */
export default function MoveRowHint({ className = '' }: { className?: string }) {
  const [run, setRun] = useState(0);
  const replay = () => setRun((n) => n + 1);
  const label = 'Long press or double tap a row, then drag to move it';
  return (
    <span
      className={`inline-flex items-center gap-2 text-xs text-muted select-none ${className}`}
      title={label}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') replay(); }}
      onClick={replay}
    >
      <span key={run} className="mrh" aria-hidden="true">
        <span className="mrh-row mrh-a"><i /></span>
        <span className="mrh-row mrh-b"><i /></span>
      </span>
      <span aria-hidden="true">Hold &amp; drag</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
