"use client";

/**
 * CacheVisualization — SVG-based rendering of L1/L2 cache state with animations.
 *
 * Renders cache lines as an 8x8 grid (up to 64 lines per level).
 * Each line has a visual state encoded with both color AND shape/pattern
 * to maintain accessibility for color-blind users.
 *
 * Cache line states:
 * - empty: light gray, dotted border (no data stored)
 * - valid: blue fill, solid border (data present and valid)
 * - hit: green fill with subtle pulse/glow (cache hit)
 * - miss: orange/amber fill (cache miss)
 * - evicted: red fill with strikethrough pattern (evicted line)
 *
 * Animation support:
 * - Cache hit: pulsing highlight animation (500ms–2000ms depending on speed)
 * - Cache miss: data movement animation showing fetch from next level
 * - Eviction: line leaving and new line arriving animation
 * - Respects prefers-reduced-motion (disabled when reduced motion preferred)
 * - Optional props for animation control (isAnimating, playbackSpeed, reducedMotion)
 *
 * Requirements: 10.1, 10.2, 10.3, 10.4, 10.5
 */

import { useMemo } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { CACHE_STATE_ENCODINGS } from "@/lib/accessibility/state-patterns";
import type { CacheState } from "@/lib/sim/types";

// --- Props ---

export interface CacheVisualizationProps {
  cacheState: CacheState;
  level: "l1" | "l2";
  highlightedLine?: number; // index of line to highlight (current event)
  /** When true, cache state change animations are active. Default: true */
  isAnimating?: boolean;
  /** Playback speed multiplier (affects animation duration). Default: 1 */
  playbackSpeed?: number;
  /** Override reduced motion preference (for testing). If undefined, uses system preference */
  reducedMotion?: boolean;
}

// --- Constants ---

const CELL_SIZE = 20;
const CELL_GAP = 3;
const COLS = 8;
const MAX_LINES = 64;
const PADDING = 12;
const TITLE_HEIGHT = 24;
const STATS_HEIGHT = 28;
const POLICY_HEIGHT = 20;
/** Extra height for data movement animation area */
const ANIMATION_AREA_HEIGHT = 32;

const CACHE_COLORS = {
  empty: CACHE_STATE_ENCODINGS.empty.color, // zinc-200
  valid: CACHE_STATE_ENCODINGS.valid.color, // blue-600
  hit: CACHE_STATE_ENCODINGS.hit.color, // green-600
  miss: CACHE_STATE_ENCODINGS.miss.color, // amber-600
  evicted: CACHE_STATE_ENCODINGS.evicted.color, // red-600
  highlight: "#7c3aed", // violet-600
  border: "#71717a", // zinc-500 (meets 3:1 on white)
  dataMovement: "#8b5cf6", // violet-500
} as const;

// --- Animation constants ---

/** Base animation duration in ms at 1x speed */
const BASE_ANIMATION_DURATION_MS = 1500;
/** Minimum animation duration (at max speed = 4x → 500ms) */
const MIN_ANIMATION_DURATION_MS = 500;
/** Maximum animation duration (at min speed = 0.25x → 2000ms) */
const MAX_ANIMATION_DURATION_MS = 2000;
/** Dash length for animated data movement lines */
const DASH_LENGTH = 6;
/** Gap length for animated data movement lines */
const DASH_GAP = 4;

// --- Helper: compute animation duration based on playback speed ---

function computeAnimationDuration(playbackSpeed: number): number {
  const duration = BASE_ANIMATION_DURATION_MS / playbackSpeed;
  return Math.max(MIN_ANIMATION_DURATION_MS, Math.min(MAX_ANIMATION_DURATION_MS, duration));
}

// --- Helper: compute grid dimensions ---

function computeGridDimensions(lineCount: number) {
  const count = Math.min(lineCount, MAX_LINES);
  const rows = Math.ceil(count / COLS);
  return { count, rows };
}

