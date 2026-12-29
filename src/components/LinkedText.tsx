/** Website addresses mentioned in guide text, shown as blue links that open in a new tab. */
const SITES = /\b(console\.zerodha\.com|kite\.zerodha\.com|account\.upstox\.com|groww\.in|icicidirect\.com|cdslindia\.com|mfcentral\.com|kuvera\.in|mfapi\.in)\b/g;

export default function LinkedText({ text }: { text: string }) {
  // Splitting on a captured group puts the addresses at the odd positions.
  return (
    <>
      {text.split(SITES).map((part, i) =>
        i % 2 ? (
          <a key={i} href={`https://${part}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:text-blue-700 dark:hover:text-blue-300">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}
