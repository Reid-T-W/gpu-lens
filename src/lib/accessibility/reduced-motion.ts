/**
 * Reduced motion detection hook and utilities.
 * Provides a React hook to detect the user's OS-level `prefers-reduced-motion` preference,
 * enabling the application to replace animations with instantaneous state transitions.
 *
 * Requirements: 18.3
 */

import { useState, useEffect, useSyncExternalStore } from "react";

// --- Media query constant ---
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

// --- SSR-safe external store approach ---

/**
 * Subscribe to `prefers-reduced-motion` media query changes.
 * Uses `useSyncExternalStore` for safe SSR hydration.
 */
function subscribe(callback: () => void): () => void {
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getSnapshot(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerSnapshot(): boolean {
  // On the server, default to no reduced motion preference
  return false;
}

/**
 * Hook that detects whether the user has enabled reduced motion
 * in their operating system preferences.
 *
 * - Uses `window.matchMedia('(prefers-reduced-motion: reduce)')`
 * - Listens for changes (user can toggle system preference at runtime)
 * - Safe for SSR (returns `false` during server rendering)
 *
 * @returns `true` if the user prefers reduced motion, `false` otherwise
 *
 * @example
 * ```tsx
 * function MyComponent() {
 *   const prefersReducedMotion = useReducedMotion();
 *   return prefersReducedMotion ? <StaticIndicator /> : <AnimatedSpinner />;
 * }
 * ```
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * Non-hook utility to check reduced motion preference imperatively.
 * Returns `false` if called in a non-browser environment (SSR).
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}