// --- CacheLine Cell Sub-component ---

interface CacheLineCellProps {
  x: number;
  y: number;
  index: number;
  state: "empty" | "valid" | "hit" | "miss" | "evicted";
  isHighlighted: boolean;
  shouldAnimate: boolean;
  animationDurationSec: string;
}

function CacheLineCell({ x, y, index, state, isHighlighted, shouldAnimate, animationDurationSec }: CacheLineCellProps) {
  const highlightRing = isHighlighted ? (
    <rect
      x={x - 2}
      y={y - 2}
      width={CELL_SIZE + 4}
      height={CELL_SIZE + 4}
      fill="none"
      stroke={CACHE_COLORS.highlight}
      strokeWidth={2}
      rx={3}
      data-testid={`cache-line-highlight-${index}`}
    />
  ) : null;

  switch (state) {
    case "empty":
      return (
        <g
          data-testid={`cache-line-${index}`}
          data-state="empty"
          data-pattern="dotted-outline"
          role="img"
          aria-label={`Cache line ${index}: empty (dotted outline)`}
        >
          {highlightRing}
          <rect
            x={x}
            y={y}
            width={CELL_SIZE}
            height={CELL_SIZE}
            fill="none"
            stroke={CACHE_COLORS.border}
            strokeWidth={1}
            strokeDasharray="2 2"
            rx={2}
          />
        </g>
      );

    case "valid":
      return (
        <g
          data-testid={`cache-line-${index}`}
          data-state="valid"
          data-pattern="solid-fill"
          role="img"
          aria-label={`Cache line ${index}: valid (solid fill)`}
        >
          {highlightRing}
          <rect
            x={x}
            y={y}
            width={CELL_SIZE}
            height={CELL_SIZE}
            fill={CACHE_COLORS.valid}
            stroke={CACHE_COLORS.border}
            strokeWidth={1.5}
            rx={2}
          />
          {/* Small solid square pattern for accessibility */}
          <rect
            x={x + CELL_SIZE / 2 - 3}
            y={y + CELL_SIZE / 2 - 3}
            width={6}
            height={6}
            fill="white"
            opacity={0.6}
          />
        </g>
      );

    case "hit":
      return (
        <g
          data-testid={`cache-line-${index}`}
          data-state="hit"
          data-pattern="checkmark-icon"
          role="img"
          aria-label={`Cache line ${index}: hit (checkmark icon)`}
        >
          {highlightRing}
          {/* Outer glow for pulse effect */}
          <rect
            x={x - 1}
            y={y - 1}
            width={CELL_SIZE + 2}
            height={CELL_SIZE + 2}
            fill="none"
            stroke={CACHE_COLORS.hit}
            strokeWidth={1.5}
            rx={3}
            opacity={0.5}
            data-testid={`cache-hit-glow-${index}`}
          >
            {shouldAnimate && (
              <animate
                attributeName="opacity"
                values="0.3;0.8;0.3"
                dur={animationDurationSec}
                repeatCount="indefinite"
                data-testid={`cache-hit-animation-${index}`}
              />
            )}
          </rect>
          <rect
            x={x}
            y={y}
            width={CELL_SIZE}
            height={CELL_SIZE}
            fill={CACHE_COLORS.hit}
            stroke={CACHE_COLORS.border}
            strokeWidth={1.5}
            rx={2}
          />
          {/* Checkmark pattern for accessibility */}
          <path
            d={`M${x + 5},${y + CELL_SIZE / 2} L${x + 8},${y + CELL_SIZE / 2 + 3} L${x + 14},${y + CELL_SIZE / 2 - 3}`}
            fill="none"
            stroke="white"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );

    case "miss":
      return (
        <g
          data-testid={`cache-line-${index}`}
          data-state="miss"
          data-pattern="x-icon"
          role="img"
          aria-label={`Cache line ${index}: miss (X icon)`}
        >
          {highlightRing}
          <rect
            x={x}
            y={y}
            width={CELL_SIZE}
            height={CELL_SIZE}
            fill="none"
            stroke={CACHE_COLORS.miss}
            strokeWidth={1.5}
            strokeDasharray="3 2"
            rx={2}
          >
            {shouldAnimate && (
              <animate
                attributeName="opacity"
                values="0.5;1;0.5"
                dur={animationDurationSec}
                repeatCount="1"
                fill="freeze"
                data-testid={`cache-miss-animation-${index}`}
              />
            )}
          </rect>
          {/* X icon pattern for accessibility - distinguishes miss from other states */}
          <line
            x1={x + 5}
            y1={y + 5}
            x2={x + CELL_SIZE - 5}
            y2={y + CELL_SIZE - 5}
            stroke={CACHE_COLORS.miss}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <line
            x1={x + CELL_SIZE - 5}
            y1={y + 5}
            x2={x + 5}
            y2={y + CELL_SIZE - 5}
            stroke={CACHE_COLORS.miss}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </g>
      );

    case "evicted":
      return (
        <g
          data-testid={`cache-line-${index}`}
          data-state="evicted"
          data-pattern="arrow-icon"
          role="img"
          aria-label={`Cache line ${index}: evicted (arrow icon)`}
        >
          {highlightRing}
          <rect
            x={x}
            y={y}
            width={CELL_SIZE}
            height={CELL_SIZE}
            fill="none"
            stroke={CACHE_COLORS.evicted}
            strokeWidth={1.5}
            strokeDasharray="4 2"
            rx={2}
          >
            {shouldAnimate && (
              <animate
                attributeName="opacity"
                values="1;0.3;1"
                dur={animationDurationSec}
                repeatCount="1"
                fill="freeze"
                data-testid={`cache-eviction-animation-${index}`}
              />
            )}
          </rect>
          {/* Arrow icon for accessibility - shows data being evicted */}
          <path
            d={`M${x + 5},${y + CELL_SIZE - 5} L${x + CELL_SIZE - 5},${y + 5}`}
            fill="none"
            stroke={CACHE_COLORS.evicted}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <path
            d={`M${x + CELL_SIZE - 9},${y + 5} L${x + CELL_SIZE - 5},${y + 5} L${x + CELL_SIZE - 5},${y + 9}`}
            fill="none"
            stroke={CACHE_COLORS.evicted}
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

// --- Data Movement Animation Sub-component ---

interface DataMovementAnimationProps {
  /** X coordinate of the miss/evicted cache line cell */
  targetX: number;
  /** Y coordinate of the grid top for vertical reference */
  gridBottomY: number;
  /** SVG width for positioning */
  svgWidth: number;
  shouldAnimate: boolean;
  animationDurationSec: string;
  level: "l1" | "l2";
}

function DataMovementAnimation({
  targetX,
  gridBottomY,
  svgWidth,
  shouldAnimate,
  animationDurationSec,
  level,
}: DataMovementAnimationProps) {
  const sourceLabel = level === "l1" ? "L2" : "VRAM";
  const sourceX = svgWidth - PADDING - 10;
  const sourceY = gridBottomY + 16;
  const destX = targetX + CELL_SIZE / 2;
  const destY = gridBottomY + 6;
  const dashTotal = DASH_LENGTH + DASH_GAP;

  return (
    <g data-testid="data-movement-animation">
      {/* Source label */}
      <text
        x={sourceX}
        y={sourceY + 4}
        textAnchor="end"
        fontSize={9}
        fill={CACHE_COLORS.dataMovement}
        fontWeight="bold"
      >
        ← {sourceLabel}
      </text>
      {/* Animated connection line from source to destination */}
      <line
        x1={sourceX - 20}
        y1={sourceY}
        x2={destX}
        y2={destY}
        stroke={CACHE_COLORS.dataMovement}
        strokeWidth={1.5}
        strokeOpacity={0.8}
        strokeDasharray={shouldAnimate ? `${DASH_LENGTH} ${DASH_GAP}` : undefined}
        strokeDashoffset={shouldAnimate ? dashTotal : undefined}
        data-testid="data-movement-line"
      >
        {shouldAnimate && (
          <animate
            attributeName="stroke-dashoffset"
            from={String(dashTotal)}
            to="0"
            dur={animationDurationSec}
            repeatCount="indefinite"
            data-testid="data-movement-line-animation"
          />
        )}
      </line>
    </g>
  );
}

// --- Eviction Animation Sub-component ---

interface EvictionAnimationProps {
  /** X coordinate of the evicted cache line cell */
  sourceX: number;
  /** Y coordinate of the grid bottom for vertical reference */
  gridBottomY: number;
  /** SVG width for positioning */
  svgWidth: number;
  shouldAnimate: boolean;
  animationDurationSec: string;
}

function EvictionAnimation({
  sourceX,
  gridBottomY,
  svgWidth,
  shouldAnimate,
  animationDurationSec,
}: EvictionAnimationProps) {
  const startX = sourceX + CELL_SIZE / 2;
  const startY = gridBottomY + 6;
  const endX = PADDING + 10;
  const endY = gridBottomY + 16;
  const dashTotal = DASH_LENGTH + DASH_GAP;

  return (
    <g data-testid="eviction-animation">
      {/* Eviction direction label */}
      <text
        x={endX}
        y={endY + 4}
        textAnchor="start"
        fontSize={9}
        fill={CACHE_COLORS.evicted}
        fontWeight="bold"
      >
        evict →
      </text>
      {/* Animated line showing evicted data leaving */}
      <line
        x1={startX}
        y1={startY}
        x2={endX + 30}
        y2={endY}
        stroke={CACHE_COLORS.evicted}
        strokeWidth={1.5}
        strokeOpacity={0.7}
        strokeDasharray={shouldAnimate ? `${DASH_LENGTH} ${DASH_GAP}` : undefined}
        strokeDashoffset={shouldAnimate ? dashTotal : undefined}
        data-testid="eviction-line"
      >
        {shouldAnimate && (
          <animate
            attributeName="stroke-dashoffset"
            from="0"
            to={String(dashTotal)}
            dur={animationDurationSec}
            repeatCount="indefinite"
            data-testid="eviction-line-animation"
          />
        )}
      </line>
    </g>
  );
}

// --- Main CacheVisualization Component ---

export function CacheVisualization({
  cacheState,
  level,
  highlightedLine,
  isAnimating = true,
  playbackSpeed = 1,
  reducedMotion: reducedMotionProp,
}: CacheVisualizationProps) {
  const title = level === "l1" ? "L1 Cache" : "L2 Cache";
  const { count, rows } = computeGridDimensions(cacheState.lines.length);

  // Detect system prefers-reduced-motion preference
  const systemReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // Use prop override if provided, otherwise use system preference
  const reducedMotion = reducedMotionProp !== undefined ? reducedMotionProp : systemReducedMotion;

  // Should animations be active?
  const shouldAnimate = isAnimating && !reducedMotion;

  // Compute animation duration from playback speed
  const animationDuration = useMemo(() => computeAnimationDuration(playbackSpeed), [playbackSpeed]);
  const animationDurationSec = (animationDuration / 1000).toFixed(2) + "s";

  // Determine if there are any miss or evicted lines that need the animation area
  const hasMissLine = cacheState.lines.slice(0, count).some((l) => l.state === "miss");
  const hasEvictedLine = cacheState.lines.slice(0, count).some((l) => l.state === "evicted");
  const needsAnimationArea = shouldAnimate && (hasMissLine || hasEvictedLine);

  const gridWidth = PADDING * 2 + COLS * CELL_SIZE + (COLS - 1) * CELL_GAP;
  const gridHeight = rows * CELL_SIZE + (rows - 1) * CELL_GAP;
  const animAreaHeight = needsAnimationArea ? ANIMATION_AREA_HEIGHT : 0;
  const totalHeight = PADDING + TITLE_HEIGHT + gridHeight + animAreaHeight + STATS_HEIGHT + POLICY_HEIGHT + PADDING;

  const hitRateDisplay =
    cacheState.hits + cacheState.misses > 0
      ? `${Math.round(cacheState.hitRate * 100)}%`
      : "0%";

  // Find first miss and first evicted line for data movement / eviction animations
  const firstMissIndex = cacheState.lines.slice(0, count).findIndex((l) => l.state === "miss");
  const firstEvictedIndex = cacheState.lines.slice(0, count).findIndex((l) => l.state === "evicted");

  // Compute cell position from index
  const cellX = (index: number) => PADDING + (index % COLS) * (CELL_SIZE + CELL_GAP);
  const gridTopY = PADDING + TITLE_HEIGHT;
  const gridBottomY = gridTopY + gridHeight;

  return (
    <svg
      width={gridWidth}
      height={totalHeight}
      viewBox={`0 0 ${gridWidth} ${totalHeight}`}
      aria-label={`${title} visualization with ${count} cache lines`}
      role="img"
      data-testid={`cache-visualization-${level}`}
      data-animating={shouldAnimate ? "true" : undefined}
      data-reduced-motion={reducedMotion ? "true" : undefined}
    >
      {/* Title */}
      <text
        x={gridWidth / 2}
        y={PADDING + 16}
        textAnchor="middle"
        fontSize={14}
        fontWeight="bold"
        fill="#18181b"
        data-testid="cache-title"
      >
        {title}
      </text>

      {/* Grid of cache lines */}
      <g data-testid="cache-lines-grid">
        {Array.from({ length: count }, (_, i) => {
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          const x = PADDING + col * (CELL_SIZE + CELL_GAP);
          const y = PADDING + TITLE_HEIGHT + row * (CELL_SIZE + CELL_GAP);
          const line = cacheState.lines[i];
          const isHighlighted = highlightedLine === i;

          return (
            <CacheLineCell
              key={i}
              x={x}
              y={y}
              index={i}
              state={line.state}
              isHighlighted={isHighlighted}
              shouldAnimate={shouldAnimate}
              animationDurationSec={animationDurationSec}
            />
          );
        })}
      </g>

      {/* Data movement animation for cache miss */}
      {shouldAnimate && firstMissIndex >= 0 && (
        <DataMovementAnimation
          targetX={cellX(firstMissIndex)}
          gridBottomY={gridBottomY}
          svgWidth={gridWidth}
          shouldAnimate={shouldAnimate}
          animationDurationSec={animationDurationSec}
          level={level}
        />
      )}

      {/* Eviction animation for evicted lines */}
      {shouldAnimate && firstEvictedIndex >= 0 && (
        <EvictionAnimation
          sourceX={cellX(firstEvictedIndex)}
          gridBottomY={gridBottomY}
          svgWidth={gridWidth}
          shouldAnimate={shouldAnimate}
          animationDurationSec={animationDurationSec}
        />
      )}

      {/* Stats bar */}
      <text
        x={gridWidth / 2}
        y={PADDING + TITLE_HEIGHT + gridHeight + animAreaHeight + 20}
        textAnchor="middle"
        fontSize={11}
        fill="#3f3f46"
        data-testid="cache-stats"
      >
        {`Hits: ${cacheState.hits} | Misses: ${cacheState.misses} | Hit Rate: ${hitRateDisplay}`}
      </text>

      {/* Eviction policy label */}
      <text
        x={gridWidth / 2}
        y={PADDING + TITLE_HEIGHT + gridHeight + animAreaHeight + STATS_HEIGHT + 14}
        textAnchor="middle"
        fontSize={10}
        fill="#52525b"
        data-testid="eviction-policy"
      >
        Policy: LRU
      </text>
    </svg>
  );
}
