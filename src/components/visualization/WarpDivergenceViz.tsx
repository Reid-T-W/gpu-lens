"use client";

/**
 * WarpDivergenceViz — SVG-based visualization of warp divergence.
 *
 * Displays:
 * - When no divergence: a message indicating all threads followed the same path
 * - When diverged:
 *   - 32 thread cells in a 4x8 grid, colored by path (blue=taken, amber=not-taken)
 *   - Animated warp splitting into two groups with 32-bit active mask overlay
 *   - Animated threads merging at reconvergence point with all lanes active
 *   - Hex values of each path mask
 *   - Wasted instruction slots count
 *   - Reconvergence point instruction index
 *
 * Animation support:
 * - Thread cells animate to show splitting into diverged paths
 * - Connection lines animate with stroke-dashoffset to show execution flow
 * - Animation respects prefers-reduced-motion (disabled when reduced motion preferred)
 * - Optional props for animation control (isAnimating, playbackSpeed, reducedMotion)
 *
 * Requirements: 9.2, 9.3, 9.6
 */

import { useMemo } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { DivergenceResult } from "@/lib/analyzers/divergence-detector";

// --- Props ---

export interface WarpDivergenceVizProps {
  result: DivergenceResult;
  activeMask: number; // original 32-bit warp active mask
  /** When true, animations are active showing warp splitting/merging. Default: true */
  isAnimating?: boolean;
  /** Playback speed multiplier (affects animation duration). Default: 1 */
  playbackSpeed?: number;
  /** Override reduced motion preference (for testing). If undefined, uses system preference */
  reducedMotion?: boolean;
}

// --- Constants ---

const SVG_WIDTH = 600;
const SVG_HEIGHT = 400;

const CELL_SIZE = 28;
const CELL_GAP = 4;
const COLS = 8;
const ROWS = 4;

const GRID_OFFSET_X = (SVG_WIDTH - (COLS * CELL_SIZE + (COLS - 1) * CELL_GAP)) / 2;
const GRID_OFFSET_Y = 60;

const PATH_COLORS = {
  taken: "#3b82f6", // blue-500
  "not-taken": "#f59e0b", // amber-500
  inactive: "#d4d4d8", // zinc-300
} as const;

// --- Animation constants ---

/** Base animation duration in ms at 1x speed */
const BASE_SPLIT_DURATION_MS = 1200;
/** Base merge animation duration in ms at 1x speed */
const BASE_MERGE_DURATION_MS = 800;
/** Minimum animation duration (at max speed) */
const MIN_ANIMATION_DURATION_MS = 300;
/** Maximum animation duration (at min speed) */
const MAX_ANIMATION_DURATION_MS = 3000;
/** Dash length for animated connection lines */
const DASH_LENGTH = 6;
/** Dash gap for animated connection lines */
const DASH_GAP = 4;
/** Y offset for taken group during split animation */
const SPLIT_OFFSET_Y = -8;
/** Y offset for not-taken group during split animation */
const NOT_TAKEN_SPLIT_OFFSET_Y = 8;

// --- Helpers ---

/**
 * Format a 32-bit number as a hex string with 0x prefix.
 */
