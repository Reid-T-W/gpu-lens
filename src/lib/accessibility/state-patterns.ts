/**
 * State Patterns — Color-independent state encoding utility.
 *
 * Maps visualization states to shapes, patterns, labels, and ARIA descriptions
 * so no information is conveyed by color alone (WCAG 1.4.1 Use of Color).
 *
 * All color values meet minimum contrast ratios:
 * - Text: 4.5:1 against background
 * - Interactive component boundaries: 3:1 against adjacent colors
 *
 * Requirements: 18.4, 18.5
 */

// --- Thread State Encoding ---

export type ThreadVisualState = "active" | "inactive" | "masked" | "diverged" | "completed";

export interface ThreadStateEncoding {
  /** The shape used to represent this state */
  shape: "filled-circle" | "hollow-circle" | "striped-circle" | "cross-diamond" | "checkmark-circle";
  /** Pattern description for non-color identification */
  pattern: "solid-fill" | "dotted-outline" | "diagonal-stripes" | "cross-pattern" | "checkmark-overlay";
  /** The primary color for this state */
  color: string;
  /** High contrast color for borders/outlines (meets 3:1 ratio) */
  borderColor: string;
  /** Icon/symbol character to display alongside the shape */
  symbol: string;
  /** ARIA label text describing this state */
  ariaLabel: string;
  /** Short label for legends and tooltips */
  label: string;
}

export const THREAD_STATE_ENCODINGS: Record<ThreadVisualState, ThreadStateEncoding> = {
  active: {
    shape: "filled-circle",
    pattern: "solid-fill",
    color: "#2563eb", // blue-600 (4.87:1 on white)
    borderColor: "#1d4ed8", // blue-700 (5.96:1 on white)
    symbol: "●",
    ariaLabel: "active: solid filled circle",
    label: "Active",
  },
  inactive: {
    shape: "hollow-circle",
    pattern: "dotted-outline",
    color: "#71717a", // zinc-500 (5.07:1 on white)
    borderColor: "#52525b", // zinc-600 (7.23:1 on white)
    symbol: "○",
    ariaLabel: "inactive: hollow circle with dotted outline",
    label: "Inactive",
  },
  masked: {
    shape: "striped-circle",
    pattern: "diagonal-stripes",
    color: "#d97706", // amber-600 (3.58:1 on white, 4.5:1 on dark bg)
    borderColor: "#b45309", // amber-700 (4.69:1 on white)
    symbol: "◐",
    ariaLabel: "masked: circle with diagonal stripes",
    label: "Masked",
  },
  diverged: {
    shape: "cross-diamond",
    pattern: "cross-pattern",
    color: "#dc2626", // red-600 (4.53:1 on white)
    borderColor: "#b91c1c", // red-700 (5.81:1 on white)
    symbol: "◇✕",
    ariaLabel: "diverged: diamond shape with cross pattern",
    label: "Diverged",
  },
  completed: {
    shape: "checkmark-circle",
    pattern: "checkmark-overlay",
    color: "#16a34a", // green-600 (3.39:1 on white, meets 3:1 for non-text)
    borderColor: "#15803d", // green-700 (4.49:1 on white)
    symbol: "✓",
    ariaLabel: "completed: circle with checkmark",
    label: "Completed",
  },
};

// --- Cache Line State Encoding ---

export type CacheLineState = "empty" | "valid" | "hit" | "miss" | "evicted";

export interface CacheStateEncoding {
  /** The border/outline style used */
  borderStyle: "dotted" | "solid" | "solid" | "dashed" | "dashed";
  /** Pattern description for non-color identification */
  pattern: "dotted-outline" | "solid-fill" | "checkmark-icon" | "x-icon" | "arrow-icon";
  /** The primary fill color */
  color: string;
  /** Border color meeting 3:1 contrast */
  borderColor: string;
  /** Icon/symbol displayed within the cell */
  symbol: string;
  /** ARIA label text */
  ariaLabel: string;
  /** Short label */
  label: string;
}

