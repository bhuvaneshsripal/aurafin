import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Phones: a swipeable row with no scrollbar and a pulsing fade while more is off to the right.
 *  Laptop: the items simply wrap. */
export default function FadeScrollRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const check = () => {
    const el = ref.current;
    if (el) setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  };
  // After every render (the items may have changed) and on resize.
  useEffect(check);
  useEffect(() => {
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return (
    <div className="relative">
      <div ref={ref} onScroll={check} className="no-scrollbar flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap lg:overflow-visible">
        {children}
      </div>
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 right-0 w-14 transition-opacity duration-300 lg:hidden ${more ? 'opacity-100' : 'opacity-0'}`}
      >
        <div className="h-full w-full bg-gradient-to-l from-surface to-transparent motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