function toHex(value: number): string {
  return "0x" + (value >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

/**
 * Determine which path a thread belongs to.
 * Returns "taken" | "not-taken" | "inactive"
 */
function getThreadPath(
  threadIndex: number,
  activeMask: number,
  activeMasks: Uint32Array[]
): "taken" | "not-taken" | "inactive" {
  // Check if the thread is active in the original mask
  if (!((activeMask >>> threadIndex) & 1)) {
    return "inactive";
  }

  const takenMask = activeMasks[0]?.[0] ?? 0;
  const notTakenMask = activeMasks[1]?.[0] ?? 0;

  if ((takenMask >>> threadIndex) & 1) {
    return "taken";
  }
  if ((notTakenMask >>> threadIndex) & 1) {
    return "not-taken";
  }
  return "inactive";
}

/** Compute effective animation duration based on playback speed */
function computeAnimationDuration(baseDuration: number, playbackSpeed: number): number {
  const duration = baseDuration / playbackSpeed;
  return Math.max(MIN_ANIMATION_DURATION_MS, Math.min(MAX_ANIMATION_DURATION_MS, duration));
}

// --- Component ---

export function WarpDivergenceViz({
  result,
  activeMask,
  isAnimating = true,
  playbackSpeed = 1,
  reducedMotion: reducedMotionProp,
}: Readonly<WarpDivergenceVizProps>) {
  // Detect system prefers-reduced-motion preference
  const systemReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // Use prop override if provided, otherwise use system preference
  const reducedMotion = reducedMotionProp ?? systemReducedMotion;

  // Should animations play?
  const shouldAnimate = isAnimating && !reducedMotion;

  // Compute animation durations from playback speed
  const splitDuration = useMemo(
    () => computeAnimationDuration(BASE_SPLIT_DURATION_MS, playbackSpeed),
    [playbackSpeed]
  );
  const mergeDuration = useMemo(
    () => computeAnimationDuration(BASE_MERGE_DURATION_MS, playbackSpeed),
    [playbackSpeed]
  );

  // No divergence case
  if (!result.isDiverged) {
    return (
      <svg
        width={SVG_WIDTH}
        height={SVG_HEIGHT}
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        role="img"
        aria-label="Warp divergence visualization"
        data-reduced-motion={reducedMotion ? "true" : undefined}
      >
        <text
          data-testid="no-divergence-message"
          x={SVG_WIDTH / 2}
          y={SVG_HEIGHT / 2}
          textAnchor="middle"
          fontSize={16}
          fontFamily="sans-serif"
          fill="#6b7280"
          role="status"
          aria-live="polite"
        >
          No divergence detected — all threads followed the same path
        </text>
      </svg>
    );
  }

  // Diverged case
  const takenMask = result.activeMasks[0]?.[0] ?? 0;
  const notTakenMask = result.activeMasks[1]?.[0] ?? 0;

  const infoY = GRID_OFFSET_Y + ROWS * (CELL_SIZE + CELL_GAP) + 30;

  // Reconvergence zone Y position (below the info section)
  const reconvergenceY = infoY + 100;

  const splitDurationSec = (splitDuration / 1000).toFixed(2);
  const mergeDurationSec = (mergeDuration / 1000).toFixed(2);
  const dashTotal = DASH_LENGTH + DASH_GAP;

  return (
    <svg
      width={SVG_WIDTH}
      height={SVG_HEIGHT}
      viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
      aria-label="Warp divergence visualization showing thread paths"
      role="img"
      data-testid="warp-divergence-viz"
      data-animating={shouldAnimate ? "true" : undefined}
      data-reduced-motion={reducedMotion ? "true" : undefined}
    >
      {/* Title */}
      <text
        x={SVG_WIDTH / 2}
        y={30}
        textAnchor="middle"
        fontSize={18}
        fontWeight="bold"
        fontFamily="sans-serif"
        fill="#1f2937"
      >
        Warp Divergence
      </text>

      {/* Thread grid: 4 rows x 8 columns with split animation */}
      {Array.from({ length: 32 }, (_, i) => {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        const baseX = GRID_OFFSET_X + col * (CELL_SIZE + CELL_GAP);
        const baseY = GRID_OFFSET_Y + row * (CELL_SIZE + CELL_GAP);
        const path = getThreadPath(i, activeMask, result.activeMasks);
        const color = PATH_COLORS[path];

        // Compute split offset for animation
        let splitY = 0;
        if (path === "taken") {
          splitY = SPLIT_OFFSET_Y;
        } else if (path === "not-taken") {
          splitY = NOT_TAKEN_SPLIT_OFFSET_Y;
        }

        return (
          <g key={i}>
            <rect
              data-testid={`diverge-thread-${i}`}
              data-path={path}
              x={baseX}
              y={baseY}
              width={CELL_SIZE}
              height={CELL_SIZE}
              rx={4}
              ry={4}
              fill={color}
              stroke={path === "inactive" ? "#a1a1aa" : "none"}
              strokeWidth={path === "inactive" ? 1 : 0}
              aria-label={`Thread ${i}: ${path} path`}
            >
              {/* Animate splitting: threads move vertically to indicate path divergence */}
              {shouldAnimate && path !== "inactive" && (
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values={`0,0; 0,${splitY}; 0,${splitY}; 0,0`}
                  keyTimes="0; 0.3; 0.7; 1"
                  dur={`${splitDurationSec}s`}
                  repeatCount="indefinite"
                  data-testid={`split-animation-${i}`}
                />
              )}
            </rect>

            {/* Active mask bit indicator overlay */}
            {path !== "inactive" && (
              <text
                x={baseX + CELL_SIZE / 2}
                y={baseY + CELL_SIZE / 2 + 4}
                textAnchor="middle"
                fontSize={9}
                fontFamily="monospace"
                fill="#ffffff"
                pointerEvents="none"
                opacity={0.9}
              >
                {path === "taken" ? "1" : "0"}
              </text>
            )}
          </g>
        );
      })}

      {/* Divergence flow lines: show paths splitting and merging */}
      {shouldAnimate && (
        <g data-testid="divergence-flow-lines">
          {/* Taken path flow line */}
          <line
            x1={GRID_OFFSET_X - 20}
            y1={GRID_OFFSET_Y + (ROWS * (CELL_SIZE + CELL_GAP)) / 2 + SPLIT_OFFSET_Y}
            x2={GRID_OFFSET_X - 20}
            y2={GRID_OFFSET_Y + ROWS * (CELL_SIZE + CELL_GAP) + 10}
            stroke={PATH_COLORS.taken}
            strokeWidth={2}
            strokeDasharray={`${DASH_LENGTH} ${DASH_GAP}`}
            strokeDashoffset={dashTotal}
            opacity={0.7}
          >
            <animate
              attributeName="stroke-dashoffset"
              from={String(dashTotal)}
              to="0"
              dur={`${splitDurationSec}s`}
              repeatCount="indefinite"
            />
          </line>

          {/* Not-taken path flow line */}
          <line
            x1={SVG_WIDTH - GRID_OFFSET_X + 20}
            y1={GRID_OFFSET_Y + (ROWS * (CELL_SIZE + CELL_GAP)) / 2 + NOT_TAKEN_SPLIT_OFFSET_Y}
            x2={SVG_WIDTH - GRID_OFFSET_X + 20}
            y2={GRID_OFFSET_Y + ROWS * (CELL_SIZE + CELL_GAP) + 10}
            stroke={PATH_COLORS["not-taken"]}
            strokeWidth={2}
            strokeDasharray={`${DASH_LENGTH} ${DASH_GAP}`}
            strokeDashoffset={dashTotal}
            opacity={0.7}
          >
            <animate
              attributeName="stroke-dashoffset"
              from={String(dashTotal)}
              to="0"
              dur={`${splitDurationSec}s`}
              repeatCount="indefinite"
            />
          </line>

          {/* Reconvergence merge indicator (animated arrow merging back) */}
          <path
            data-testid="reconvergence-animation"
            d={`M ${GRID_OFFSET_X - 20} ${reconvergenceY - 20} L ${SVG_WIDTH / 2} ${reconvergenceY} L ${SVG_WIDTH - GRID_OFFSET_X + 20} ${reconvergenceY - 20}`}
            fill="none"
            stroke="#10b981"
            strokeWidth={2}
            strokeDasharray={`${DASH_LENGTH} ${DASH_GAP}`}
            strokeDashoffset={dashTotal}
            opacity={0.8}
          >
            <animate
              attributeName="stroke-dashoffset"
              from={String(dashTotal)}
              to="0"
              dur={`${mergeDurationSec}s`}
              repeatCount="indefinite"
            />
          </path>

          {/* Merge label */}
          <text
            x={SVG_WIDTH / 2}
            y={reconvergenceY + 14}
            textAnchor="middle"
            fontSize={10}
            fontFamily="sans-serif"
            fill="#10b981"
          >
            Reconverge → all lanes active
          </text>
        </g>
      )}

      {/* Info section below grid */}
      {/* Path masks */}
      <text
        data-testid="taken-mask"
        x={GRID_OFFSET_X}
        y={infoY}
        fontSize={13}
        fontFamily="monospace"
        fill={PATH_COLORS.taken}
      >
        Taken: {toHex(takenMask)}
      </text>
      <text
        data-testid="not-taken-mask"
        x={GRID_OFFSET_X}
        y={infoY + 24}
        fontSize={13}
        fontFamily="monospace"
        fill={PATH_COLORS["not-taken"]}
      >
        Not-taken: {toHex(notTakenMask)}
      </text>

      {/* Wasted slots */}
      <text
        data-testid="wasted-slots"
        x={GRID_OFFSET_X}
        y={infoY + 56}
        fontSize={14}
        fontWeight="bold"
        fontFamily="sans-serif"
        fill="#ef4444"
      >
        Wasted Slots: {result.wastedSlots}
      </text>

      {/* Reconvergence point */}
      <text
        data-testid="reconvergence-point"
        x={GRID_OFFSET_X}
        y={infoY + 80}
        fontSize={13}
        fontFamily="sans-serif"
        fill="#6b7280"
      >
        Reconvergence at instruction #{result.reconvergencePoint}
      </text>
    </svg>
  );
}