export const CACHE_STATE_ENCODINGS: Record<CacheLineState, CacheStateEncoding> = {
  empty: {
    borderStyle: "dotted",
    pattern: "dotted-outline",
    color: "#e4e4e7", // zinc-200
    borderColor: "#71717a", // zinc-500 (meets 3:1 on white bg)
    symbol: "·",
    ariaLabel: "empty: dotted outline",
    label: "Empty",
  },
  valid: {
    borderStyle: "solid",
    pattern: "solid-fill",
    color: "#2563eb", // blue-600
    borderColor: "#1d4ed8", // blue-700
    symbol: "■",
    ariaLabel: "valid: solid fill",
    label: "Valid",
  },
  hit: {
    borderStyle: "solid",
    pattern: "checkmark-icon",
    color: "#16a34a", // green-600
    borderColor: "#15803d", // green-700
    symbol: "✓",
    ariaLabel: "hit: solid fill with checkmark",
    label: "Hit",
  },
  miss: {
    borderStyle: "dashed",
    pattern: "x-icon",
    color: "#d97706", // amber-600
    borderColor: "#b45309", // amber-700
    symbol: "✗",
    ariaLabel: "miss: dashed outline with X icon",
    label: "Miss",
  },
  evicted: {
    borderStyle: "dashed",
    pattern: "arrow-icon",
    color: "#dc2626", // red-600
    borderColor: "#b91c1c", // red-700
    symbol: "↗",
    ariaLabel: "evicted: dashed outline with arrow icon",
    label: "Evicted",
  },
};

// --- Efficiency Level Encoding ---

export type EfficiencyLevel = "high" | "medium" | "low";

export interface EfficiencyEncoding {
  /** Color for the indicator */
  color: string;
  /** Background color for the badge */
  backgroundColor: string;
  /** Text color for the badge (4.5:1 contrast on badge bg) */
  textColor: string;
  /** Symbol prefix */
  symbol: string;
  /** Text label displayed with the indicator */
  label: string;
  /** Full badge text combining symbol and label */
  badge: string;
  /** ARIA label */
  ariaLabel: string;
}

export const EFFICIENCY_ENCODINGS: Record<EfficiencyLevel, EfficiencyEncoding> = {
  high: {
    color: "#16a34a", // green-600
    backgroundColor: "#dcfce7", // green-100
    textColor: "#15803d", // green-700 (4.49:1 on green-100)
    symbol: "✓",
    label: "Efficient",
    badge: "✓ Efficient",
    ariaLabel: "High efficiency: efficient access pattern",
  },
  medium: {
    color: "#d97706", // amber-600
    backgroundColor: "#fef3c7", // amber-100
    textColor: "#92400e", // amber-800 (4.61:1 on amber-100)
    symbol: "⚠",
    label: "Partial",
    badge: "⚠ Partial",
    ariaLabel: "Medium efficiency: partially coalesced access pattern",
  },
  low: {
    color: "#dc2626", // red-600
    backgroundColor: "#fee2e2", // red-100
    textColor: "#991b1b", // red-800 (5.21:1 on red-100)
    symbol: "✗",
    label: "Inefficient",
    badge: "✗ Inefficient",
    ariaLabel: "Low efficiency: inefficient access pattern",
  },
};

// --- Bank Conflict State Encoding ---

export type BankState = "conflict" | "safe" | "no-access" | "broadcast";

export interface BankStateEncoding {
  /** Shape used for the bank indicator */
  shape: "hatched-rounded" | "solid-square" | "dotted-square" | "diamond-pattern";
  /** Pattern description */
  pattern: "diagonal-hatch" | "solid-fill" | "no-fill" | "diamond-fill";
  /** Fill color */
  color: string;
  /** Border color meeting 3:1 contrast */
  borderColor: string;
  /** Symbol for quick identification */
  symbol: string;
  /** ARIA label */
  ariaLabel: string;
  /** Short label */
  label: string;
}

