"use client";

/**
 * BankConflictViz — SVG-based visualization of shared memory bank conflicts.
 *
 * Renders shared memory as a grid of 32 banks with thread access lines.
 * Highlights conflicting accesses with serialization cost (N-way conflict degree),
 * conflict-free patterns with "optimal" indicator, and broadcast patterns.
 *
 * Animation support:
 * - Connection lines animate with stroke-dashoffset to show data flowing
 *   from threads (top) to bank slots (bottom)
 * - Animation respects prefers-reduced-motion (disabled when reduced motion preferred)
 * - Optional props for animation control (isAnimating, playbackSpeed, reducedMotion)
 *
 * Accessibility:
 * - Uses both color AND shape/pattern to distinguish bank states
 * - Conflicting banks use hatched pattern + rounded rect
 * - Safe banks use solid fill + standard rect
 * - No information conveyed by color alone
 *
 * Requirements: 11.2, 11.3, 11.4, 11.5
 */

import { useMemo } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { BANK_STATE_ENCODINGS, EFFICIENCY_ENCODINGS } from "@/lib/accessibility/state-patterns";
import type { BankConflictResult } from "@/lib/analyzers/bank-conflict-analyzer";

// --- Props ---

export interface BankConflictVizProps {
  result: BankConflictResult;
  /** When true, connection lines animate to show data flow direction (thread → bank). Default: true */
  isAnimating?: boolean;
  /** Playback speed multiplier (affects animation duration). Default: 1 */
  playbackSpeed?: number;
  /** Override reduced motion preference (for testing). If undefined, uses system preference */
  reducedMotion?: boolean;
}

// --- Constants ---

const SVG_WIDTH = 700;
const SVG_HEIGHT = 360;
const NUM_SLOTS = 32;

const THREAD_RADIUS = 8;
const THREAD_Y = 40;

const BANK_WIDTH = 18;
const BANK_HEIGHT = 28;
const BANK_Y = 200;

const BADGE_Y = 280;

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

// --- Colors ---

const COLORS = {
  conflict: "#f43f5e", // rose-500
  conflictFill: "#ffe4e6", // rose-100
  safe: "#22c55e", // green-500
  safeFill: "#dcfce7", // green-100
  noAccess: "#d4d4d8", // zinc-300
  noAccessFill: "#f4f4f5", // zinc-100
  thread: "#3b82f6", // blue-500
  line: "#94a3b8", // slate-400
  conflictLine: "#f43f5e", // rose-500
  text: "#1f2937", // gray-800
  badge: "#7c3aed", // violet-600
} as const;

// --- Helper functions ---

function getThreadX(index: number): number {
  const totalWidth = SVG_WIDTH - 40;
  const spacing = totalWidth / (NUM_SLOTS - 1);
  return 20 + index * spacing;
}

function getBankX(index: number): number {
  const totalWidth = SVG_WIDTH - 40;
  const spacing = totalWidth / (NUM_SLOTS - 1);
  return 20 + index * spacing - BANK_WIDTH / 2;
}

function getBankCenterX(index: number): number {
  return getBankX(index) + BANK_WIDTH / 2;
}

/** Compute effective animation duration based on playback speed */
function computeAnimationDuration(playbackSpeed: number): number {
  const duration = BASE_ANIMATION_DURATION_MS / playbackSpeed;
  return Math.max(MIN_ANIMATION_DURATION_MS, Math.min(MAX_ANIMATION_DURATION_MS, duration));
}

// --- Component ---

