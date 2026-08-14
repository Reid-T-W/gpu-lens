"use client";

/**
 * Memory Coalescing Visualization component.
 *
 * Renders an SVG visualization showing thread-to-memory-segment mappings
 * for a 32-thread warp. Highlights coalesced (efficient) vs non-coalesced
 * (inefficient) memory access patterns with color-coded connections and
 * efficiency metrics.
 *
 * Animation support:
 * - Connection lines animate with stroke-dashoffset to show data flowing
 *   from threads (left) to memory segments (right)
 * - Animation respects prefers-reduced-motion (disabled when reduced motion preferred)
 * - Optional props for animation control (isAnimating, playbackSpeed, reducedMotion)
 *
 * Requirements: 7.2, 7.3, 7.4, 7.5
 */

import { useMemo } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { getEfficiencyEncoding } from "@/lib/accessibility/state-patterns";
import type { CoalescingResult } from "@/lib/analyzers/coalescing-analyzer";

export interface MemoryCoalescingVizProps {
  result: CoalescingResult;
  /** When true, connection lines animate to show data flow direction (thread → segment). Default: true */
  isAnimating?: boolean;
  /** Playback speed multiplier (affects animation duration). Default: 1 */
  playbackSpeed?: number;
  /** Override reduced motion preference (for testing). If undefined, uses system preference */
  reducedMotion?: boolean;
}

// --- Layout constants ---
const SVG_WIDTH = 720;
const SVG_HEIGHT = 480;
const THREAD_COLUMN_X = 80;
const SEGMENT_COLUMN_X = 560;
const THREAD_RADIUS = 6;
const THREAD_START_Y = 40;
const THREAD_SPACING = 12;
const SEGMENT_WIDTH = 100;
const SEGMENT_HEIGHT = 24;
const METRICS_Y = SVG_HEIGHT - 40;

// --- Color palette ---
const COLORS = {
  efficient: "#10b981", // emerald-500
  inefficient: "#f43f5e", // rose-500
  threadDot: "#a1a1aa", // zinc-400
  threadDotStroke: "#71717a", // zinc-500
  segmentStroke: "#3f3f46", // zinc-700
  text: "#e4e4e7", // zinc-200
  mutedText: "#a1a1aa", // zinc-400
  badgeBg: "#065f46", // emerald-900
  badgeText: "#6ee7b7", // emerald-300
  background: "#18181b", // zinc-900
};

// Segment-specific colors for multi-transaction patterns
const SEGMENT_COLORS = [
  "#f43f5e", // rose-500
  "#f97316", // orange-500
  "#eab308", // yellow-500
  "#8b5cf6", // violet-500
  "#06b6d4", // cyan-500
  "#ec4899", // pink-500
  "#14b8a6", // teal-500
  "#6366f1", // indigo-500
];

// --- Animation constants ---

/** Base animation duration in ms at 1x speed */
const BASE_ANIMATION_DURATION_MS = 1500;
/** Minimum animation duration (at max speed) */
const MIN_ANIMATION_DURATION_MS = 400;
/** Maximum animation duration (at min speed) */
const MAX_ANIMATION_DURATION_MS = 4000;
/** Dash length for animated connection lines */
const DASH_LENGTH = 8;
/** Gap length for animated connection lines */
const DASH_GAP = 4;

function getSegmentColor(index: number, isEfficient: boolean): string {
  if (isEfficient) return COLORS.efficient;
  return SEGMENT_COLORS[index % SEGMENT_COLORS.length];
}

/** Compute effective animation duration based on playback speed */
function computeAnimationDuration(playbackSpeed: number): number {
  const duration = BASE_ANIMATION_DURATION_MS / playbackSpeed;
  return Math.max(MIN_ANIMATION_DURATION_MS, Math.min(MAX_ANIMATION_DURATION_MS, duration));
}