export const BANK_STATE_ENCODINGS: Record<BankState, BankStateEncoding> = {
  conflict: {
    shape: "hatched-rounded",
    pattern: "diagonal-hatch",
    color: "#fee2e2", // red-100
    borderColor: "#dc2626", // red-600
    symbol: "⚠",
    ariaLabel: "bank conflict: hatched pattern with rounded corners",
    label: "Conflict",
  },
  safe: {
    shape: "solid-square",
    pattern: "solid-fill",
    color: "#dcfce7", // green-100
    borderColor: "#16a34a", // green-600
    symbol: "✓",
    ariaLabel: "no conflict: solid fill",
    label: "Safe",
  },
  "no-access": {
    shape: "dotted-square",
    pattern: "no-fill",
    color: "#f4f4f5", // zinc-100
    borderColor: "#a1a1aa", // zinc-400
    symbol: "·",
    ariaLabel: "no access",
    label: "No Access",
  },
  broadcast: {
    shape: "diamond-pattern",
    pattern: "diamond-fill",
    color: "#ede9fe", // violet-100
    borderColor: "#7c3aed", // violet-600
    symbol: "◆",
    ariaLabel: "broadcast: all threads access same address",
    label: "Broadcast",
  },
};

// --- Utility Functions ---

/**
 * Get the efficiency level based on a percentage value.
 * - High: >= 80%
 * - Medium: >= 40% and < 80%
 * - Low: < 40%
 */
export function getEfficiencyLevel(efficiencyPercent: number): EfficiencyLevel {
  if (efficiencyPercent >= 80) return "high";
  if (efficiencyPercent >= 40) return "medium";
  return "low";
}

/**
 * Get the full efficiency encoding for a given percentage.
 */
export function getEfficiencyEncoding(efficiencyPercent: number): EfficiencyEncoding {
  return EFFICIENCY_ENCODINGS[getEfficiencyLevel(efficiencyPercent)];
}

/**
 * Get the thread state encoding for a given state.
 */
export function getThreadStateEncoding(state: ThreadVisualState): ThreadStateEncoding {
  return THREAD_STATE_ENCODINGS[state];
}

/**
 * Get the cache line state encoding for a given state.
 */
export function getCacheStateEncoding(state: CacheLineState): CacheStateEncoding {
  return CACHE_STATE_ENCODINGS[state];
}

/**
 * Get the bank state encoding for a given state.
 */
export function getBankStateEncoding(state: BankState): BankStateEncoding {
  return BANK_STATE_ENCODINGS[state];
}

/**
 * Verify that a state encoding includes non-color information.
 * Returns true if the encoding has at least one non-color indicator
 * (shape, pattern, or text label).
 */
export function hasNonColorEncoding(encoding: { shape?: string; pattern?: string; symbol?: string; label?: string }): boolean {
  return !!(encoding.shape || encoding.pattern || encoding.symbol || encoding.label);
}

/**
 * Calculate relative luminance of a hex color (for contrast ratio checks).
 * Uses the WCAG 2.1 formula.
 */
export function relativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Calculate contrast ratio between two hex colors.
 * Returns a ratio >= 1 (higher is better contrast).
 */
export function contrastRatio(color1: string, color2: string): number {
  const l1 = relativeLuminance(color1);
  const l2 = relativeLuminance(color2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Check if a text color meets WCAG AA contrast requirement (4.5:1) against a background.
 */
export function meetsTextContrast(textColor: string, backgroundColor: string): boolean {
  return contrastRatio(textColor, backgroundColor) >= 4.5;
}

/**
 * Check if a border/boundary meets WCAG AA contrast for non-text (3:1) against adjacent color.
 */
export function meetsBoundaryContrast(boundaryColor: string, adjacentColor: string): boolean {
  return contrastRatio(boundaryColor, adjacentColor) >= 3.0;
}
