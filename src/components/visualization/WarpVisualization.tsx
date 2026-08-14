"use client";

/**
 * WarpVisualization — SVG-based rendering of a single warp as a 4×8 thread grid.
 *
 * Renders 32 thread indicators arranged in 4 rows by 8 columns.
 * Each thread has a visual state encoded with both color AND shape/pattern
 * to maintain accessibility for color-blind users.
 *
 * Thread states:
 * - active: filled circle (blue), solid fill
 * - inactive: empty circle (gray), dotted outline
 * - masked: half-filled circle (amber), half-fill pattern
 * - diverged: diamond shape (rose), distinct shape
 * - completed: circle with checkmark (green), check pattern
 *
 * Animation support:
 * - Active threads pulse/glow during execution (when isExecuting=true)
 * - State transitions use fade animations
 * - All animations respect prefers-reduced-motion
 *
 * Requirements: 8.1, 8.3, 8.4
 */

import { useRef, useMemo } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { THREAD_STATE_ENCODINGS } from "@/lib/accessibility/state-patterns";

// --- Types ---

export type ThreadVisualState = "active" | "inactive" | "masked" | "diverged" | "completed";

export interface WarpVisualizationProps {
  warpId: number;
  activeMask: number; // 32-bit mask
  threadStates?: Array<ThreadVisualState>;
  highlightedThreads?: number[]; // thread indices to highlight
  /** When true, active threads animate (pulse) to indicate execution in progress */
  isExecuting?: boolean;
  /** Playback speed multiplier (affects animation duration). Default: 1 */
  playbackSpeed?: number;
  /** Override reduced motion preference (for testing). If undefined, uses system preference */
  reducedMotion?: boolean;
}

// --- Constants ---

const CELL_SIZE = 24;
const CELL_GAP = 4;
const COLS = 8;
const ROWS = 4;
const PADDING = 8;

const SVG_WIDTH = PADDING * 2 + COLS * CELL_SIZE + (COLS - 1) * CELL_GAP;
const SVG_HEIGHT = PADDING * 2 + ROWS * CELL_SIZE + (ROWS - 1) * CELL_GAP;

const THREAD_COLORS = {
  active: THREAD_STATE_ENCODINGS.active.color, // blue-600, meets 4.87:1 contrast
  inactive: THREAD_STATE_ENCODINGS.inactive.color, // zinc-500, meets 5.07:1 contrast
  masked: THREAD_STATE_ENCODINGS.masked.color, // amber-600, meets 3.58:1 contrast
  diverged: THREAD_STATE_ENCODINGS.diverged.color, // red-600, meets 4.53:1 contrast
  completed: THREAD_STATE_ENCODINGS.completed.color, // green-600
  highlight: "#1d4ed8", // blue-700
  activeGlow: "#93c5fd", // blue-300 (pulse glow color)
} as const;

/** Base pulse duration in ms at 1x speed */
const BASE_PULSE_DURATION_MS = 1000;
/** Minimum pulse duration (at max speed) */
const MIN_PULSE_DURATION_MS = 250;
/** Maximum pulse duration (at min speed) */
const MAX_PULSE_DURATION_MS = 4000;

// --- Helper: determine thread state from activeMask and threadStates ---

function getThreadState(
  threadIndex: number,
  activeMask: number,
  threadStates?: Array<ThreadVisualState>
): ThreadVisualState {
  // If explicit thread states are provided, use them
  if (threadStates && threadStates[threadIndex]) {
    return threadStates[threadIndex];
  }
  // Fall back to activeMask: bit set = active, bit unset = inactive
  const isActive = (activeMask >>> threadIndex) & 1;
  return isActive ? "active" : "inactive";
}

/** Compute effective pulse duration based on playback speed */
function computePulseDuration(playbackSpeed: number): number {
  const duration = BASE_PULSE_DURATION_MS / playbackSpeed;
  return Math.max(MIN_PULSE_DURATION_MS, Math.min(MAX_PULSE_DURATION_MS, duration));
}

