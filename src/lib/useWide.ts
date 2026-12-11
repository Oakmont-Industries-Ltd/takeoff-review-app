import { useEffect, useState } from 'react';

/** Below this width the flag panel slides over the page instead of squeezing it. */
export const WIDE_MIN = 1100;

/** True while the window is at least minWidth pixels wide. */
export function useWide(minWidth = WIDE_MIN): boolean {
  const query = `(min-width: ${minWidth}px)`;
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return wide;
}
