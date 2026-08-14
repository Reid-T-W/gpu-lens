import { useState, useEffect } from "react";

/**
 * Hook that tracks whether a CSS media query matches.
 * Uses `window.matchMedia` to observe viewport changes.
 *
 * @param query - A CSS media query string, e.g. "(max-width: 1023px)"
 * @returns `true` when the media query matches, `false` otherwise
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);

    const handler = (e: MediaQueryListEvent) => {
      setMatches(e.matches);
    };

    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [query]);

  return matches;
}