// --- Thread Indicator Sub-components ---

interface ThreadIndicatorProps {
  x: number;
  y: number;
  state: ThreadVisualState;
  threadIndex: number;
  isHighlighted: boolean;
  isExecuting: boolean;
  pulseDuration: number;
  reducedMotion: boolean;
}

function ThreadIndicator({ x, y, state, threadIndex, isHighlighted, isExecuting, pulseDuration, reducedMotion }: ThreadIndicatorProps) {
  const cx = x + CELL_SIZE / 2;
  const cy = y + CELL_SIZE / 2;
  const r = CELL_SIZE / 2 - 2; // radius with small margin

  // Should this thread animate (pulse) during execution?
  const shouldPulse = isExecuting && state === "active" && !reducedMotion;
  const pulseDurationSec = (pulseDuration / 1000).toFixed(2);

  const highlightRing = isHighlighted ? (
    <circle
      cx={cx}
      cy={cy}
      r={r + 2}
      fill="none"
      stroke={THREAD_COLORS.highlight}
      strokeWidth={2}
      data-testid={`thread-highlight-${threadIndex}`}
    />
  ) : null;

  // Transition style for state changes (opacity fades)
  const transitionStyle: React.CSSProperties | undefined = reducedMotion
    ? undefined
    : { transition: "opacity 0.2s ease-in-out" };

  switch (state) {
    case "active":
      return (
        <g data-testid={`thread-${threadIndex}`} data-state="active" data-animating={shouldPulse ? "true" : undefined} role="img" aria-label={`Thread ${threadIndex}: active`} style={transitionStyle}>
          {highlightRing}
          <circle cx={cx} cy={cy} r={r} fill={THREAD_COLORS.active}>
            {shouldPulse && (
              <animate
                attributeName="opacity"
                values="1;0.5;1"
                dur={`${pulseDurationSec}s`}
                repeatCount="indefinite"
                data-testid={`thread-pulse-${threadIndex}`}
              />
            )}
          </circle>
          {shouldPulse && (
            <circle
              cx={cx}
              cy={cy}
              r={r + 1}
              fill="none"
              stroke={THREAD_COLORS.activeGlow}
              strokeWidth={1.5}
              opacity={0}
              data-testid={`thread-glow-${threadIndex}`}
            >
              <animate
                attributeName="opacity"
                values="0;0.6;0"
                dur={`${pulseDurationSec}s`}
                repeatCount="indefinite"
              />
              <animate
                attributeName="r"
                values={`${r + 1};${r + 3};${r + 1}`}
                dur={`${pulseDurationSec}s`}
                repeatCount="indefinite"
              />
            </circle>
          )}
        </g>
      );

    case "inactive":
      return (
        <g data-testid={`thread-${threadIndex}`} data-state="inactive" role="img" aria-label={`Thread ${threadIndex}: inactive`} style={transitionStyle}>
          {highlightRing}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={THREAD_COLORS.inactive}
            strokeWidth={1.5}
            strokeDasharray="2 2"
          />
        </g>
      );

    case "masked":
      return (
        <g data-testid={`thread-${threadIndex}`} data-state="masked" data-pattern="diagonal-stripes" role="img" aria-label={`Thread ${threadIndex}: masked (diagonal stripes)`} style={transitionStyle}>
          {highlightRing}
          {/* Diagonal stripe pattern for masked state */}
          <defs>
            <pattern id={`masked-stripes-${threadIndex}`} patternUnits="userSpaceOnUse" width={4} height={4}>
              <path d="M-1,1 l2,-2 M0,4 l4,-4 M3,5 l2,-2" stroke={THREAD_COLORS.masked} strokeWidth={1} />
            </pattern>
          </defs>
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill={`url(#masked-stripes-${threadIndex})`}
            stroke={THREAD_COLORS.masked}
            strokeWidth={1.5}
          />
        </g>
      );

    case "diverged":
      // Diamond shape with X/cross pattern
      return (
        <g data-testid={`thread-${threadIndex}`} data-state="diverged" data-pattern="cross" role="img" aria-label={`Thread ${threadIndex}: diverged (diamond with cross)`} style={transitionStyle}>
          {highlightRing}
          <polygon
            points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
            fill={THREAD_COLORS.diverged}
          />
          {/* Cross pattern overlay for accessibility */}
          <line
            x1={cx - r * 0.35}
            y1={cy - r * 0.35}
            x2={cx + r * 0.35}
            y2={cy + r * 0.35}
            stroke="white"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
          <line
            x1={cx + r * 0.35}
            y1={cy - r * 0.35}
            x2={cx - r * 0.35}
            y2={cy + r * 0.35}
            stroke="white"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        </g>
      );

    case "completed":
      return (
        <g data-testid={`thread-${threadIndex}`} data-state="completed" role="img" aria-label={`Thread ${threadIndex}: completed`} style={transitionStyle}>
          {highlightRing}
          <circle cx={cx} cy={cy} r={r} fill={THREAD_COLORS.completed} />
          {/* Checkmark */}
          <path
            d={`M${cx - r * 0.4},${cy} L${cx - r * 0.1},${cy + r * 0.35} L${cx + r * 0.4},${cy - r * 0.3}`}
            fill="none"
            stroke="white"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );

    default:
      return null;
  }
}