export function MemoryCoalescingViz({
  result,
  isAnimating = true,
  playbackSpeed = 1,
  reducedMotion: reducedMotionProp,
}: MemoryCoalescingVizProps) {
  const { transactionCount, minTransactions, efficiency, transactions } = result;
  const isEfficient = transactionCount === 1;

  // Get the efficiency encoding for text badge
  const efficiencyEncoding = useMemo(() => getEfficiencyEncoding(efficiency), [efficiency]);

  // Detect system prefers-reduced-motion preference
  const systemReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // Use prop override if provided, otherwise use system preference
  const reducedMotion = reducedMotionProp !== undefined ? reducedMotionProp : systemReducedMotion;

  // Should connections animate?
  const shouldAnimate = isAnimating && !reducedMotion;

  // Compute animation duration from playback speed
  const animationDuration = useMemo(() => computeAnimationDuration(playbackSpeed), [playbackSpeed]);

  // Compute segment Y positions (centered vertically)
  const segmentTotalHeight = transactionCount * (SEGMENT_HEIGHT + 8) - 8;
  const segmentStartY = Math.max(
    THREAD_START_Y,
    (SVG_HEIGHT - 60 - segmentTotalHeight) / 2
  );

  // Build a map from thread index to transaction index for coloring
  const threadToTransaction = new Map<number, number>();
  transactions.forEach((tx, txIdx) => {
    tx.threadIndices.forEach((threadIdx) => {
      threadToTransaction.set(threadIdx, txIdx);
    });
  });

  return (
    <svg
      data-testid="memory-coalescing-viz"
      width={SVG_WIDTH}
      height={SVG_HEIGHT}
      viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
      role="img"
      aria-label="Memory coalescing visualization showing thread-to-segment mappings"
      className="w-full h-auto"
      data-animating={shouldAnimate ? "true" : undefined}
      data-reduced-motion={reducedMotion ? "true" : undefined}
    >
      {/* Background */}
      <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill={COLORS.background} rx={8} />

      {/* Title */}
      <text
        x={SVG_WIDTH / 2}
        y={20}
        textAnchor="middle"
        fill={COLORS.text}
        fontSize={14}
        fontWeight="bold"
      >
        Memory Coalescing Analysis
      </text>

      {/* Connection lines (drawn first so they appear behind dots/segments) */}
      {Array.from({ length: 32 }, (_, threadIdx) => {
        const txIdx = threadToTransaction.get(threadIdx) ?? 0;
        const threadY = THREAD_START_Y + threadIdx * THREAD_SPACING;
        const segmentY = segmentStartY + txIdx * (SEGMENT_HEIGHT + 8) + SEGMENT_HEIGHT / 2;
        const lineColor = getSegmentColor(txIdx, isEfficient);
        const dashTotal = DASH_LENGTH + DASH_GAP;
        const animDurationSec = (animationDuration / 1000).toFixed(2);

        return (
          <line
            key={`connection-${threadIdx}`}
            data-testid={`connection-line-${threadIdx}`}
            x1={THREAD_COLUMN_X + THREAD_RADIUS + 2}
            y1={threadY}
            x2={SEGMENT_COLUMN_X - 4}
            y2={segmentY}
            stroke={lineColor}
            strokeWidth={1.5}
            strokeOpacity={0.7}
            strokeDasharray={shouldAnimate ? `${DASH_LENGTH} ${DASH_GAP}` : undefined}
            strokeDashoffset={shouldAnimate ? dashTotal : undefined}
          >
            {shouldAnimate && (
              <animate
                attributeName="stroke-dashoffset"
                from={String(dashTotal)}
                to="0"
                dur={`${animDurationSec}s`}
                repeatCount="indefinite"
                data-testid={`connection-animation-${threadIdx}`}
              />
            )}
          </line>
        );
      })}

      {/* Thread lane indicators (left side) */}
      <text
        x={THREAD_COLUMN_X}
        y={THREAD_START_Y - 14}
        textAnchor="middle"
        fill={COLORS.mutedText}
        fontSize={10}
      >
        Threads
      </text>
      {Array.from({ length: 32 }, (_, i) => {
        const y = THREAD_START_Y + i * THREAD_SPACING;
        const txIdx = threadToTransaction.get(i) ?? 0;
        const dotColor = getSegmentColor(txIdx, isEfficient);

        return (
          <g key={`thread-${i}`} data-testid={`thread-lane-${i}`}>
            <circle
              cx={THREAD_COLUMN_X}
              cy={y}
              r={THREAD_RADIUS}
              fill={dotColor}
              fillOpacity={0.8}
              stroke={COLORS.threadDotStroke}
              strokeWidth={1}
            />
            {/* Label every 8th thread for readability */}
            {i % 8 === 0 && (
              <text
                x={THREAD_COLUMN_X - THREAD_RADIUS - 8}
                y={y + 4}
                textAnchor="end"
                fill={COLORS.mutedText}
                fontSize={9}
              >
                T{i}
              </text>
            )}
          </g>
        );
      })}

      {/* Memory segments (right side) */}
      <text
        x={SEGMENT_COLUMN_X + SEGMENT_WIDTH / 2}
        y={segmentStartY - 14}
        textAnchor="middle"
        fill={COLORS.mutedText}
        fontSize={10}
      >
        128B Segments
      </text>
      {transactions.map((tx, txIdx) => {
        const y = segmentStartY + txIdx * (SEGMENT_HEIGHT + 8);
        const segColor = getSegmentColor(txIdx, isEfficient);

        return (
          <g key={`segment-${txIdx}`} data-testid={`memory-segment-${txIdx}`}>
            <rect
              x={SEGMENT_COLUMN_X}
              y={y}
              width={SEGMENT_WIDTH}
              height={SEGMENT_HEIGHT}
              fill={segColor}
              fillOpacity={0.2}
              stroke={segColor}
              strokeWidth={2}
              rx={4}
            />
            <text
              x={SEGMENT_COLUMN_X + SEGMENT_WIDTH / 2}
              y={y + SEGMENT_HEIGHT / 2 + 4}
              textAnchor="middle"
              fill={segColor}
              fontSize={9}
              fontWeight="bold"
            >
              0x{tx.segmentStart.toString(16).toUpperCase()}
            </text>
          </g>
        );
      })}

      {/* Transaction count indicator for inefficient patterns */}
      {!isEfficient && (
        <text
          data-testid="transaction-count-indicator"
          x={SEGMENT_COLUMN_X + SEGMENT_WIDTH + 16}
          y={segmentStartY + segmentTotalHeight / 2 + 4}
          fill={COLORS.inefficient}
          fontSize={12}
          fontWeight="bold"
        >
          {transactionCount} txns
        </text>
      )}

      {/* Fully Coalesced badge */}
      {isEfficient && (
        <g data-testid="fully-coalesced-badge">
          <rect
            x={SVG_WIDTH / 2 - 70}
            y={METRICS_Y - 50}
            width={140}
            height={24}
            fill={COLORS.badgeBg}
            rx={12}
          />
          <text
            x={SVG_WIDTH / 2}
            y={METRICS_Y - 34}
            textAnchor="middle"
            fill={COLORS.badgeText}
            fontSize={11}
            fontWeight="bold"
          >
            Fully Coalesced
          </text>
        </g>
      )}

      {/* Efficiency badge - text label for non-color encoding */}
      <g data-testid="efficiency-badge" data-level={efficiencyEncoding === getEfficiencyEncoding(100) ? "high" : efficiencyEncoding === getEfficiencyEncoding(50) ? "medium" : "low"}>
        <rect
          x={SVG_WIDTH / 2 - 60}
          y={METRICS_Y - 26}
          width={120}
          height={20}
          fill={efficiencyEncoding.backgroundColor}
          rx={10}
          stroke={efficiencyEncoding.color}
          strokeWidth={1}
        />
        <text
          x={SVG_WIDTH / 2}
          y={METRICS_Y - 12}
          textAnchor="middle"
          fill={efficiencyEncoding.textColor}
          fontSize={11}
          fontWeight="bold"
          aria-label={efficiencyEncoding.ariaLabel}
        >
          {efficiencyEncoding.badge}
        </text>
      </g>

      {/* Efficiency metrics */}
      <text
        data-testid="efficiency-metrics"
        x={SVG_WIDTH / 2}
        y={METRICS_Y}
        textAnchor="middle"
        fill={COLORS.text}
        fontSize={12}
      >
        {`Transactions: ${transactionCount} | Min: ${minTransactions} | Efficiency: ${efficiency.toFixed(1)}%`}
      </text>

      {/* Efficiency styling indicator (data attribute for testing) */}
      <rect
        data-testid="efficiency-indicator"
        data-efficient={isEfficient ? "true" : "false"}
        data-efficiency-level={efficiency >= 80 ? "high" : efficiency >= 40 ? "medium" : "low"}
        x={SVG_WIDTH / 2 - 60}
        y={METRICS_Y + 8}
        width={120}
        height={4}
        fill={efficiencyEncoding.color}
        rx={2}
      />
    </svg>
  );
}