export function BankConflictViz({
  result,
  isAnimating = true,
  playbackSpeed = 1,
  reducedMotion: reducedMotionProp,
}: Readonly<BankConflictVizProps>) {
  const { conflictDegree, isBroadcast, isConflictFree, bankAccessMap } = result;

  // Detect system prefers-reduced-motion preference
  const systemReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // Use prop override if provided, otherwise use system preference
  const reducedMotion = reducedMotionProp ?? systemReducedMotion;

  // Should connections animate?
  const shouldAnimate = isAnimating && !reducedMotion;

  // Compute animation duration from playback speed
  const animationDuration = useMemo(() => computeAnimationDuration(playbackSpeed), [playbackSpeed]);

  // Build reverse map: thread -> bank
  const threadToBankMap = new Map<number, number>();
  for (const [bank, threads] of bankAccessMap) {
    for (const threadIdx of threads) {
      threadToBankMap.set(threadIdx, bank);
    }
  }

  // Determine bank states
  function getBankState(bankIndex: number): "conflict" | "safe" | "noAccess" {
    const threads = bankAccessMap.get(bankIndex) ?? [];
    if (threads.length === 0) return "noAccess";
    if (threads.length > 1) return "conflict";
    return "safe";
  }

  return (
    <div data-testid="bank-conflict-viz" aria-label="Shared memory bank conflict visualization">
      <svg
        width={SVG_WIDTH}
        height={SVG_HEIGHT}
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        role="img"
        aria-label="Bank conflict diagram showing thread-to-bank mappings"
        data-animating={shouldAnimate ? "true" : undefined}
        data-reduced-motion={reducedMotion ? "true" : undefined}
      >
        {/* SVG Defs for patterns (accessibility: shape/pattern in addition to color) */}
        <defs>
          {/* Hatched pattern for conflict banks - distinguishes from safe banks by shape */}
          <pattern
            id="conflict-hatch"
            patternUnits="userSpaceOnUse"
            width={4}
            height={4}
            data-testid="conflict-pattern"
          >
            <path
              d="M-1,1 l2,-2 M0,4 l4,-4 M3,5 l2,-2"
              stroke={COLORS.conflict}
              strokeWidth={0.8}
              strokeOpacity={0.5}
            />
          </pattern>
          {/* Diamond pattern for broadcast banks */}
          <pattern
            id="broadcast-pattern"
            patternUnits="userSpaceOnUse"
            width={8}
            height={8}
            data-testid="broadcast-pattern-def"
          >
            <polygon
              points="4,0 8,4 4,8 0,4"
              fill="none"
              stroke={COLORS.badge}
              strokeWidth={0.6}
              strokeOpacity={0.4}
            />
          </pattern>
        </defs>

        {/* Thread indicators (top row) */}
        {Array.from({ length: NUM_SLOTS }, (_, i) => {
          const cx = getThreadX(i);
          const bank = threadToBankMap.get(i);
          const bankState = bank !== undefined ? getBankState(bank) : "noAccess";
          // Use different shapes for threads involved in conflicts vs safe
          // Conflict threads: diamond shape, Safe threads: circle
          if (bankState === "conflict") {
            // Diamond shape for conflict threads (accessibility)
            const size = THREAD_RADIUS;
            const points = `${cx},${THREAD_Y - size} ${cx + size},${THREAD_Y} ${cx},${THREAD_Y + size} ${cx - size},${THREAD_Y}`;
            return (
              <polygon
                key={`thread-${i}`}
                data-testid={`thread-indicator-${i}`}
                points={points}
                fill={COLORS.conflict}
                data-shape="diamond"
              />
            );
          }
          return (
            <circle
              key={`thread-${i}`}
              data-testid={`thread-indicator-${i}`}
              cx={cx}
              cy={THREAD_Y}
              r={THREAD_RADIUS}
              fill={COLORS.thread}
              data-shape="circle"
            />
          );
        })}

        {/* Connection lines from threads to banks (with animation) */}
        {Array.from({ length: NUM_SLOTS }, (_, threadIdx) => {
          const bank = threadToBankMap.get(threadIdx);
          if (bank === undefined) return null;

          const threadCx = getThreadX(threadIdx);
          const bankCx = getBankCenterX(bank);
          const bankState = getBankState(bank);
          const lineColor = bankState === "conflict" ? COLORS.conflictLine : COLORS.line;
          const dashTotal = DASH_LENGTH + DASH_GAP;
          const animDurationSec = (animationDuration / 1000).toFixed(2);

          return (
            <line
              key={`line-${threadIdx}`}
              data-testid={`connection-line-${threadIdx}`}
              x1={threadCx}
              y1={THREAD_Y + THREAD_RADIUS}
              x2={bankCx}
              y2={BANK_Y}
              stroke={lineColor}
              strokeWidth={1.5}
              strokeOpacity={0.6}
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

        {/* Bank slots (bottom row) */}
        {Array.from({ length: NUM_SLOTS }, (_, i) => {
          const x = getBankX(i);
          const bankState = getBankState(i);
          const threads = bankAccessMap.get(i) ?? [];

          let fill: string;
          let stroke: string;
          if (bankState === "conflict") {
            fill = COLORS.conflictFill;
            stroke = COLORS.conflict;
          } else if (bankState === "safe") {
            fill = COLORS.safeFill;
            stroke = COLORS.safe;
          } else {
            fill = COLORS.noAccessFill;
            stroke = COLORS.noAccess;
          }

          return (
            <g
              key={`bank-${i}`}
              data-testid={`bank-slot-${i}`}
              data-conflict={bankState === "conflict" ? "true" : undefined}
            >
              {/* Base rectangle */}
              <rect
                x={x}
                y={BANK_Y}
                width={BANK_WIDTH}
                height={BANK_HEIGHT}
                fill={fill}
                stroke={stroke}
                strokeWidth={1.5}
                rx={bankState === "conflict" ? 6 : 3}
              />
              {/* Pattern overlay for conflict banks (accessibility: pattern in addition to color) */}
              {bankState === "conflict" && (
                <rect
                  x={x}
                  y={BANK_Y}
                  width={BANK_WIDTH}
                  height={BANK_HEIGHT}
                  fill="url(#conflict-hatch)"
                  rx={6}
                />
              )}
              <text
                x={x + BANK_WIDTH / 2}
                y={BANK_Y + BANK_HEIGHT + 14}
                textAnchor="middle"
                fontSize={7}
                fill={COLORS.text}
              >
                B{i}
              </text>
              {/* Conflict degree label on conflicting banks */}
              {bankState === "conflict" && (
                <text
                  x={x + BANK_WIDTH / 2}
                  y={BANK_Y + BANK_HEIGHT / 2 + 4}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight="bold"
                  fill={COLORS.conflict}
                >
                  {threads.length}×
                </text>
              )}
            </g>
          );
        })}

        {/* Status badges */}
        {isBroadcast && (
          <g data-testid="broadcast-badge">
            <rect
              x={SVG_WIDTH / 2 - 50}
              y={BADGE_Y}
              width={100}
              height={24}
              fill={COLORS.badge}
              rx={12}
            />
            <text
              x={SVG_WIDTH / 2}
              y={BADGE_Y + 16}
              textAnchor="middle"
              fontSize={11}
              fontWeight="bold"
              fill="white"
            >
              Broadcast
            </text>
          </g>
        )}

        {isConflictFree && !isBroadcast && (
          <g data-testid="conflict-free-badge">
            <rect
              x={SVG_WIDTH / 2 - 60}
              y={BADGE_Y}
              width={120}
              height={24}
              fill={COLORS.safe}
              rx={12}
            />
            <text
              x={SVG_WIDTH / 2}
              y={BADGE_Y + 16}
              textAnchor="middle"
              fontSize={11}
              fontWeight="bold"
              fill="white"
            >
              Conflict-Free
            </text>
          </g>
        )}
      </svg>

      {/* Metrics display */}
      <div data-testid="conflict-metrics" style={{ marginTop: 8, fontSize: 14, color: COLORS.text }}>
        <span>Conflict Degree: {conflictDegree}</span>
        {isConflictFree && !isBroadcast && (
          <span
            data-testid="efficiency-text-badge"
            style={{
              marginLeft: 12,
              padding: "2px 8px",
              borderRadius: 10,
              backgroundColor: EFFICIENCY_ENCODINGS.high.backgroundColor,
              color: EFFICIENCY_ENCODINGS.high.textColor,
              fontWeight: "bold",
              fontSize: 12,
              border: `1px solid ${EFFICIENCY_ENCODINGS.high.color}`,
            }}
          >
            {EFFICIENCY_ENCODINGS.high.badge}
          </span>
        )}
        {!isConflictFree && !isBroadcast && (
          <span
            data-testid="efficiency-text-badge"
            style={{
              marginLeft: 12,
              padding: "2px 8px",
              borderRadius: 10,
              backgroundColor: EFFICIENCY_ENCODINGS.low.backgroundColor,
              color: EFFICIENCY_ENCODINGS.low.textColor,
              fontWeight: "bold",
              fontSize: 12,
              border: `1px solid ${EFFICIENCY_ENCODINGS.low.color}`,
            }}
          >
            {EFFICIENCY_ENCODINGS.low.badge}
          </span>
        )}
        {isBroadcast && (
          <span
            data-testid="efficiency-text-badge"
            style={{
              marginLeft: 12,
              padding: "2px 8px",
              borderRadius: 10,
              backgroundColor: BANK_STATE_ENCODINGS.broadcast.color,
              color: BANK_STATE_ENCODINGS.broadcast.borderColor,
              fontWeight: "bold",
              fontSize: 12,
              border: `1px solid ${BANK_STATE_ENCODINGS.broadcast.borderColor}`,
            }}
          >
            {BANK_STATE_ENCODINGS.broadcast.symbol} Broadcast
          </span>
        )}
      </div>
    </div>
  );
}