// --- Main WarpVisualization Component ---

export function WarpVisualization({
  warpId,
  activeMask,
  threadStates,
  highlightedThreads = [],
  isExecuting = false,
  playbackSpeed = 1,
  reducedMotion: reducedMotionProp,
}: WarpVisualizationProps) {
  const highlightSet = new Set(highlightedThreads);

  // Detect system prefers-reduced-motion preference
  const systemReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // Use prop override if provided, otherwise use system preference
  const reducedMotion = reducedMotionProp !== undefined ? reducedMotionProp : systemReducedMotion;

  // Compute pulse duration from playback speed
  const pulseDuration = useMemo(() => computePulseDuration(playbackSpeed), [playbackSpeed]);

  // Track previous states for detecting transitions
  const prevStatesRef = useRef<ThreadVisualState[]>([]);
  const currentStates = useMemo(() => {
    return Array.from({ length: 32 }, (_, i) =>
      getThreadState(i, activeMask, threadStates)
    );
  }, [activeMask, threadStates]);

  // Update prev states reference after render
  const hasStateChanged = prevStatesRef.current.length > 0 &&
    currentStates.some((s, i) => s !== prevStatesRef.current[i]);
  prevStatesRef.current = currentStates;

  return (
    <svg
      width={SVG_WIDTH}
      height={SVG_HEIGHT}
      viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
      aria-label={`Warp ${warpId}: 4 rows by 8 columns grid of 32 threads`}
      role="img"
      data-testid={`warp-visualization-${warpId}`}
      data-executing={isExecuting ? "true" : undefined}
      data-reduced-motion={reducedMotion ? "true" : undefined}
      data-state-changed={hasStateChanged ? "true" : undefined}
    >
      {/* Define patterns for thread state visualization */}
      <defs>
        {/* SVG patterns are defined inline in each ThreadIndicator component */}
      </defs>

      {/* Render 32 thread indicators in 4×8 grid */}
      {Array.from({ length: 32 }, (_, i) => {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        const x = PADDING + col * (CELL_SIZE + CELL_GAP);
        const y = PADDING + row * (CELL_SIZE + CELL_GAP);
        const state = currentStates[i];
        const isHighlighted = highlightSet.has(i);

        return (
          <ThreadIndicator
            key={i}
            x={x}
            y={y}
            state={state}
            threadIndex={i}
            isHighlighted={isHighlighted}
            isExecuting={isExecuting}
            pulseDuration={pulseDuration}
            reducedMotion={reducedMotion}
          />
        );
      })}
    </svg>
  );
}
