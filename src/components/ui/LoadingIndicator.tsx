/**
 * LoadingIndicator component that respects reduced motion preferences.
 * When the user has `prefers-reduced-motion: reduce` enabled, shows a static
 * indicator instead of a spinning animation.
 *
 * Requirements: 18.3
 */

"use client";

import { useReducedMotion } from "@/lib/accessibility/reduced-motion";

export interface LoadingIndicatorProps {
  /** Size class: "sm" (12px), "md" (16px), "lg" (20px), "xl" (24px) */
  size?: "sm" | "md" | "lg" | "xl";
  /** Optional label text shown next to the indicator */
  label?: string;
  /** Additional CSS class names */
  className?: string;
}

const sizeClasses = {
  sm: "h-3 w-3",
  md: "h-4 w-4",
  lg: "h-5 w-5",
  xl: "h-6 w-6",
} as const;

/**
 * A loading indicator that shows:
 * - An animated spinner when motion is allowed
 * - A static pulsing dot (or fully static) when reduced motion is preferred
 */
export function LoadingIndicator({
  size = "md",
  label,
  className = "",
}: Readonly<LoadingIndicatorProps>) {
  const prefersReducedMotion = useReducedMotion();

  const sizeClass = sizeClasses[size];

  if (prefersReducedMotion) {
    // Static indicator: a filled circle with an ellipsis-like pattern
    return (
      <span
        className={`inline-flex items-center gap-2 ${className}`}
        role="status"
        aria-live="polite"
        aria-label={label || "Loading"}
      >
        <span
          className={`${sizeClass} rounded-full border-2 border-primary bg-primary/20`}
          aria-hidden="true"
        />
        {label && (
          <span className="text-sm text-muted-foreground">{label}</span>
        )}
      </span>
    );
  }

  // Animated spinner (default)
  return (
    <span
      className={`inline-flex items-center gap-2 ${className}`}
      role="status"
      aria-live="polite"
      aria-label={label || "Loading"}
    >
      <span
        className={`${sizeClass} animate-spin rounded-full border-2 border-primary border-t-transparent`}
        aria-hidden="true"
      />
      {label && (
        <span className="text-sm text-muted-foreground">{label}</span>
      )}
    </span>
  );
}
